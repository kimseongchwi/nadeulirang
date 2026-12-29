-- 로그인한 사람의 북마크. 어느 기기에서 로그인해도 같은 북마크를 보게 한다.
-- 로그인하지 않은 사람의 북마크는 여기 없다(그 브라우저에만 있다).
-- 카드 값(이름·날짜)은 두지 않고 번호만 둔다. 보일 때 place에서 읽어 늘 새 값이다.
-- 탈퇴하면 함께 지워지고, 관리자가 공고를 지우면 그 북마크도 지워진다.
create table user_bookmark (
    user_id  bigint      not null references app_user (id) on delete cascade,
    place_id bigint      not null references place (id) on delete cascade,
    saved_at timestamptz not null,
    primary key (user_id, place_id)
);
create index user_bookmark_place on user_bookmark (place_id);
