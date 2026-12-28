-- 관리자가 정한 숨김. place.hidden(원천이 비표출로 돌림)은 수집 때마다 다시 만들어지므로 따로 둔다.
-- null이면 규칙대로다: 끝난 지 6개월이 지나면 숨긴다(날짜로 계산하고 저장하지 않는다. 규칙은 Hiding).
alter table place
    add column visibility    text check (visibility in ('HIDE', 'SHOW')), -- HIDE: 숨긴다. SHOW: 6개월이 지나도 숨기지 않는다
    add column visibility_at timestamptz;
