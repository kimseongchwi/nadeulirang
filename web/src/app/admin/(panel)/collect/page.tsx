import Link from "next/link";
import { Suspense } from "react";
import { readAdmin } from "@/lib/admin";
import { RunTable, SourceTable, type Run, type SourceState } from "../collect-ui";
import { CollectNow, type Now } from "../CollectNow";
import { ActionButton } from "../Actions";
import { n, one, SOURCES, time, type Params, type Source } from "../format";
import { Message } from "../Message";
import styles from "../panel.module.css";
import { Card, Failed, Loading, Sub, Table, Title } from "../ui";

type Collect = { sources: SourceState[]; failures: { placeId: number; title: string | null; source: Source; reason: string | null; at: string }[]; runs: Run[] };

/* 수집 관리(목업 Collect). 맨 위의 수집 시작 카드는 시안에 없다(CollectNow). */
export default function CollectPage({ searchParams }: PageProps<"/admin/collect">) {
  return (
    <Suspense fallback={<Loading />}>
      {searchParams.then((params) => <CollectView params={params} />)}
    </Suspense>
  );
}

async function CollectView({ params }: { params: Params }) {
  const [data, now] = await Promise.all([readAdmin<Collect>("/collect"), readAdmin<Now>("/collect/now")]);
  if (!data) return <Failed />;
  return (
    <>
      <Title>수집 관리</Title>
      <Message done={one(params, "done")} count="" />
      <div className={styles.stack}>
        {now && <CollectNow first={now} />}
        <Card title="출처별 수집 현황">
          <SourceTable sources={data.sources} now={now} />
        </Card>
        <Card title="수집 실패" right={<b>{n(data.failures.length)}</b>}>
          <Table
            head={1}
            empty="수집 실패 내역이 없어요"
            columns={[["번호", 10], ["이름", 32], ["출처", 18], ["실패 사유", 14], ["실패 시각", 16], ["", 10]]}
            rows={data.failures.map((failure) => {
              const href = `/admin/places/${failure.placeId}`;
              const name = failure.title ?? "이름 없음";
              return {
                key: `${failure.source}${failure.placeId}`,
                cells: [<Sub key="id">{failure.placeId}</Sub>, <Link key="name" href={href}>{name}</Link>, SOURCES[failure.source].name, failure.reason ?? "-", time(failure.at), <ActionButton key="again" action="recollect" ids={[failure.placeId]} back="/admin/collect" busyText="재수집 중">재수집</ActionButton>],
                line: { title: name, sub: `${SOURCES[failure.source].name} · ${time(failure.at)}`, right: failure.reason, href },
              };
            })}
          />
        </Card>
        <Card title="수집 이력" right={<span className={styles.note}>최근 90일</span>}>
          <RunTable runs={data.runs} now={now} />
        </Card>
      </div>
    </>
  );
}
