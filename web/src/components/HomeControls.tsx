"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import type { Region } from "@/lib/api";
import { dateRange, shortDate, thisMonth, thisWeekend } from "@/lib/dates";
import { locate } from "@/lib/location";
import { fetchPage } from "@/lib/near";
import { Calendar } from "./Calendar";
import { PICK_REGION, useLocation } from "./Near";
import styles from "./HomeControls.module.css";
import sheet from "./Sheet.module.css";

/*
 * 홈 위쪽의 날짜·지역 셀렉트 두 칸과, 날짜·지역을 고르는 시트(목업 최종판 '홈', '홈 날짜·지역 고르기').
 *
 * 문제: 고른 날짜와 지역에 따라 목록이 달라진다. 새로 고침하거나 링크를 보내도 같은 목록이 나와야 한다.
 * 흐름: 셀렉트 두 칸은 모두 같은 시트를 연다. 시트에서 빠른 날짜(오늘·이번 주말·이번 달)나 달력, 지역을 고르고
 *       '보기'를 누르면 고른 값을 주소에 두고(/?when=weekend&region=48) 서버가 주소를 읽어 목록을 다시 만든다.
 * 선택: 시트는 브라우저의 <dialog>로 만든다. 바깥을 가리고, Esc로 닫히고, 초점이 안에 머무는 것을 브라우저가 해 준다.
 *       '내 주변'은 주소에 near=1만 둔다(좌표는 두지 않는다). 시트에서 누를 때 위치를 얻기 시작하고(처음이면 브라우저가 허용을 묻는다),
 *       목록은 브라우저가 받는다(components/Near.tsx).
 *       이번 주말은 이름(when=weekend)으로 두어 링크를 나중에 열어도 그때의 주말이 된다. 이번 달은 오늘~말일의 날짜로 둔다.
 *       보기 버튼의 곳 수는 고를 때마다 Next.js 서버(/api/home-count)에 묻는다. 답이 오기 전이나 실패하면 숫자 없이 둔다.
 *       시트·조건 버튼 모양(Sheet.module.css)과 달력(Calendar)은 찾기 조건 시트와 함께 쓴다.
 */

export type When =
  | { mode: "today"; from: string; to: string }
  | { mode: "weekend"; from: string; to: string }
  | { mode: "custom"; from: string; to: string };

type Props = { today: string; when: When; region: string | null; near: boolean; regions: Region[] };

/** 어디: 시도 코드, 전국(null), 내 주변("near"). */
type Where = string | null;
const NEAR = "near";

function href(when: { mode: When["mode"]; from?: string; to?: string }, region: Where): string {
  const params = new URLSearchParams();
  if (when.mode === "weekend") params.set("when", "weekend");
  if (when.mode === "custom" && when.from && when.to) {
    params.set("from", when.from);
    params.set("to", when.to);
  }
  if (region === NEAR) params.set("near", "1");
  else if (region) params.set("region", region);
  const query = params.toString();
  return query ? `/?${query}` : "/";
}

