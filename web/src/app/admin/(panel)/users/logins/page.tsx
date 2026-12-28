import Link from "next/link";
import { Suspense } from "react";
import { readAdmin } from "@/lib/admin";
import { link, one, time, type Params } from "../../format";
import styles from "../../panel.module.css";
import { Card, Chip, Failed, Loading, Table, Tabs, Title } from "../../ui";
import { UserTabs, type Login } from "../../users-ui";

/* 모든 사람의 로그인 이력(목업 Logins). 90일이 지나면 지워지고, 최근 200건까지 보인다. */
export default function LoginsPage({ searchParams }: PageProps<"/admin/users/logins">) {
  return <Suspense fallback={<Loading />}>{searchParams.then((params) => <LoginsView params={params} />)}</Suspense>;
}

async function LoginsView({ params }: { params: Params }) {
  const logins = await readAdmin<Login[]>("/logins");
  if (!logins) return <Failed />;
  const view = one(params, "view");
  const ok = logins.filter((login) => login.outcome === "OK");
  const blocked = logins.filter((login) => login.outcome === "BLOCKED");
  const tab = (code: string, name: string, count: number) => ({ name, count, href: link("/admin/users/logins", { view: code }), on: view === code });
  return (
    <>
      <Title actions={<span className={styles.note}>90일 보관 · 최근 200건</span>}>사용자</Title>
      <UserTabs on="logins" />
      <Tabs items={[tab("", "전체", logins.length), tab("ok", "성공", ok.length), tab("blocked", "차단", blocked.length)]} />
      <Card>
        <Table
          empty="로그인 이력이 없어요"
          columns={[["시각", 22], ["카카오 회원번호", 24], ["기기", 24], ["결과", 12], ["차단 사유", 18]]}
          rows={(view === "ok" ? ok : view === "blocked" ? blocked : logins).map((login) => {
            const href = `/admin/users/${login.userId}`;
            const result = login.outcome === "OK" ? <Chip tone="good">성공</Chip> : <Chip tone="bad">차단</Chip>;
            return {
              key: login.id,
              cells: [time(login.at), <Link key="name" href={href}>{login.kakaoId}</Link>, login.device, result, login.outcome === "OK" ? null : "관리자 아님"],
              line: { title: login.kakaoId, sub: `${time(login.at)} · ${login.device}`, right: result, href },
            };
          })}
        />
      </Card>
    </>
  );
}
