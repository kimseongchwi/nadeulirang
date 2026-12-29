import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { readAdmin } from "@/lib/admin";
import { Result, type Run } from "../../collect-ui";
import { duration, link, n, one, pageOf, SOURCES, time, type Params, type Source } from "../../format";
import styles from "../../panel.module.css";
import { Card, Chip, Failed, Info, Loading, Pager, Table, Tabs, Title } from "../../ui";

type Change = "NEW" | "CHANGED" | "DETAIL";
type RunDetail = {
  run: Run; counts: { source: Source; change: Change; count: number }[]; total: number; page: number; pageSize: number;
  items: { placeId: number; title: string | null; source: Source; change: Change }[];
};

const CHANGES: Record<Change, string> = { NEW: "신규", CHANGED: "변경", DETAIL: "상세 추가" };

/* 수집 이력 상세(목업 Run): 그 수집에서 새로 들어오거나 바뀐 대상. */
export default function RunPage({ params, searchParams }: PageProps<"/admin/collect/[id]">) {
  return <Suspense fallback={<Loading />}>{Promise.all([params, searchParams]).then(([{ id }, query]) => <RunView id={id} query={query} />)}</Suspense>;
}

async function RunView({ id, query }: { id: string; query: Params }) {
  if (!/^\d{1,18}$/.test(id)) notFound();
  const change = Object.hasOwn(CHANGES, one(query, "change")) ? (one(query, "change") as Change) : null;
  const data = await readAdmin<RunDetail>(link(`/collect/${id}`, { change, page: pageOf(query) }));
  if (!data) return <Failed />;
  const { run, counts } = data;
  const path = `/admin/collect/${id}`;
  const sum = (of: Change | null, source?: Source) => counts.filter((row) => (!of || row.change === of) && (!source || row.source === source)).reduce((all, row) => all + row.count, 0);
  return (
    <>
      <Title back="/admin/collect" chip={<Result failed={run.failed} />}>{time(run.startedAt)} 수집</Title>
      <Info items={[["시작", time(run.startedAt)], ["종료", time(run.endedAt)], ["소요 시간", duration(run.startedAt, run.endedAt)], ["호출 수", n(run.calls)], ["신규", n(sum("NEW"))], ["변경", n(sum("CHANGED"))], ["실패", n(run.failed)]]} />
      <div className={styles.stack}>
        <Card title="출처별 결과">
          <Table
            columns={[["출처", 28], ["신규", 13], ["변경", 13], ["상세 추가", 14], ["호출 수", 14], ["결과", 18]]}
            empty="호출 기록이 없어요"
            rows={run.sources.map(({ source, calls, failed }) => ({
              key: source,
              cells: [<b key="name">{SOURCES[source].name}</b>, n(sum("NEW", source)), n(sum("CHANGED", source)), n(sum("DETAIL", source)), n(calls), <Result key="result" failed={failed} />],
              line: { title: SOURCES[source].name, sub: `신규 ${n(sum("NEW", source))} · 변경 ${n(sum("CHANGED", source))} · 호출 ${n(calls)}`, right: <Result failed={failed} /> },
            }))}
          />
        </Card>
        <div>
          <Tabs
            items={[
              { name: "전체", count: sum(null), href: path, on: !change },
              ...(Object.keys(CHANGES) as Change[]).map((code) => ({ name: CHANGES[code], count: sum(code), href: link(path, { change: code }), on: change === code })),
            ]}
          />
          <Card>
            <Table
              head={1}
              empty="신규·변경된 공고가 없어요"
              columns={[["구분", 14], ["이름", 56], ["출처", 30]]}
              rows={data.items.map((item, i) => {
                const chip = <Chip tone={item.change === "NEW" ? "good" : item.change === "CHANGED" ? "blue" : undefined}>{CHANGES[item.change]}</Chip>;
                const href = `/admin/places/${item.placeId}`;
                const name = item.title ?? "이름 없음";
                return {
                  key: i,
                  cells: [chip, <Link key="name" href={href}>{name}</Link>, SOURCES[item.source].name],
                  line: { title: name, sub: SOURCES[item.source].name, right: chip, href },
                };
              })}
            />
          </Card>
          <Pager page={data.page} size={data.pageSize} total={data.total} href={(page) => link(path, { change, page })} />
        </div>
      </div>
    </>
  );
}
