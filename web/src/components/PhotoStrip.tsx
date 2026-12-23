"use client";

import { useLayoutEffect, useRef, useState, type PointerEvent } from "react";
import styles from "./PhotoStrip.module.css";

/*
 * 상세 위쪽의 사진 넘겨 보기와, 사진을 누르면 열리는 크게 보기(시안 '상세 · 사진 크게 보기').
 *
 * 문제: 넘기기를 브라우저 스크롤(scroll-snap)에만 맡겼더니 휴대폰에서는 손가락으로 밀리지만,
 *       PC에서는 마우스로 밀 수 없고 스크롤 막대도 숨겨 두어 사진이 넘어가지 않았다.
 * 흐름: 사진 줄(Slides) 하나를 상세 위쪽과 크게 보기가 함께 쓴다.
 *       휴대폰은 브라우저 스크롤이 넘긴다. 마우스는 ① 사진을 잡고 끌면 따라 움직이고, 놓으면 가까운 장(40px 넘게 끌었으면 그 방향의 다음 장)에 멈춘다
 *       ② 양옆의 이전·다음 화살표를 누르면 한 장씩 넘어간다(마우스가 있는 기기에서만 보인다).
 *       사진을 누르거나 오른쪽 아래 장 수 버튼을 누르면 보던 장부터 크게 보기(<dialog>)가 열린다. 닫으면 크게 보던 장으로 위쪽 줄도 옮긴다.
 * 선택: 끄는 동안에는 한 장씩 멈추기(snap)를 잠깐 끈다. 켜 둔 채 scrollLeft를 바꾸면 브라우저가 곧바로 제자리로 되돌린다.
 *       크게 보기는 사진을 자르지 않고 전체를 보인다(object-fit: contain). 바탕은 화면 밝기와 상관없이 어둡다.
 *       사진은 원천 주소를 그대로 쓴다(저장·편집하지 않는다). 확대(두 손가락 벌리기)는 넣지 않았다. 라이브러리는 더하지 않았다.
 */

/** 이만큼 넘게 끌면 가까운 장이 아니라 끈 방향의 다음 장으로 넘긴다. */
const DRAG_PX = 40;
/** 이만큼도 안 움직였으면 끈 것이 아니라 누른 것으로 본다. */
const CLICK_PX = 5;
/** 장 수가 이보다 많으면 점 표시가 길어져 숫자만 보인다. */
const MAX_DOTS = 12;

type SlidesProps = {
  images: string[];
  index: number;
  onIndex: (index: number) => void;
  /** 처음 보일 장. */
  start?: number;
  /** 사진을 눌렀을 때(끌지 않고). */
  onPress?: () => void;
  large?: boolean;
};

function Slides({ images, index, onIndex, start = 0, onPress, large = false }: SlidesProps) {
  const strip = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; left: number } | null>(null);
  const dragged = useRef(false);
  const last = images.length - 1;

  // 그리기 전에 처음 보일 장으로 옮겨 둔다(크게 보기를 보던 장에서 열 때).
  useLayoutEffect(() => {
    const el = strip.current;
    if (el && start > 0) el.scrollLeft = start * el.clientWidth;
  }, [start]);

  function go(to: number) {
    const el = strip.current;
    if (!el) return;
    el.scrollTo({ left: Math.max(0, Math.min(last, to)) * el.clientWidth, behavior: "smooth" });
  }

  function down(event: PointerEvent<HTMLDivElement>) {
    if (event.pointerType !== "mouse" || event.button !== 0) return;
    const el = event.currentTarget;
    drag.current = { x: event.clientX, left: el.scrollLeft };
    dragged.current = false;
    el.setPointerCapture(event.pointerId);
    el.style.scrollSnapType = "none";
  }

  function move(event: PointerEvent<HTMLDivElement>) {
    if (!drag.current) return;
    event.currentTarget.scrollLeft = drag.current.left - (event.clientX - drag.current.x);
  }

  function up(event: PointerEvent<HTMLDivElement>) {
    const begin = drag.current;
    if (!begin) return;
    drag.current = null;
    const el = event.currentTarget;
    const moved = begin.x - event.clientX;
    dragged.current = Math.abs(moved) > CLICK_PX;
    const from = Math.round(begin.left / el.clientWidth);
    go(Math.abs(moved) > DRAG_PX ? from + Math.sign(moved) : from);
    // 부드럽게 옮겨 간 뒤에 한 장씩 멈추기를 다시 켠다.
    window.setTimeout(() => {
      if (!drag.current) el.style.scrollSnapType = "";
    }, 500);
  }

  return (
    <>
      <div
        ref={strip}
        className={large ? `${styles.strip} ${styles.stripLarge}` : styles.strip}
        onScroll={(event) => {
          const el = event.currentTarget;
          if (el.clientWidth > 0) onIndex(Math.max(0, Math.min(last, Math.round(el.scrollLeft / el.clientWidth))));
        }}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={up}
        onClick={() => {
          // 마우스로 끌다 놓아도 click이 오므로, 끈 것이면 누른 것으로 치지 않는다.
          if (dragged.current) dragged.current = false;
          else onPress?.();
        }}
      >
        {images.map((url, i) => (
          // eslint-disable-next-line @next/next/no-img-element -- 사진을 저장·편집하지 않으려고 원천 주소를 그대로 쓴다
          <img key={url} src={url} alt={`사진 ${i + 1}`} referrerPolicy="no-referrer" draggable={false} />
        ))}
      </div>
      {index > 0 && (
        <button type="button" className={`${styles.arrow} ${styles.prev}`} aria-label="이전 사진" onClick={() => go(index - 1)}>
          <Icon d="M15 5l-7 7 7 7" />
        </button>
      )}
      {index < last && (
        <button type="button" className={`${styles.arrow} ${styles.next}`} aria-label="다음 사진" onClick={() => go(index + 1)}>
          <Icon d="M9 5l7 7-7 7" />
        </button>
      )}
    </>
  );
}

