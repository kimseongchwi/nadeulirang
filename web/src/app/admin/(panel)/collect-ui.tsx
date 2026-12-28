import Link from "next/link";
import { Bar, Chip, Table } from "./ui";
import { duration, n, SOURCES, time, type Source } from "./format";

export type SourceState = { source: Source; items: number; details: number | null; calls24h: number; limit: number; lastAt: string | null; lastFailed: number };
export type Run = {
  id: number; startedAt: string; endedAt: string; calls: number; failed: number;
  sources: { source: Source; calls: number; failed: number; startedAt: string; endedAt: string }[];
};

/* 대시보드와 수집 관리가 함께 쓰는 표 둘. */

export const Result = ({ failed }: { failed: number }) => (failed ? <Chip tone="bad">실패 {n(failed)}</Chip> : <Chip tone="good">완료</Chip>);

export function SourceTable({ sources }: { sources: SourceState[] }) {
  return (
    <Table
      columns={[["원천", 22], ["목록", 11], ["상세", 11], ["호출(24시간)", 23], ["최근 수집", 19], ["결과", 14]]}
      empty="수집한 원천이 없어요"
      rows={sources.map((source) => {
        const calls = `${n(source.calls24h)} / ${n(source.limit)}`;
        const result = source.lastAt ? <Result failed={source.lastFailed} /> : "-";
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

export function RunTable({ runs }: { runs: Run[] }) {
  return (
    <Table
      columns={[["시작", 20], ["대상", 38], ["호출", 12], ["소요", 14], ["결과", 16]]}
      empty="90일 안의 수집 이력이 없어요"
      rows={runs.map((run) => {
        const names = run.sources.map(({ source }) => SOURCES[source].short).join(" · ");
        const href = `/admin/collect/${run.id}`;
        return {
          key: run.id,
          cells: [<Link key="at" href={href}>{time(run.startedAt)}</Link>, names, n(run.calls), duration(run.startedAt, run.endedAt), <Result key="result" failed={run.failed} />],
          line: { title: time(run.startedAt), sub: `${names} · ${n(run.calls)}회 · ${duration(run.startedAt, run.endedAt)}`, right: <Result failed={run.failed} />, href },
        };
      })}
    />
  );
}
