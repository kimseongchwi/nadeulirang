"use client";

import { LoadFailed } from "@/components/Retry";
import styles from "./error.module.css";

/*
 * 화면을 그리다 예상하지 못한 오류가 났을 때(Next.js의 error.tsx). 하단 탭은 그대로 두고 화면 자리에만 상태 카드를 보인다.
 *
 * 선택: 예상한 실패(Spring 서버가 답하지 않음)는 화면마다 그 자리에 상태 카드를 그리므로 여기까지 오지 않는다.
 *       여기는 그 밖의 오류다. 오류 내용은 화면에 싣지 않는다. '다시 시도'는 Next.js가 주는 retry()로 이 화면만 다시 그린다.
 */
export default function ErrorPage({ retry }: { error: unknown; retry: () => void }) {
  return (
    <main className={styles.page}>
      <LoadFailed onRetry={retry} />
    </main>
  );
}
