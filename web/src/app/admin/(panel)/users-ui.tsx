import Link from "next/link";
import styles from "./panel.module.css";

export type User = { id: number; kakaoId: number; admin: boolean; createdAt: string; lastLoginAt: string };
export type Login = { id: number; at: string; userId: number; kakaoId: number; device: string; outcome: "OK" | "BLOCKED" };

export function UserTabs({ on }: { on: "users" | "logins" }) {
  return (
    <div className={styles.subTabs}>
      <Link href="/admin/users" className={styles.subTab} aria-current={on === "users" ? "page" : undefined}>사용자 목록</Link>
      <Link href="/admin/users/logins" className={styles.subTab} aria-current={on === "logins" ? "page" : undefined}>로그인 이력</Link>
    </div>
  );
}
