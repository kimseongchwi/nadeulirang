import { Suspense } from "react";
import styles from "./page.module.css";

/*
 * 뼈대 단계의 첫 화면: 웹 → 서버 → DB가 이어졌는지 보여 준다.
 * 홈 화면(기획서 3장)은 화면 만들기 단계에서 이 파일을 바꿔 만든다.
 *
 * 흐름: 이 페이지는 서버 컴포넌트다. Next.js 서버가 Spring 서버의 /api/health를 부르고,
 *       그 결과를 HTML로 만들어 브라우저에 보낸다. 브라우저는 Spring 서버를 직접 부르지 않는다.
 * 선택: 상태는 요청할 때마다 새로 읽어야 하므로 캐시하지 않고 <Suspense>로 감싼다.
 *       Next.js 16(Cache Components)에서는 캐시하지 않는 읽기를 Suspense 안에 두어야
 *       나머지 화면을 먼저 보낼 수 있다.
 */

const API_BASE_URL = process.env.API_BASE_URL ?? "http://localhost:8080";

type Health = { status: string; db: boolean; time: string };

async function readHealth(): Promise<Health | null> {
  try {
    const res = await fetch(`${API_BASE_URL}/api/health`, {
      signal: AbortSignal.timeout(3000),
    });
    if (!res.ok) return null;
    return (await res.json()) as Health;
  } catch {
    // 서버가 꺼져 있으면 연결 자체가 실패한다. 화면에는 '꺼짐'으로만 알린다.
    return null;
  }
}

async function ServerStatus() {
  const health = await readHealth();
  const server = health !== null;
  const db = health?.db === true;
  return (
    <dl className={styles.status}>
      <div className={styles.row}>
        <dt>웹 (Next.js)</dt>
        <dd className={styles.on}>켜짐</dd>
      </div>
      <div className={styles.row}>
        <dt>서버 (Spring Boot)</dt>
        <dd className={server ? styles.on : styles.off}>
          {server ? "켜짐" : "꺼짐"}
        </dd>
      </div>
      <div className={styles.row}>
        <dt>DB (PostgreSQL)</dt>
        <dd className={db ? styles.on : styles.off}>
          {db ? "켜짐" : server ? "꺼짐" : "서버가 꺼져 있어 알 수 없음"}
        </dd>
      </div>
      {health && (
        <div className={styles.row}>
          <dt>서버 시각</dt>
          <dd>{health.time}</dd>
        </div>
      )}
    </dl>
  );
}

export default function Home() {
  return (
    <main className={styles.page}>
      <h1 className={styles.title}>나들이랑</h1>
      <p className={styles.lead}>
        프로젝트 뼈대다. 아래 세 가지가 모두 켜짐이면 개발을 시작할 수 있다.
      </p>
      <Suspense fallback={<p className={styles.lead}>상태를 확인하는 중…</p>}>
        <ServerStatus />
      </Suspense>
    </main>
  );
}
