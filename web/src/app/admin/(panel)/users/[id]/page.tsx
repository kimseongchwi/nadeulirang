import { notFound } from "next/navigation";
import { Suspense } from "react";
import { readAdmin } from "@/lib/admin";
import { one, time, type Params } from "../../format";
import styles from "../../panel.module.css";
import { Card, Chip, Failed, Info, Loading, Sub, Table, Title } from "../../ui";
import type { Login, User } from "../../users-ui";

type UserDetail = {
  me: number; thisDevice: number; user: User; logins: Login[];
  devices: { id: number; device: string; createdAt: string; lastUsedAt: string }[];
};

/* 사용자 상세(목업 User): 권한 바꾸기, 로그인 이력, 로그인된 기기. */
export default function UserPage({ params, searchParams }: PageProps<"/admin/users/[id]">) {
  return <Suspense fallback={<Loading />}>{Promise.all([params, searchParams]).then(([{ id }, query]) => <UserView id={id} query={query} />)}</Suspense>;
}

async function UserView({ id, query }: { id: string; query: Params }) {
  if (!/^\d{1,18}$/.test(id)) notFound();
  const data = await readAdmin<UserDetail>(`/users/${id}`);
  if (!data) return <Failed />;
  const { user, devices, logins } = data;
  const mine = user.id === data.me;
  return (
    <>
      <Title
        back="/admin/users"
        chip={user.admin ? <Chip tone="check">관리자</Chip> : <Chip>일반</Chip>}
        actions={mine ? <span className={styles.note}>본인 권한은 변경할 수 없어요</span> : (
          <form action="/admin/users/role" method="post">
            <input type="hidden" name="id" value={user.id} />
            <input type="hidden" name="admin" value={user.admin ? "0" : "1"} />
            <button className={styles.button}>{user.admin ? "관리자 해제" : "관리자로 지정"}</button>
          </form>
        )}
      >
        {user.kakaoId}
      </Title>
      {one(query, "error") && <p role="alert" className={`${styles.warn} ${styles.info}`}>변경하지 못했어요. 다시 시도해 주세요.</p>}
      <Info items={[["번호", user.id], ["권한", user.admin ? "관리자" : "일반"], ["가입 방식", "카카오"], ["가입일", time(user.createdAt).slice(0, 8)], ["최근 로그인", time(user.lastLoginAt)]]} />
      <div className={styles.columns}>
        <div className={styles.half}>
          <Card title="로그인 이력" right={<span className={styles.note}>90일 보관</span>}>
            <Table
              empty="로그인 이력이 없어요"
              columns={[["시각", 38], ["기기", 42], ["결과", 20]]}
              rows={logins.map((login) => {
                const result = login.outcome === "OK" ? <Chip tone="good">성공</Chip> : <Chip tone="bad">차단</Chip>;
                return { key: login.id, cells: [time(login.at), login.device, result], line: { title: time(login.at), sub: login.device, right: result } };
              })}
            />
          </Card>
        </div>
        <div className={styles.half}>
          <Card title="로그인 기기">
            <Table
              empty="로그인된 기기가 없어요"
              columns={[["기기", 42], ["최근 사용", 34], ["", 24]]}
              rows={devices.map((device) => {
                const out = mine && device.id === data.thisDevice ? <Sub>현재 기기</Sub> : (
                  <form action="/admin/users/device" method="post">
                    <input type="hidden" name="id" value={user.id} />
                    <input type="hidden" name="device" value={device.id} />
                    <button className={styles.button} aria-label={`${device.device} 로그아웃`}>로그아웃</button>
                  </form>
                );
                return { key: device.id, cells: [<b key="name">{device.device}</b>, time(device.lastUsedAt), out], line: { title: device.device, sub: time(device.lastUsedAt), right: out } };
              })}
            />
          </Card>
        </div>
      </div>
    </>
  );
}
