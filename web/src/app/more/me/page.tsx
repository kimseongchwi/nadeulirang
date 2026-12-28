import type { Metadata } from "next";
import { BackButton } from "@/components/BackButton";
import styles from "../more.module.css";
import { MyInfo } from "./MyInfo";

/* 내 정보(더보기 > 계정). 로그인한 사람의 정보와 로그아웃·회원 탈퇴. 시안에는 없는 화면이다. */

export const metadata: Metadata = { title: "내 정보 · 나들이랑" };

export default function MePage() {
  return (
    <main>
      <header className={styles.bar}>
        <BackButton fallback="/more" />
        <h1 className={styles.barTitle}>내 정보</h1>
      </header>
      <div className={styles.sub}>
        <MyInfo />
      </div>
    </main>
  );
}
