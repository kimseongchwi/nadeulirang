"use client";

import { useRef, useState, type ReactNode } from "react";
import styles from "./panel.module.css";

type Action = "hide" | "show" | "delete" | "recollect";

/* 공고에 하는 일의 버튼. 누르면 폼으로 보내고, 답이 올 때까지 다시 누르지 못한다. 삭제는 먼저 묻는다. */
export function ActionButton({ action, ids, back, busyText = "처리 중", primary, children }: {
  action: Action; ids: number[]; back: string; busyText?: string; primary?: boolean; children: ReactNode;
}) {
  const [busy, setBusy] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const look = primary ? `${styles.button} ${styles.primary}` : styles.button;
  const form = (button: ReactNode) => (
    <form action="/admin/places/action" method="post" onSubmit={(event) => (busy ? event.preventDefault() : setBusy(true))}>
      <input type="hidden" name="do" value={action} />
      <input type="hidden" name="back" value={back} />
      {ids.map((id) => <input key={id} type="hidden" name="id" value={id} />)}
      {button}
    </form>
  );
  if (action !== "delete") {
    return form(<button className={look} disabled={ids.length === 0} aria-disabled={busy || undefined}>{busy ? busyText : children}</button>);
  }
  return (
    <>
      <button type="button" className={look} disabled={ids.length === 0} onClick={() => dialog.current?.showModal()}>{children}</button>
      <dialog ref={dialog} className={styles.dialog} aria-labelledby="delete-title" onClick={(event) => event.target === event.currentTarget && event.currentTarget.close()}>
        <h2 id="delete-title" className={styles.dialogTitle}>{ids.length}개를 삭제할까요?</h2>
        <p className={styles.dialogText}>삭제하면 복구할 수 없어요. 수집 원문은 보관돼요.</p>
        <div className={styles.dialogButtons}>
          <button type="button" className={styles.button} onClick={() => dialog.current?.close()}>취소</button>
          {form(<button className={`${styles.button} ${styles.primary}`} aria-disabled={busy || undefined}>{busy ? busyText : "삭제"}</button>)}
        </div>
      </dialog>
    </>
  );
}

/*
 * 종료 공고에서 여러 개 고르기. 표와 줄 목록에 같은 체크박스가 따로 있어, 지금 화면에 보이는 것만 센다.
 * (창을 줄여 표가 줄 목록으로 바뀌었을 때, 보이지 않는 표에서 고른 것이 함께 지워지지 않게 한다.)
 */
export function Bulk({ filters, children }: { filters: ReactNode; children: ReactNode }) {
  const [ids, setIds] = useState<number[]>([]);
  return (
    <div
      onChange={(event) => {
        const root = event.currentTarget;
        const changed = event.target as unknown as HTMLInputElement;
        const boxes = [...root.querySelectorAll<HTMLInputElement>("input[data-pick]")].filter((box) => box.offsetParent !== null);
        const all = root.querySelector<HTMLInputElement>("input[data-pick-all]");
        if (changed === all) boxes.forEach((box) => (box.checked = all.checked));
        const picked = boxes.filter((box) => box.checked);
        if (all) all.checked = picked.length > 0 && picked.length === boxes.length;
        setIds(picked.map((box) => Number(box.value)));
      }}
    >
      <div className={styles.filterRow}>
        {filters}
        <div className={styles.bulk}>
          <span className={styles.note}>{ids.length}개 선택</span>
          <ActionButton action="show" ids={ids} back="/admin/ended">노출로 변경</ActionButton>
          <ActionButton action="delete" ids={ids} back="/admin/ended" primary>삭제</ActionButton>
        </div>
      </div>
      {children}
    </div>
  );
}
