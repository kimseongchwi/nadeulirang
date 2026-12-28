import type { ReactNode } from "react";
import { Dri, type Mood } from "@/components/Scene";
import styles from "./admin.module.css";

/* 로그인·거절 화면의 틀: 언덕 풍경 위의 카드 한 장(관리자 목업 Login·Denied). */
export function Door({ title, mood, children }: { title: string; mood?: Mood; children: ReactNode }) {
  return (
    <main className={styles.door}>
      <svg className={styles.hills} viewBox="0 0 400 200" preserveAspectRatio="none" aria-hidden="true">
        <ellipse cx="90" cy="200" rx="330" ry="180" style={{ fill: "var(--hill-1)" }} />
        <ellipse cx="360" cy="210" rx="270" ry="150" style={{ fill: "var(--hill-2)" }} />
      </svg>
      <section className={styles.doorCard}>
        <svg width="84" height="96" viewBox="0 0 84 96" aria-hidden="true">
          <Dri x={42} y={52} s={0.26} mood={mood} />
        </svg>
        <h1 className={`${styles.doorTitle} title-font`}>{title}</h1>
        {children}
      </section>
    </main>
  );
}
