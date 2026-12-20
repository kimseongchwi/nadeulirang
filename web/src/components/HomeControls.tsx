"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import type { Region } from "@/lib/api";
import { dateRange, shortDate } from "@/lib/dates";
import { locate } from "@/lib/location";
import { fetchPage } from "@/lib/near";
import { Calendar } from "./Calendar";
import { PICK_REGION, useLocation } from "./Near";
import styles from "./HomeControls.module.css";
import sheet from "./Sheet.module.css";

/*
 * 홈 위쪽의 '언제'·'어디' 버튼과, 날짜·지역을 고르는 시트(목업 '홈', '홈 날짜·지역 시트').
 *
 * 문제: 고른 날짜와 지역에 따라 목록이 달라진다. 새로 고침하거나 링크를 보내도 같은 목록이 나와야 한다.
 * 흐름: 고른 값은 주소에 둔다(/?from=2026-12-19&to=2026-12-20&region=48). 버튼은 그 주소로 가는 링크이고,
 *       서버가 주소를 읽어 목록을 다시 만든다. 이 부품은 시트를 여닫고 달력에서 고르는 일만 한다.
 * 선택: 시트는 브라우저의 <dialog>로 만든다. 바깥을 가리고, Esc로 닫히고, 초점이 안에 머무는 것을 브라우저가 해 준다.
 *       '내 주변'은 주소에 near=1만 둔다(좌표는 두지 않는다). 누를 때 위치를 얻기 시작하고(처음이면 브라우저가 허용을 묻는다),
 *       목록은 브라우저가 받는다(components/Near.tsx). 목업의 시트에는 내 주변이 없지만, 내 주변으로 보는 중에 시트를 열면
 *       무엇을 고른 상태인지 보이도록 지역 줄에 함께 둔다.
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

  function apply() {
    dialog.current?.close();
    const mode = from === today && to === today ? "today" : "custom";
    router.push(href({ mode, from, to }, pickedRegion));
  }

  const pickedRegionName =
    pickedRegion === NEAR ? "내 주변" : (regions.find((r) => r.code === pickedRegion)?.name ?? "전국");

  return (
    <>
      <div className={styles.row}>
        <span className={styles.label}>언제</span>
        <Link
          href={href({ mode: "today" }, region)}
          className={when.mode === "today" ? sheet.on : sheet.pill}
          aria-current={when.mode === "today" ? "true" : undefined}
        >
          오늘 {shortDate(today)}
        </Link>
        <Link
          href={href({ mode: "weekend" }, region)}
          className={when.mode === "weekend" ? sheet.on : sheet.pill}
          aria-current={when.mode === "weekend" ? "true" : undefined}
        >
          이번 주말
        </Link>
        <button type="button" onClick={open} className={when.mode === "custom" ? sheet.on : sheet.pill}>
          {when.mode === "custom" ? dateRange(when.from, when.to) : "날짜"}
        </button>
      </div>
      <div className={styles.row}>
        <span className={styles.label}>어디</span>
        <Link
          href={href(when, null)}
          className={region ? sheet.pill : sheet.on}
          aria-current={region ? undefined : "true"}
        >
          전국
        </Link>
        <Link
          href={href(when, NEAR)}
          // 누르는 그때 위치를 얻기 시작한다. 처음이면 브라우저가 허용을 묻는다.
          onClick={() => locate()}
          className={near ? sheet.on : sheet.pill}
          aria-current={near ? "true" : undefined}
        >
          내 주변
        </Link>
        <button type="button" onClick={open} className={regionName ? sheet.on : sheet.pill}>
          {regionName ?? "지역 고르기"}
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
            <h2 className={sheet.sheetTitle}>언제</h2>
            <span className={sheet.hint}>하루 또는 시작과 끝을 눌러 주세요</span>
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
          <h2 className={sheet.sheetTitle}>어디</h2>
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
            {dateRange(from, to)} · {pickedRegionName}
            {total !== null && ` ${total.toLocaleString("ko-KR")}곳`} 보기
          </button>
        </div>
      </dialog>
    </>
  );
}
