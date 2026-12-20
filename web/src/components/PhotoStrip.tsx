"use client";

import { useState } from "react";
import styles from "./PhotoStrip.module.css";

/*
 * 상세 위쪽의 사진 넘겨 보기(목업 '상세 축제'). 옆으로 밀면 한 장씩 멈추고, 오른쪽 아래에 "1 / 4"처럼 지금 몇 번째인지 보여 준다.
 * 흐름: 넘기기는 브라우저 스크롤(scroll-snap)이 한다. 이 부품은 스크롤 위치를 사진 너비로 나눠 몇 번째인지만 센다.
 * 선택: 지금 몇 번째인지는 브라우저에서만 알 수 있어 이 부분만 클라이언트 컴포넌트다. 사진은 원천 주소를 그대로 쓴다(저장·편집하지 않는다).
 */
export function PhotoStrip({ images }: { images: string[] }) {
  const [index, setIndex] = useState(0);

  return (
    <div className={styles.photos}>
      <div
        className={styles.strip}
        onScroll={(event) => {
          const strip = event.currentTarget;
          setIndex(Math.round(strip.scrollLeft / strip.clientWidth));
        }}
      >
        {images.map((url, i) => (
          // eslint-disable-next-line @next/next/no-img-element -- 사진을 저장·편집하지 않으려고 원천 주소를 그대로 쓴다
          <img key={url} src={url} alt={`사진 ${i + 1}`} referrerPolicy="no-referrer" />
        ))}
      </div>
      <span className={styles.credit}>사진 한국관광공사 · 공공누리 제1유형</span>
      {images.length > 1 && (
        <span className={styles.count} aria-live="polite">
          {Math.min(index, images.length - 1) + 1} / {images.length}
        </span>
      )}
    </div>
  );
}
