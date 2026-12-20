"use client";

import { useState } from "react";
import { addDays, shortDate, weekday } from "@/lib/dates";
import styles from "./Calendar.module.css";

/*
 * 하루 또는 기간을 고르는 달력(목업 '홈 날짜·지역 시트'). 홈 시트와 찾기 조건 시트가 함께 쓴다.
 *
 * 흐름: 하루를 누르면 그 하루, 이어서 더 뒤의 날을 누르면 그날까지다. 그다음에 누르면 다시 하루부터 고른다.
 * 선택: 지난 날은 고를 수 없다(끝난 행사는 목록에 내지 않는다). 보고 있는 달은 이 부품이 들고,
 *       시트를 다시 열 때 처음 달로 돌리려면 부르는 쪽이 key를 바꾼다.
 */

type Props = { today: string; from: string; to: string; onPick: (from: string, to: string) => void };

/** 그 달 달력에 그릴 칸. 1일 앞의 빈칸은 null이다. */
function monthCells(month: string): (string | null)[] {
  const first = `${month}-01`;
  const cells: (string | null)[] = Array(weekday(first)).fill(null);
  for (let date = first; date.startsWith(month); date = addDays(date, 1)) cells.push(date);
  return cells;
}

function shiftMonth(month: string, by: number): string {
  const [year, m] = month.split("-").map(Number);
  const index = year * 12 + (m - 1) + by;
  return `${Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, "0")}`;
}

export function Calendar({ today, from, to, onPick }: Props) {
  const [month, setMonth] = useState(from.slice(0, 7));

  function pickDay(date: string) {
    if (from === to && date > from) onPick(from, date);
    else onPick(date, date);
  }

  return (
    <>
      <div className={styles.monthNav}>
        <button
          type="button"
          aria-label="이전 달"
          className={styles.iconButton}
          disabled={month <= today.slice(0, 7)}
          onClick={() => setMonth(shiftMonth(month, -1))}
        >
          <Chevron d="M15 5l-7 7 7 7" />
        </button>
        <p className={styles.month}>
          {Number(month.slice(0, 4))}년 {Number(month.slice(5))}월
        </p>
        <button
          type="button"
          aria-label="다음 달"
          className={styles.iconButton}
          onClick={() => setMonth(shiftMonth(month, 1))}
        >
          <Chevron d="M9 5l7 7-7 7" />
        </button>
      </div>
      <div className={styles.days}>
        {monthCells(month).map((date, index) =>
          date === null ? (
            <span key={`blank-${index}`} />
          ) : (
            <button
              key={date}
              type="button"
              disabled={date < today}
              aria-pressed={date >= from && date <= to}
              aria-label={shortDate(date)}
              className={
                date === from || date === to ? styles.dayEdge : date > from && date < to ? styles.dayIn : styles.day
              }
              onClick={() => pickDay(date)}
            >
              {Number(date.slice(8))}
            </button>
          ),
        )}
      </div>
    </>
  );
}

function Chevron({ d }: { d: string }) {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={d} />
    </svg>
  );
}
