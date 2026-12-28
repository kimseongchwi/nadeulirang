"use client";

import { useEffect } from "react";
import styles from "./panel.module.css";

const MESSAGES: Record<string, string> = { hide: "숨겼어요", show: "노출로 바꿨어요", delete: "삭제했어요", recollect: "재수집했어요" };

/** 방금 한 일의 결과(주소의 done). 보인 뒤에는 주소에서 지워, 새로 고치거나 돌아왔을 때 다시 뜨지 않게 한다. */
export function Message({ done, count }: { done: string; count: string }) {
  useEffect(() => {
    if (!done) return;
    const url = new URL(location.href);
    url.searchParams.delete("done");
    url.searchParams.delete("n");
    history.replaceState(null, "", url.pathname + url.search);
  }, [done]);
  if (done === "fail") return <p role="alert" className={styles.message} data-fail="">처리하지 못했어요. 잠시 뒤 다시 시도해 주세요.</p>;
  if (done === "busy") return <p role="alert" className={styles.message} data-fail="">지금 수집하는 중이에요. 끝난 뒤 다시 재수집해 주세요.</p>;
  if (!Object.hasOwn(MESSAGES, done)) return null;
  return <p role="status" className={styles.message}>{/^\d+$/.test(count) && Number(count) > 1 ? `${count}개를 ` : ""}{MESSAGES[done]}.</p>;
}