export function HomeControls({ today, when, region: regionCode, near, regions }: Props) {
  const region: Where = near ? NEAR : regionCode;
  const router = useRouter();
  const dialog = useRef<HTMLDialogElement>(null);
  // 시트 안에서 고르는 중인 값. '보기'를 눌러야 주소에 반영된다.
  const [from, setFrom] = useState(when.from);
  const [to, setTo] = useState(when.to);
  const [pickedRegion, setPickedRegion] = useState<Where>(region);
  // 연 횟수. 0이면 아직 열지 않았다. 달력의 key로 써서 열 때마다 고른 날의 달부터 보여 준다.
  const [opened, setOpened] = useState(0);
  // 어떤 조건의 곳 수인지 함께 둔다. 조건이 바뀌면 key가 달라져 지난 숫자를 보여 주지 않는다.
  const [count, setCount] = useState<{ key: string; total: number } | null>(null);
  // 내 주변의 곳 수는 위치가 있어야 센다. 위치는 /api/search의 POST 본문에 싣는다.
  const located = useLocation();
  const nearAt = pickedRegion === NEAR && located.status === "ok" ? located.near : null;
  const countKey =
    pickedRegion === NEAR
      ? `kinds=FESTIVAL,EVENT,EXHIBITION&from=${from}&to=${to}&near=1|${nearAt ?? ""}`
      : `from=${from}&to=${to}${pickedRegion ? `&region=${pickedRegion}` : ""}`;

  useEffect(() => {
    if (opened === 0) return;
    if (pickedRegion === NEAR && nearAt === null) return;
    const abort = new AbortController();
    const total =
      pickedRegion === NEAR
        ? fetchPage(countKey.split("|")[0], 0, 1, nearAt, abort.signal).then((page) => page.total)
        : fetch(`/api/home-count?${countKey}`, { signal: abort.signal })
            .then((res) => (res.ok ? (res.json() as Promise<{ total: number }>) : Promise.reject(new Error())))
            .then((body) => body.total);
    total.then((n) => setCount({ key: countKey, total: n })).catch(() => {});
    return () => abort.abort();
  }, [opened, countKey, pickedRegion, nearAt]);
  const total = count?.key === countKey ? count.total : null;

  const regionName = regions.find((r) => r.code === regionCode)?.name;
  const whenText = when.mode === "today" ? `오늘 ${shortDate(today)}` : when.mode === "weekend" ? "이번 주말" : dateRange(when.from, when.to);
  const whereText = near ? "내 주변" : (regionName ?? "전국");

  function open() {
    // 열 때마다 지금 보고 있는 값에서 시작한다.
    setFrom(when.from);
    setTo(when.to);
    setPickedRegion(region);
    setOpened((n) => n + 1);
    dialog.current?.showModal();
  }

  // 내 주변을 볼 수 없다는 카드의 '지역 고르기'가 이 시트를 연다.
  const openRef = useRef(open);
  useEffect(() => {
    openRef.current = open;
  });
  useEffect(() => {
    const listener = () => openRef.current();
    window.addEventListener(PICK_REGION, listener);
    return () => window.removeEventListener(PICK_REGION, listener);
  }, []);

  const weekend = thisWeekend(today);
  const month = thisMonth(today);
  /** 고른 기간이 빠른 날짜 칩 중 하나와 같으면 그 이름. */
  function quickName(f: string, t: string): string | null {
    if (f === today && t === today) return "오늘";
    if (f === weekend.from && t === weekend.to) return "이번 주말";
    if (f === month.from && t === month.to) return "이번 달";
    return null;
  }
  const picked = quickName(from, to);

  function apply() {
    dialog.current?.close();
    const mode = picked === "오늘" ? "today" : picked === "이번 주말" ? "weekend" : "custom";
    router.push(href({ mode, from, to }, pickedRegion));
  }

  function reset() {
    setFrom(today);
    setTo(today);
    setPickedRegion(null);
  }

  const pickedRegionName =
    pickedRegion === NEAR ? "내 주변" : (regions.find((r) => r.code === pickedRegion)?.name ?? "전국");

  return (
    <>
      <div className={styles.selects}>
        <button type="button" onClick={open} className={styles.select} aria-label={`날짜 ${whenText}, 바꾸기`}>
          <svg className={styles.icon} width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M6 5h12a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2zM4 10h16M8 3v4M16 3v4" />
          </svg>
          <span className={styles.selectText}>
            <span className={styles.selectLabel}>날짜</span>
            <span className={styles.selectValue}>{whenText}</span>
          </span>
          <Chevron />
        </button>
        <button
          type="button"
          onClick={open}
          className={near ? styles.selectOn : styles.select}
          aria-label={`지역 ${whereText}, 바꾸기`}
        >
          <svg className={styles.icon} width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M12 21s7-6.2 7-11a7 7 0 1 0-14 0c0 4.8 7 11 7 11zM12 12.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z" />
          </svg>
          <span className={styles.selectText}>
            <span className={styles.selectLabel}>지역</span>
            <span className={styles.selectValue}>{whereText}</span>
          </span>
          <Chevron />
        </button>
      </div>

      <dialog
        ref={dialog}
        className={sheet.sheet}
        aria-label="날짜와 지역 고르기"
        // 시트 바깥(어두운 곳)을 누르면 닫는다. 바깥을 누르면 눌린 것이 dialog 자신이다.
        onClick={(event) => event.target === event.currentTarget && dialog.current?.close()}
      >
        <div className={sheet.sheetBody}>
          <div className={sheet.handle} aria-hidden="true" />
          <div className={sheet.sheetHead}>
            <h2 className={sheet.sheetTitle}>날짜와 지역</h2>
            <button type="button" className={styles.reset} onClick={reset}>
              초기화
            </button>
          </div>
          <div className={styles.group}>
            <h3 className={styles.subTitle}>날짜</h3>
            <div className={styles.chips}>
              {[
                ["오늘", today, today],
                ["이번 주말", weekend.from, weekend.to],
                ["이번 달", month.from, month.to],
              ].map(([name, f, t]) => (
                <button
                  key={name}
                  type="button"
                  aria-pressed={picked === name}
                  className={picked === name ? sheet.on : sheet.pill}
                  onClick={() => {
                    setFrom(f);
                    setTo(t);
                    // 달력도 고른 기간의 달부터 다시 보이게 한다.
                    setOpened((n) => n + 1);
                  }}
                >
                  {name}
                </button>
              ))}
            </div>
            <p className={sheet.hint}>달력에서 하루를 누르거나, 시작일과 종료일을 차례로 눌러 주세요.</p>
          </div>
          <Calendar
            key={opened}
            today={today}
            from={from}
            to={to}
            onPick={(pickedFrom, pickedTo) => {
              setFrom(pickedFrom);
              setTo(pickedTo);
            }}
          />
          <h3 className={styles.subTitle}>지역</h3>
          <div className={styles.regions}>
            <button
              type="button"
              aria-pressed={pickedRegion === null}
              className={pickedRegion === null ? sheet.on : sheet.pill}
              onClick={() => setPickedRegion(null)}
            >
              전국
            </button>
            <button
              type="button"
              aria-pressed={pickedRegion === NEAR}
              className={pickedRegion === NEAR ? sheet.on : sheet.pill}
              onClick={() => {
                locate();
                setPickedRegion(NEAR);
              }}
            >
              내 주변
            </button>
            {regions.map((r) => (
              <button
                key={r.code}
                type="button"
                aria-pressed={pickedRegion === r.code}
                className={pickedRegion === r.code ? sheet.on : sheet.pill}
                onClick={() => setPickedRegion(r.code)}
              >
                {r.name}
              </button>
            ))}
          </div>
          <button type="button" className={sheet.apply} onClick={apply}>
            {picked ?? dateRange(from, to)} · {pickedRegionName}
            {total !== null && ` ${total.toLocaleString("ko-KR")}곳`} 보기
          </button>
        </div>
      </dialog>
    </>
  );
}

function Chevron() {
  return (
    <svg className={styles.chevron} width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M6 9l6 6 6-6" />
    </svg>
  );
}
