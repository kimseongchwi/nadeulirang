"use client";

import { useSyncExternalStore, type ReactNode } from "react";
import { Dri, Pavilion } from "./Scene";
import styles from "./HomeHero.module.css";

/*
 * 홈 위쪽의 풍경(새 시안): 하늘·해·언덕과 기와집 앞의 들이, 그 위에 오늘 날짜와 인사말. 아래에 날짜·지역 버튼이 걸친다.
 *
 * 문제: 풍경과 인사말은 화면을 연 시각을 따라간다(낮·저녁·밤). 서버가 미리 그리면 그린 때의 시각이 굳는다.
 * 선택: 서버는 늘 낮 풍경으로 그리고, 브라우저가 서울 시각을 읽어 바꾼다(useSyncExternalStore의 서버 값).
 *       어두운 화면에서는 시각과 상관없이 밤 풍경이다(색은 HomeHero.module.css).
 *       내 주변은 풍경을 낮추고 위치 핀을 둔다.
 */

type Time = "day" | "evening" | "night";

function seoulTime(): Time {
  const hour = Number(new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Seoul", hour: "2-digit", hourCycle: "h23" }).format(new Date()));
  if (hour >= 6 && hour < 17) return "day";
  return hour < 20 && hour >= 17 ? "evening" : "night";
}

const subscribe = () => () => {};

const HELLO: Record<Time, [string, string]> = {
  day: ["오늘은 어디로", "나들이 갈까요?"],
  evening: ["저녁 나들이는", "어디로 갈까요?"],
  // 밤에도 아래 목록은 오늘 것이라 '내일은'이라고 하지 않는다(2026-12-24 결정).
  night: ["다음엔 어디로", "나들이 갈까요?"],
};

export function HomeHero({ dateText, near, children }: { dateText: string; near: boolean; children: ReactNode }) {
  const time = useSyncExternalStore<Time>(subscribe, seoulTime, () => "day");
  const hello = near ? ["가까운 곳부터", "보여 드려요"] : HELLO[time];
  return (
    <header className={styles.wrap}>
      <div className={near ? styles.heroNear : styles.hero} data-time={time}>
        {near ? (
          <svg aria-hidden="true" viewBox="0 0 390 200" preserveAspectRatio="xMidYMax slice" className={styles.art}>
            <rect width="390" height="200" style={{ fill: "var(--sky)" }} />
            <circle cx="326" cy="56" r="28" style={{ fill: "var(--sunny)" }} />
            <ellipse cx="90" cy="230" rx="240" ry="90" style={{ fill: "var(--hill-1)" }} />
            <ellipse cx="340" cy="236" rx="210" ry="90" style={{ fill: "var(--hill-2)" }} />
            <path d="M300 128c0-14 10-24 22-24s22 10 22 24c0 16-22 36-22 36s-22-20-22-36z" fill="#ff6b4a" />
            <circle cx="322" cy="128" r="8" fill="#fff4e8" />
            <Dri x={236} y={150} s={0.15} />
          </svg>
        ) : (
          <svg aria-hidden="true" viewBox="0 0 390 270" preserveAspectRatio="xMidYMax slice" className={styles.art}>
            <rect width="390" height="270" style={{ fill: "var(--sky)" }} />
            <circle cx="318" cy="70" r="34" style={{ fill: "var(--sunny)" }} />
            <ellipse cx="238" cy="52" rx="30" ry="11" style={{ fill: "var(--cloud)" }} />
            <ellipse cx="262" cy="60" rx="26" ry="9" style={{ fill: "var(--cloud)" }} />
            <ellipse cx="80" cy="290" rx="240" ry="96" style={{ fill: "var(--hill-1)" }} />
            <ellipse cx="340" cy="300" rx="210" ry="100" style={{ fill: "var(--hill-2)" }} />
            <Pavilion x={206} y={100} s={0.34} />
            <Dri x={150} y={208} s={0.17} mood="happy" />
          </svg>
        )}
        <div className={styles.text}>
          <p className={styles.date}>{near ? "내 위치 기준 · 30km 안" : dateText}</p>
          <h1 className={`${styles.hello} title-font`}>
            {hello[0]}
            <br />
            {hello[1]}
          </h1>
        </div>
      </div>
      <div className={styles.controls}>{children}</div>
    </header>
  );
}
