-- 로그인. 처음에는 관리자만 쓰고, 회원 로그인을 넣을 때 같은 테이블을 쓴다.
-- 관리자인지는 app_user.role로 요청마다 정한다. 관리자가 관리자 화면에서 바꾼다.

-- 로그인한 적이 있는 사용자. 카카오에서는 회원번호만 받는다(이름·이메일·사진은 받지 않는다).
create table app_user (
    id            bigint generated always as identity primary key,
    kakao_id      bigint      not null unique,
    role          text        not null default 'USER' check (role in ('USER', 'ADMIN')),
    created_at    timestamptz not null,
    last_login_at timestamptz not null
);

-- 로그인된 기기. 브라우저의 쿠키에 든 표(token)는 두지 않고 그 해시만 둔다. DB가 새어도 그 값으로 들어올 수 없다.
create table login_session (
    id           bigint generated always as identity primary key,
    token_hash   text        not null unique,
    user_id      bigint      not null references app_user (id) on delete cascade,
    device       text        not null,              -- 'Windows · Chrome'처럼 운영체제와 브라우저만
    created_at   timestamptz not null,
    last_used_at timestamptz not null,
    expires_at   timestamptz not null
);
create index login_session_user on login_session (user_id);

-- 로그인 이력. 90일이 지나면 지운다. IP 주소는 남기지 않는다.
create table login_event (
    id      bigint generated always as identity primary key,
    at      timestamptz not null,
    user_id bigint      not null references app_user (id) on delete cascade,
    device  text        not null,
    outcome text        not null check (outcome in ('OK', 'BLOCKED')) -- BLOCKED: 관리자가 아니라서 막힘
);
create index login_event_at on login_event (at desc);
