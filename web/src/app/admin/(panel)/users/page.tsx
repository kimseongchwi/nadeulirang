import Link from "next/link";
import { Suspense } from "react";
import { readAdmin } from "@/lib/admin";
import { link, one, time, type Params } from "../format";
import { Icon } from "../icons";
import styles from "../panel.module.css";
import { Card, Chip, Failed, Loading, Sub, Table, Tabs, Title } from "../ui";
import { UserTabs, type User } from "../users-ui";

/* 사용자 목록(목업 Account). 닉네임은 카카오에서 받지 않아 회원번호로 구별한다. */
export default function UsersPage({ searchParams }: PageProps<"/admin/users">) {
  return <Suspense fallback={<Loading />}>{searchParams.then((params) => <UsersView params={params} />)}</Suspense>;
}

async function UsersView({ params }: { params: Params }) {
  const data = await readAdmin<{ me: number; items: User[] }>("/users");
  if (!data) return <Failed />;
  const view = one(params, "view");
  const admins = data.items.filter((user) => user.admin);
  const others = data.items.filter((user) => !user.admin);
  const shown = view === "admin" ? admins : view === "user" ? others : data.items;
  const tab = (code: string, name: string, count: number) => ({ name, count, href: link("/admin/users", { view: code }), on: view === code });
  return (
    <>
      <Title
        actions={
          // 휴대폰에는 왼쪽 메뉴의 로그아웃이 없어 여기에 둔다.
          <form action="/admin/logout" method="post" className={styles.lines}>
            <button className={styles.button}><Icon name="out" size={16} />로그아웃</button>
          </form>
        }
      >
        사용자
      </Title>
      <UserTabs on="users" />
      <Tabs items={[tab("", "전체", data.items.length), tab("user", "일반", others.length), tab("admin", "관리자", admins.length)]} />
      <Card>
        <Table
          head={1}
          empty="사용자가 없어요"
          columns={[["번호", 8], ["카카오 회원번호", 27], ["권한", 15], ["가입 방식", 14], ["가입일", 15], ["최근 로그인", 21]]}
          rows={shown.map((user) => {
            const href = `/admin/users/${user.id}`;
            const role = user.admin ? <Chip tone="check">관리자</Chip> : "일반";
            const me = user.id === data.me && <> <Sub>(나)</Sub></>;
            return {
              key: user.id,
              cells: [<Sub key="id">{user.id}</Sub>, <span key="name"><Link href={href}>{user.kakaoId}</Link>{me}</span>, role, "카카오", time(user.createdAt).slice(0, 8), time(user.lastLoginAt)],
              line: { title: <>{user.kakaoId}{me}</>, sub: `최근 로그인 ${time(user.lastLoginAt)}`, right: user.admin && role, href },
            };
          })}
        />
      </Card>
    </>
  );
}
