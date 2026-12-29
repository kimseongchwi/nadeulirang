import { Suspense } from "react";
import { fetchStatus } from "@/lib/api";
import { seoulToday, updatedDate } from "@/lib/dates";

/*
 * '12.22 업데이트': 데이터를 마지막으로 받은 날. source를 주면 그 원천, 없으면 모든 원천 가운데 가장 최근이다.
 *
 * 선택: 더보기와 데이터 출처는 미리 만들어 두는 화면이라, 요청마다 달라지는 이 글자만 <Suspense>로 나중에 채운다.
 *       서버가 답하지 못하면 날짜를 지어내지 않고 아무것도 적지 않는다.
 */
type UpdatedProps = { source?: string; before?: string };

export function Updated(props: UpdatedProps) {
  return (
    <Suspense fallback={null}>
      <UpdatedText {...props} />
    </Suspense>
  );
}

async function UpdatedText({ source, before = "" }: UpdatedProps) {
  const status = await fetchStatus();
  const times = (status?.sources ?? []).filter((item) => !source || item.source === source).map((item) => item.checkedAt);
  if (times.length === 0) return null;
  const last = times.reduce((a, b) => (Date.parse(a) > Date.parse(b) ? a : b));
  return `${before}${updatedDate(last, seoulToday())} 업데이트`;
}