export function PhotoStrip({ images, title }: { images: string[]; title: string }) {
  const [index, setIndex] = useState(0);
  // 크게 보기: 열려 있으면 처음 보일 장, 닫혀 있으면 null.
  const [viewer, setViewer] = useState<number | null>(null);
  const [viewIndex, setViewIndex] = useState(0);
  // 크게 보기를 닫을 때마다 위쪽 줄을 새로 만들어 크게 보던 장에서 시작하게 한다.
  const [resume, setResume] = useState({ key: 0, start: 0 });
  const dialog = useRef<HTMLDialogElement>(null);
  const many = images.length > 1;

  function open() {
    setViewIndex(index);
    setViewer(index);
    dialog.current?.showModal();
  }

  function closed() {
    setViewer(null);
    setIndex(viewIndex);
    setResume((before) => ({ key: before.key + 1, start: viewIndex }));
  }

  return (
    <div className={styles.photos}>
      <Slides key={resume.key} images={images} index={index} onIndex={setIndex} start={resume.start} onPress={open} />
      <span className={styles.credit}>사진 한국관광공사 · 공공누리 제1유형</span>
      <button type="button" className={styles.count} onClick={open} aria-label={`사진 크게 보기, ${index + 1}번째 / 모두 ${images.length}장`}>
        <Icon d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" size={14} />
        {index + 1} / {images.length}
      </button>

      <dialog ref={dialog} className={styles.viewer} aria-label={`${title} 사진`} onClose={closed}>
        {viewer !== null && (
          <div className={styles.viewerBody}>
            <div className={styles.viewerTop}>
              <button type="button" className={styles.close} aria-label="닫기" onClick={() => dialog.current?.close()} autoFocus>
                <Icon d="M6 6l12 12M18 6L6 18" size={22} />
              </button>
              <span className={styles.viewerCount} aria-live="polite">
                {viewIndex + 1} / {images.length}
              </span>
              <span className={styles.spacer} />
            </div>
            <div className={styles.stage}>
              <Slides images={images} index={viewIndex} onIndex={setViewIndex} start={viewer} large />
            </div>
            <div className={styles.viewerFoot}>
              {many && images.length <= MAX_DOTS && (
                <div className={styles.dots} aria-hidden="true">
                  {images.map((url, i) => (
                    <i key={url} className={i === viewIndex ? styles.dotOn : styles.dot} />
                  ))}
                </div>
              )}
              <p className={styles.viewerTitle}>{title}</p>
              <p className={styles.viewerNote}>
                사진 한국관광공사 · 공공누리 제1유형
                {many && (
                  <>
                    <br />
                    옆으로 밀어 다음 사진을 봐요
                  </>
                )}
              </p>
            </div>
          </div>
        )}
      </dialog>
    </div>
  );
}

function Icon({ d, size = 20 }: { d: string; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={d} />
    </svg>
  );
}
