import type { Metadata } from "next";
import { BackButton } from "@/components/BackButton";
import { LocationConsent } from "@/components/LocationConsent";
import styles from "../more.module.css";

/*
 * 내 위치 사용(더보기 > 설정). '내 주변'에서 한 위치 동의를 보고 철회하거나 다시 동의한다(lib/location.ts).
 */

export const metadata: Metadata = { title: "내 위치 사용 · 나들이랑" };

export default function LocationPage() {
  return (
    <main>
      <header className={styles.bar}>
        <BackButton fallback="/more" />
        <h1 className={styles.barTitle}>내 위치 사용</h1>
      </header>
      <div className={styles.sub}>
        <LocationConsent />
      </div>
    </main>
  );
}
