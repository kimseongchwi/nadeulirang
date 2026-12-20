-- 우리 대상(place)에 목록 카드 한 장 분량의 값을 둔다.
-- 원천별 값(source_item)을 수집·잇기가 끝날 때마다 한 줄로 줄여 여기에 적는다(규칙은 PlaceSummary).
-- 조회 API는 이 값으로 거르고 정렬한다. 원천별 값은 source_item에 그대로 남는다.
alter table place
    add column kind              text check (kind in ('FESTIVAL', 'EVENT', 'EXHIBITION', 'MUSEUM', 'CULTURAL_SITE')), -- null이면 검토 대기(목록에 내지 않는다)
    add column title             text,
    add column region            text,                    -- 우리 지역 코드(TourAPI 시도 코드 16개). null이면 지역 미확인
    add column addr1             text,                    -- 대표 주소. 원천끼리 다르면 address_conflict가 켜진다
    add column address_conflict  boolean     not null default false,
    add column longitude         numeric(13, 10),
    add column latitude          numeric(13, 10),
    add column tel               text,
    add column image_url         text,                    -- 공공누리 제1유형 사진의 주소만
    add column start_date        date,                    -- 원천끼리 다르면 비우고 schedule_conflict를 켠다
    add column end_date          date,
    add column schedule_conflict boolean     not null default false,
    add column fee_status        text        not null default 'UNKNOWN' check (fee_status in ('FREE', 'PAID', 'UNKNOWN')),
    add column fee_amount        numeric(11, 2),
    add column fee_conflict      boolean     not null default false,
    add column hidden            boolean     not null default false, -- 원천이 비표출로 돌렸다. 취소가 아니다
    add column last_fetched_at   timestamptz;             -- 묶인 원천 가운데 가장 최근에 성공한 조회 시각(신선도)

create index place_list on place (kind, end_date) where kind is not null and not hidden;
