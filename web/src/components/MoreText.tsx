"use client";

import { useEffect, useRef, useState } from "react";
import styles from "./MoreText.module.css";

/*
 * 긴 글을 몇 줄만 보여 주고 '더 보기'로 펼친다(목업 '상세 축제'의 소개).
 * 흐름: 처음에는 CSS로 3줄까지만 보인다. 화면에 그린 뒤 글이 잘렸는지 재 보고, 잘렸을 때만 '더 보기' 버튼을 단다.
 * 선택: 몇 줄이 될지는 화면 너비와 글자 크기에 따라 달라 글자 수로는 알 수 없다. 그래서 브라우저에서 잰다.
 *       한 번만 재면 화면이 아직 숨겨진 채(불러오는 중 자리 뒤)일 때 높이가 0이라 버튼이 빠진다. 크기가 정해지거나 바뀔 때마다 다시 잰다.
 *       스크립트가 돌기 전에는 접힌 채로 보이고 버튼이 없다. 글자는 원천 문장 그대로다.
 */
export function MoreText({ text }: { text: string }) {
  const ref = useRef<HTMLParagraphElement>(null);
  const [open, setOpen] = useState(false);
  const [clipped, setClipped] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el || open) return;
    const observer = new ResizeObserver(() => setClipped(el.scrollHeight > el.clientHeight + 1));
    observer.observe(el);
    return () => observer.disconnect();
  }, [text, open]);

  return (
    <>
      <p ref={ref} className={open ? styles.text : `${styles.text} ${styles.folded}`}>
        {text}
      </p>
      {(clipped || open) && (
        <button type="button" className={styles.more} aria-expanded={open} onClick={() => setOpen(!open)}>
          {open ? "접기" : "더 보기"}
        </button>
      )}
    </>
  );
}
