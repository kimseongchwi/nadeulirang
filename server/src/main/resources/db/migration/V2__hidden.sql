-- 원천이 '비표출'로 돌린 대상을 숨긴다(TourAPI showflag=0).
-- 숨김은 취소가 아니다. 찾기와 목록에서만 빼고, 저장한 값과 원문은 그대로 둔다.
-- 일반 목록에 다시 나오면 false로 되돌린다.
alter table source_item add column hidden boolean not null default false;
