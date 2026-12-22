"use client";

import { showToast } from "./Toast";
import styles from "./PlaceActions.module.css";

/*
 * 상세의 '가기' 버튼들(목업 상세 2종, 기획서 2장 '가기'): 주소 복사, 공유. 일정에 넣기는 뺐다(2026-12-21 사용자 결정).
 *
 * 흐름: 주소 복사 → 클립보드에 주소를 넣고 '주소를 복사했어요' 알림을 띄운다(components/Toast.tsx).
 *       공유(사진 위 둥근 버튼) → 휴대폰의 공유 창(navigator.share)에 이름과 이 화면의 주소를 넘긴다.
 *       공유 창이 없으면(PC 등) 링크를 복사하고 '링크를 복사했어요' 알림을 띄운다.
 * 선택: 기기 기능은 브라우저에서만 되므로 이 부품만 브라우저에서 돈다. 화면의 나머지는 서버가 그린다.
 *       버튼을 보일지(주소가 확인됐는지)는 부르는 쪽(상세)이 정한다.
 */

async function copy(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // 클립보드를 쓸 수 없다(권한 없음, https가 아닌 주소 등).
    return false;
  }
}

function Icon({ d, size = 20 }: { d: string; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={d} />
    </svg>
  );
}

const ICONS = {
  copy: "M9 9h11v11H9zM5 15H4V4h11v1",
  share: "M12 15V4M8 8l4-4 4 4M5 13v6h14v-6",
};

/** 주소 줄 오른쪽 끝의 '복사'(2026-12-22 시안). */
export function CopyAddress({ address }: { address: string }) {
  return (
    <button
      type="button"
      className={styles.inline}
      aria-label="주소 복사"
      onClick={async () => showToast((await copy(address)) ? "주소를 복사했어요" : "주소를 복사하지 못했어요")}
    >
      <Icon d={ICONS.copy} size={18} />
      복사
    </button>
  );
}

/** 공유. round는 사진 위에 올리는 둥근 버튼이고, 사진이 없는 곳의 버튼 한 줄에서는 바탕 없이 둔다. */
export function ShareButton({ title, round = false }: { title: string; round?: boolean }) {
  async function share() {
    const url = window.location.href.split("#")[0];
    if (typeof navigator.share === "function") {
      try {
        await navigator.share({ title, text: `${title} · 나들이랑`, url });
        return;
      } catch (error) {
        // 공유 창을 닫은 것은 실패가 아니다.
        if (error instanceof DOMException && error.name === "AbortError") return;
      }
    }
    showToast((await copy(url)) ? "링크를 복사했어요" : "공유하지 못했어요");
  }
  return (
    <button type="button" className={round ? `${styles.share} ${styles.round}` : styles.share} onClick={share} aria-label="공유">
      <Icon d={ICONS.share} size={round ? 20 : 24} />
    </button>
  );
}

