import Link from "next/link";
import { Suspense } from "react";
import { readAdmin } from "@/lib/admin";
import type { Kind } from "@/lib/api";
import type { Now } from "./CollectNow";
import { RunTable, SourceTable, type Run, type SourceState } from "./collect-ui";
import { KINDS, n, time } from "./format";
import { Icon } from "./icons";
import styles from "./panel.module.css";
import type { Counts } from "./places-ui";
import { Card, Failed, Loading, Title } from "./ui";

type Dashboard = {
  counts: Counts; details: number; detailTargets: number; failures: number;
  kinds: { kind: Kind | null; total: number; visible: number; ended: number }[];
  sources: SourceState[]; runs: Run[];
};

/* 대시보드(목업 Main). */
export default function DashboardPage() {
  return (
    <Suspense fallback={<Loading />}>
      <DashboardView />
    </Suspense>
  );
}

async function DashboardView() {
  const [data, now] = await Promise.all([readAdmin<Dashboard>("/dashboard"), readAdmin<Now>("/collect/now")]);
  if (!data) return <Failed />;
  const { counts } = data;
  const kpi: [string, string, string, string?][] = [
    ["전체", "/admin/places", n(counts.total)],
    ["노출 중", "/admin/places?view=visible", n(counts.visible)],
    ["종료", "/admin/ended", n(counts.ended)],
    ["상세 수집", "/admin/collect", n(data.details), `/ ${n(data.detailTargets)}`],
    ["확인 필요", "#check", n(counts.conflict + counts.unclassified + data.failures)],
  ];
  const checks: [string, number, string][] = [
    ["주소·요금·일정 불일치", counts.conflict, "/admin/places?view=conflict"],
    ["미분류", counts.unclassified, "/admin/places?view=unclassified"],
    ["수집 실패", data.failures, "/admin/collect"],
    ["삭제 가능한 종료 공고", counts.endedHidden, "/admin/ended?view=ended-hidden"],
  ];
  return (
    <>
      <Title
        actions={
          <>
            <span className={`${styles.note} ${styles.asOf}`}>{time(new Date().toISOString())} 기준</span>
            {/* 휴대폰에는 왼쪽 메뉴가 없어 여기에 둔다. */}
            <span className={styles.lines}>
              {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
              <a href="/" className={styles.button}><Icon name="app" size={16} />앱 메인</a>
            </span>
          </>
        }
      >
        대시보드
      </Title>
      <div className={styles.kpi}>
        {kpi.map(([name, href, value, of]) => (
          <Link key={name} href={href} className={styles.kpiBox}>
            <div className={styles.note}>{name}</div>
            <div className={styles.kpiValue}>
              {value} {of && <small>{of}</small>}
            </div>
          </Link>
        ))}
      </div>
      <div className={styles.columns}>
        <div className={`${styles.stack} ${styles.wide}`}>
          <Card title="출처별 수집 현황">
            <SourceTable sources={data.sources} now={now} />
          </Card>
          <Card title="최근 수집 이력" right={<Link href="/admin/collect" className={styles.note}>전체 보기</Link>}>
            <RunTable runs={data.runs} now={now} />
          </Card>
        </div>
        <div id="check" className={`${styles.stack} ${styles.narrow}`}>
          <Card title="확인 필요">
            {checks.map(([name, count, href]) => (
              <Link key={name} href={href} className={styles.linkRow}>
                <span>{name}</span>
                <b>{n(count)}</b>
                <Icon name="go" size={16} />
              </Link>
            ))}
          </Card>
          <Card title="종류별 현황">
            <table className={`${styles.table} ${styles.numbers}`}>
              <thead>
                <tr>
                  <th scope="col" style={{ width: "40%" }}>종류</th>
                  <th scope="col">전체</th>
                  <th scope="col">노출</th>
                  <th scope="col">종료</th>
                </tr>
              </thead>
              <tbody>
                {data.kinds.map(({ kind, total, visible, ended }) => (
                  <tr key={kind ?? "none"}>
                    <th scope="row"><Link href={kind ? `/admin/places?kind=${kind}` : `/admin/places?view=${counts.unclassified ? "unclassified" : "hidden"}`}>{kind ? KINDS[kind] : "미분류"}</Link></th>
                    <td><b>{n(total)}</b></td>
                    <td>{n(visible)}</td>
                    <td>{n(ended)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
        </div>
      </div>
    </>
  );
}
