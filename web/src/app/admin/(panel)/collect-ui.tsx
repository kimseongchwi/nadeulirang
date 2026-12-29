import Link from "next/link";
import { Bar, Chip, Table } from "./ui";
import type { Now } from "./CollectNow";
import { duration, n, SOURCES, time, type Source } from "./format";

export type SourceState = { source: Source; items: number; details: number | null; calls24h: number; limit: number; lastAt: string | null; lastFailed: number };
export type Run = {
  id: number; startedAt: string; endedAt: string; calls: number; failed: number;
  sources: { source: Source; calls: number; failed: number; startedAt: string; endedAt: string }[];
};

/*
 * 대시보드와 수집 관리가 함께 쓰는 표 둘.
 * now: 화면에서 시작한 수집의 진행. 도는 중인 것을 '완료'로 보이지 않으려고 본다(예약 수집은 따로 돌아 알 수 없다).
 */
const Running = () => <Chip tone="check">수집 중</Chip>;

export const Result = ({ failed }: { failed: number }) => (failed ? <Chip tone="bad">실패 {n(failed)}</Chip> : <Chip tone="good">완료</Chip>);

export function SourceTable({ sources, now }: { sources: SourceState[]; now: Now | null }) {
  return (
    <Table
      columns={[["출처", 22], ["공고 수", 11], ["상세 수집", 11], ["호출 수(24시간)", 23], ["최근 수집", 19], ["결과", 14]]}
      empty="수집한 출처가 없어요"
      rows={sources.map((source) => {
        const calls = `${n(source.calls24h)} / ${n(source.limit)}`;
        const running = now?.running && now.steps.some((step) => step.source === source.source && step.outcome === "RUNNING");
        const result = running ? <Running /> : source.lastAt ? <Result failed={source.lastFailed} /> : "-";
        return {
          key: source.source,
          cells: [
            <Link key="name" href={`/admin/places?source=${source.source}`}>{SOURCES[source.source].name}</Link>,
            n(source.items),
            source.details === null ? "-" : n(source.details),
            <span key="calls">{calls}<Bar value={source.calls24h} max={source.limit} /></span>,
            time(source.lastAt),
            result,
          ],
          line: { title: SOURCES[source.source].name, sub: `${time(source.lastAt)} · 호출 ${calls}`, right: result, href: `/admin/places?source=${source.source}` },
        };
      })}
    />
  );
}

export function RunTable({ runs, now }: { runs: Run[]; now: Now | null }) {
  return (
    <Table
      columns={[["시작", 20], ["대상", 38], ["호출 수", 12], ["소요 시간", 14], ["결과", 16]]}
      empty="수집 이력이 없어요"
      rows={runs.map((run) => {
        const names = run.sources.map(({ source }) => SOURCES[source].short).join(" · ");
        const href = `/admin/collect/${run.id}`;
        const running = now?.running && now.startedAt && Date.parse(run.endedAt) >= Date.parse(now.startedAt);
        const result = running ? <Running key="result" /> : <Result key="result" failed={run.failed} />;
        return {
          key: run.id,
          cells: [<Link key="at" href={href}>{time(run.startedAt)}</Link>, names, n(run.calls), duration(run.startedAt, run.endedAt), result],
          line: { title: time(run.startedAt), sub: `${names} · ${n(run.calls)}회 · ${duration(run.startedAt, run.endedAt)}`, right: result, href },
        };
      })}
    />
  );
}
