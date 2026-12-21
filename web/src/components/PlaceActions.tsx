"use client";

import { useEffect, useRef, useState } from "react";
import { buildIcs } from "@/lib/ics";
import styles from "./PlaceActions.module.css";

/*
 * 상세의 '가기' 버튼들(목업 상세 2종, 기획서 2장 '가기'): 주소 복사, 일정에 넣기, 공유.
 *
 * 흐름: 주소 복사 → 클립보드에 주소를 넣고 버튼 글자를 잠깐 '복사했어요'로 바꾼다.
 *       공유 → 휴대폰의 공유 창(navigator.share)에 이름과 이 화면의 주소를 넘긴다. 공유 창이 없으면(PC 등) 링크를 복사한다.
 *       일정에 넣기 → 일정 파일(.ics)을 만들어 내려받게 한다. 기기가 달력 앱으로 연다(lib/ics.ts).
 * 선택: 기기 기능은 브라우저에서만 되므로 이 부품만 브라우저에서 돈다. 화면의 나머지는 서버가 그린다.
 *       버튼을 보일지(주소·기간이 확인됐는지)는 부르는 쪽(상세)이 정한다.
 *       결과는 버튼 글자로 알리고 화면 읽기 프로그램에도 들리게 aria-live로 둔다.
 */

/** 버튼 글자를 잠깐(2초) 바꾸었다가 되돌린다. */
function useFlash(): [string | null, (text: string) => void] {
  const [text, setText] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);
  return [
    text,
    (next) => {
      if (timer.current) clearTimeout(timer.current);
      setText(next);
      timer.current = setTimeout(() => setText(null), 2000);
    },
  ];
}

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
  calendar: "M6 5h12a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2zM4 10h16M8 3v4M16 3v4",
  share: "M12 15V4M8 8l4-4 4 4M5 13v6h14v-6",
};

/** 주소 행 아래의 '주소 복사'(목업 상세). */
export function CopyAddress({ address }: { address: string }) {
  const [flash, show] = useFlash();
  return (
    <button
      type="button"
      className={styles.inline}
      onClick={async () => show((await copy(address)) ? "복사했어요" : "복사하지 못했어요")}
    >
      <Icon d={ICONS.copy} size={18} />
      <span aria-live="polite">{flash ?? "주소 복사"}</span>
    </button>
  );
}

/** 공유(목업 상세의 아래 줄). */
export function ShareButton({ title }: { title: string }) {
  const [flash, show] = useFlash();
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
    show((await copy(url)) ? "링크 복사됨" : "공유하지 못했어요");
  }
  return (
    <button type="button" className={styles.action} onClick={share}>
      <Icon d={ICONS.share} />
      <span aria-live="polite">{flash ?? "공유"}</span>
    </button>
  );
}

type CalendarProps = { id: number; title: string; start: string; end: string; location: string | null };

/** 일정에 넣기(목업 상세의 아래 줄). 기간이 확인된 행사에만 보인다. */
export function CalendarButton({ id, title, start, end, location }: CalendarProps) {
  function download() {
    const ics = buildIcs({
      uid: `place-${id}-${start}@nadeulirang`,
      title,
      start,
      end,
      location,
      url: `${window.location.origin}/places/${id}`,
      note: "나들이랑에서 넣은 일정이에요. 일정과 운영시간은 바뀔 수 있어요. 가기 전에 공식 홈페이지나 전화로 확인해 주세요.",
    });
    const url = URL.createObjectURL(new Blob([ics], { type: "text/calendar;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    // 파일 이름에 쓸 수 없는 글자는 뺀다.
    link.download = `${title.replace(/[\\/:*?"<>|]/g, " ").trim().slice(0, 60) || "일정"}.ics`;
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
  }
  return (
    <button type="button" className={styles.action} onClick={download}>
      <Icon d={ICONS.calendar} />
      일정에 넣기
    </button>
  );
}
