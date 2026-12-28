"use client";

import { showToast } from "@/components/Toast";
import styles from "../admin.module.css";

export function CopyId({ id }: { id: string }) {
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(id);
      showToast("번호를 복사했어요");
    } catch {
      showToast("복사하지 못했어요. 번호를 직접 적어 주세요");
    }
  };
  return (
    <button type="button" className={styles.copy} onClick={copy}>
      복사
    </button>
  );
}
