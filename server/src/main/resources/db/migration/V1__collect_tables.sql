-- 수집과 가공 단계의 첫 테이블 4개.
-- 이 파일은 한 번 적용되면 고치지 않는다. 바꿀 것이 생기면 V2__... 파일을 새로 만든다.

-- 원천을 부른 기록. 성공·0건·오류·시간 초과를 모두 남긴다.
-- 쓰임: 24시간 호출 예산을 세고, 마지막 실패 이유를 보여 준다. 인증키는 params에 넣지 않는다.
create table source_call (
    id           bigint generated always as identity primary key,
    source       text        not null,              -- TOURAPI 등
    operation    text        not null,              -- searchFestival2 등
    params       text        not null,              -- 키를 뺀 요청 조건
    requested_at timestamptz not null,
    outcome      text        not null check (outcome in ('OK', 'EMPTY', 'ERROR')),
    result_code  text,                              -- 오류일 때의 코드(22, TIMEOUT 등)
    total_count  integer,
    row_count    integer
);
create index source_call_budget on source_call (source, requested_at);

-- 원천이 준 원문. 내용이 바뀌면 새 행을 더하고, 지우거나 덮어쓰지 않는다.
-- 목록 오퍼레이션은 행 하나가, 상세 오퍼레이션은 그 대상의 행 배열이 payload다.
create table source_record (
    id               bigint generated always as identity primary key,
    source           text        not null,
    operation        text        not null,
    source_id        text        not null,          -- TourAPI는 contentid
    payload          jsonb       not null,
    payload_hash     text        not null,          -- 같은 내용을 다시 받았는지 가리는 SHA-256
    source_modified  timestamp,                     -- 원천의 수정 시각(서울 시각). 우리가 받은 시각과 다르다
    first_fetched_at timestamptz not null,
    last_fetched_at  timestamptz not null,
    unique (source, operation, source_id, payload_hash)
);
create index source_record_latest on source_record (source, source_id, operation, last_fetched_at desc);

-- 우리 대상. 원천별 대상(source_item)을 하나로 묶는 손잡이다.
-- 다른 원천의 행은 검토를 거친 연결로만 같은 place에 묶는다. 이름이 같다고 묶지 않는다.
create table place (
    id         bigint generated always as identity primary key,
    created_at timestamptz not null
);

-- 한 원천이 한 대상에 대해 말한 값(가공한 것).
-- 원천마다 행이 따로라서, 원천끼리 값이 달라도 하나를 고르지 않고 둘 다 남는다.
-- null은 '원천이 주지 않았다'는 뜻이다. 빈 요금은 무료가 아니라 UNKNOWN이다.
create table source_item (
    id                     bigint generated always as identity primary key,
    source                 text        not null,
    source_id              text        not null,
    place_id               bigint      not null references place (id),
    content_type_id        text,
    lcls1                  text,
    lcls2                  text,
    lcls3                  text,
    kind                   text check (kind in ('FESTIVAL', 'EVENT', 'EXHIBITION', 'MUSEUM', 'CULTURAL_SITE')), -- null이면 검토 대기
    title                  text,
    addr1                  text,
    addr2                  text,
    sido_code              text,                    -- 원천 코드 그대로(자르지 않는다)
    sigungu_code           text,
    longitude              numeric(13, 10),         -- 경도(mapx). 내 주변 기능에 쓴다
    latitude               numeric(13, 10),         -- 위도(mapy)
    tel                    text,
    image_url              text,                    -- 공공누리 제1유형 사진의 주소만. 파일은 저장하지 않는다
    start_date             date,
    end_date               date,
    schedule_conflict      boolean     not null default false,
    fee_text               text,                    -- 요금 원문
    fee_amount             numeric(11, 2),          -- 숫자만 있는 요금일 때만
    fee_status             text        not null default 'UNKNOWN' check (fee_status in ('FREE', 'PAID', 'UNKNOWN')),
    fee_conflict           boolean     not null default false,
    source_modified        timestamp,
    list_fetched_at        timestamptz,             -- 목록에서 마지막으로 본 시각
    detail_fetched_at      timestamptz,             -- 상세를 마지막으로 모두 받은 시각
    detail_source_modified timestamp,               -- 그때의 원천 수정 시각. source_modified와 다르면 다시 받는다
    last_failure_at        timestamptz,
    last_failure_reason    text,
    recheck_reason         text,                    -- EMPTY_DETAIL: 소개가 0건으로 와서 다시 확인해야 한다
    unique (source, source_id)
);
create index source_item_place on source_item (place_id);
