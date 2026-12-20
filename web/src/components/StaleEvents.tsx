import { fetchStatus } from "@/lib/api";
import { checkedTime } from "@/lib/dates";
import { StaleNotice } from "./StatusCard";

/*
 * 목록 위쪽의 '갱신 지연' 안내(목업 '상태 모음'). 수집이 멈춰 가장 최근에 받은 행사도 48시간을 넘었을 때만 보인다.
 * 한 곳씩 늦은 것은 카드의 '갱신 지연' 꼬리표가 알린다. 상태를 받지 못하면 아무것도 보이지 않는다(목록 쪽에서 실패를 알린다).
 */
export async function StaleEvents() {
  const status = await fetchStatus();
  if (!status?.eventsStale) return null;
  return (
    <StaleNotice>
      행사 정보 갱신이 늦어지고 있어요. 마지막 확인{" "}
      {status.eventsCheckedAt ? checkedTime(status.eventsCheckedAt) : "미확인"}
    </StaleNotice>
  );
}
