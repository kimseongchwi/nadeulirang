"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import type { Kind, Region } from "@/lib/api";
import { dateRange } from "@/lib/dates";
import {
  EMPTY_SEARCH,
  KINDS,
  MAX_Q,
  SORT_NAMES,
  dateFor,
  dateLabel,
  searchHref,
  toParams,
  type DateCond,
  type SearchState,
  type Sort,
} from "@/lib/search";
import { Calendar } from "./Calendar";
import { KIND_NAMES } from "./PlaceCard";
import styles from "./SearchControls.module.css";
import sheet from "./Sheet.module.css";

/*
 * 찾기 위쪽: 이름 검색칸, 조건 버튼 한 줄, 결과 수와 정렬, 그리고 조건 시트(목업 '찾기 결과', '찾기 조건 시트').
 *
 * 흐름: 조건은 주소에 있다(lib/search.ts). 이 부품은 주소를 바꾸기만 하고, 서버가 주소를 읽어 결과를 다시 만든다.
 *       - 검색칸: 글자를 멈추고 잠깐(0.5초) 지나거나 Enter를 누르면 주소의 q를 바꾼다.
 *       - 종류·지역·날짜·정렬 버튼: 시트를 연다. 시트에서 고르는 값은 '결과 N곳 보기'를 눌러야 주소에 들어간다.
 *       - 무료만: 바로 켜고 끄는 링크다.
 * 선택: 검색칸은 기록을 남기지 않게 router.replace로 바꾼다(글자마다 뒤로 가기가 쌓이지 않는다). 시트의 '보기'는 push다.
 *       결과 수는 서버가 목록을 받아야 알 수 있어, 서버가 만든 조각(count)을 받아 그 자리에 끼운다.
 *       '내 주변'과 '가까운 순'은 위치 기능을 만드는 단계(7단계)에서 켠다. 지금은 가까운 순을 누를 수 없게 둔다.
 */

type Props = { today: string; state: SearchState; regions: Region[]; count: ReactNode };

export function SearchControls({ today, state, regions, count }: Props) {
  const router = useRouter();
  const dialog = useRef<HTMLDialogElement>(null);
  const [opened, setOpened] = useState(0);
  const [draft, setDraft] = useState(state);

  // 검색칸의 글자. 주소의 q가 다른 데서 바뀌면(뒤로 가기, '검색어 지우기') 그 값으로 맞춘다.
  // 이 칸이 보낸 q(sentQ)가 돌아온 것이면 맞추지 않는다. 그사이 더 친 글자를 지우지 않으려는 것이다.
  const [text, setText] = useState(state.q);
  const [seenQ, setSeenQ] = useState(state.q);
  const [sentQ, setSentQ] = useState<string | null>(null);
  if (seenQ !== state.q) {
    setSeenQ(state.q);
    if (state.q === sentQ) setSentQ(null);
    else if (text.trim() !== state.q) setText(state.q);
  }

  function sendQ(q: string) {
    setSentQ(q);
    router.replace(searchHref({ ...state, q }), { scroll: false });
  }

  useEffect(() => {
    const q = text.trim();
    if (q === state.q) return;
    const timer = setTimeout(() => {
      setSentQ(q);
      router.replace(searchHref({ ...state, q }), { scroll: false });
    }, 500);
    return () => clearTimeout(timer);
  }, [text, state, router]);

  function open() {
    setDraft(state);
    setOpened((n) => n + 1);
    dialog.current?.showModal();
  }

  const regionName = regions.find((r) => r.code === state.region)?.name;
  const kindsLabel =
    state.kinds.length === 0
      ? null
      : state.kinds.length <= 3
        ? state.kinds.map((kind) => KIND_NAMES[kind]).join("·")
        : `종류 ${state.kinds.length}개`;
  const whenLabel = dateLabel(state.date);

  return (
    <header className={styles.header}>
      <form
        role="search"
        onSubmit={(event) => {
          event.preventDefault();
          // 휴대폰 자판을 내린다.
          (document.activeElement as HTMLElement | null)?.blur();
          const q = text.trim();
          if (q !== state.q) sendQ(q);
        }}
      >
        <label className={styles.field}>
          <SearchIcon />
          <input
            type="search"
            value={text}
            maxLength={MAX_Q}
            placeholder="이름으로 찾기"
            aria-label="이름으로 찾기"
            enterKeyHint="search"
            className={styles.input}
            onChange={(event) => setText(event.target.value)}
          />
        </label>
      </form>

      <div className={styles.chips}>
        <button type="button" onClick={open} className={kindsLabel ? sheet.on : sheet.pill}>
          {kindsLabel ?? "종류"}
        </button>
        <button type="button" onClick={open} className={regionName ? sheet.on : sheet.pill}>
          {regionName ?? "지역"}
        </button>
        <button type="button" onClick={open} className={whenLabel ? sheet.on : sheet.pill}>
          {whenLabel ?? "날짜"}
        </button>
        <Link
          href={searchHref({ ...state, free: !state.free })}
          scroll={false}
          className={state.free ? sheet.on : sheet.pill}
          aria-pressed={state.free}
          role="button"
        >
          무료만
        </Link>
      </div>

      <div className={styles.countRow}>
        <div className={styles.count} aria-live="polite">
          {count}
        </div>
        <button type="button" onClick={open} className={styles.sort}>
          <SortIcon />
          {SORT_NAMES[state.sort]}
        </button>
      </div>

      <dialog
        ref={dialog}
        className={sheet.sheet}
        aria-label="찾기 조건"
        onClick={(event) => event.target === event.currentTarget && dialog.current?.close()}
      >
        {opened > 0 && (
          <SearchSheet
            key={opened}
            today={today}
            draft={draft}
            setDraft={setDraft}
            regions={regions}
            onApply={() => {
              dialog.current?.close();
              router.push(searchHref(draft));
            }}
          />
        )}
      </dialog>
    </header>
  );
}

type SheetProps = {
  today: string;
  draft: SearchState;
  setDraft: (state: SearchState) => void;
  regions: Region[];
  onApply: () => void;
};

/** 조건 시트의 안쪽. 열 때마다 새로 그려(key) 지난번에 펼친 지역·달력을 접는다. */
function SearchSheet({ today, draft, setDraft, regions, onApply }: SheetProps) {
  const [allRegions, setAllRegions] = useState(false);
  const [calendar, setCalendar] = useState(draft.date.mode === "custom");
  const total = useCount(draft);

  function toggleKind(kind: Kind) {
    const kinds = draft.kinds.includes(kind) ? draft.kinds.filter((k) => k !== kind) : [...draft.kinds, kind];
    // 다섯 종류를 다 고른 것은 고르지 않은 것과 같다.
    setDraft({ ...draft, kinds: kinds.length === KINDS.length ? [] : KINDS.filter((k) => kinds.includes(k)) });
  }

  function pickDate(mode: "today" | "weekend" | "month") {
    setCalendar(false);
    setDraft({ ...draft, date: draft.date.mode === mode ? { mode: "any" } : dateFor(mode, today) });
  }

  function pickCustom() {
    if (calendar) {
      // 달력을 접으면 직접 고른 날짜도 푼다.
      setCalendar(false);
      if (draft.date.mode === "custom") setDraft({ ...draft, date: { mode: "any" } });
      return;
    }
    setCalendar(true);
    if (draft.date.mode !== "custom") setDraft({ ...draft, date: { mode: "custom", from: today, to: today } });
  }

  const picked = regions.find((r) => r.code === draft.region);
  const shownRegions = allRegions ? regions : picked ? [picked] : [];
  const date: DateCond = draft.date;

  return (
    <div className={sheet.sheetBody}>
      <div className={sheet.handle} aria-hidden="true" />
      <div className={sheet.sheetHead}>
        <h2 className={sheet.sheetTitle}>조건</h2>
        <button
          type="button"
          className={styles.clear}
          onClick={() => {
            setCalendar(false);
            setDraft({ ...EMPTY_SEARCH, q: draft.q, sort: draft.sort });
          }}
        >
          모두 지우기
        </button>
      </div>

      <Group title="종류">
        {KINDS.map((kind) => (
          <Chip key={kind} on={draft.kinds.includes(kind)} onClick={() => toggleKind(kind)}>
            {KIND_NAMES[kind]}
          </Chip>
        ))}
      </Group>

      <Group title="지역">
        <Chip on={draft.region === null} onClick={() => setDraft({ ...draft, region: null })}>
          전국
        </Chip>
        {shownRegions.map((r) => (
          <Chip key={r.code} on={draft.region === r.code} onClick={() => setDraft({ ...draft, region: r.code })}>
            {r.name}
          </Chip>
        ))}
        {!allRegions && regions.length > 0 && (
          <button type="button" className={sheet.pill} onClick={() => setAllRegions(true)}>
            다른 지역
          </button>
        )}
      </Group>

      <Group title="날짜">
        <Chip on={date.mode === "today"} onClick={() => pickDate("today")}>
          오늘
        </Chip>
        <Chip on={date.mode === "weekend"} onClick={() => pickDate("weekend")}>
          이번 주말
        </Chip>
        <Chip on={date.mode === "month"} onClick={() => pickDate("month")}>
          이번 달
        </Chip>
        <Chip on={date.mode === "custom"} onClick={pickCustom}>
          {date.mode === "custom" ? dateRange(date.from, date.to) : "날짜 고르기"}
        </Chip>
      </Group>
      {calendar && date.mode === "custom" && (
        <Calendar
          today={today}
          from={date.from}
          to={date.to}
          onPick={(from, to) => setDraft({ ...draft, date: { mode: "custom", from, to } })}
        />
      )}

      <Group title="요금" note="요금이 미확인인 곳은 무료만 보기에서 빠져요.">
        <Chip on={draft.free} onClick={() => setDraft({ ...draft, free: !draft.free })}>
          무료만
        </Chip>
      </Group>

      <Group title="정렬" note="가까운 순은 위치를 허용했을 때만 고를 수 있어요.">
        {(Object.keys(SORT_NAMES) as Sort[]).map((sort) => (
          <Chip key={sort} on={draft.sort === sort} onClick={() => setDraft({ ...draft, sort })}>
            {SORT_NAMES[sort]}
          </Chip>
        ))}
        <button type="button" className={sheet.pill} disabled>
          가까운 순
        </button>
      </Group>

      <button type="button" className={sheet.apply} onClick={onApply}>
        {total === null ? "결과 보기" : `결과 ${total.toLocaleString("ko-KR")}곳 보기`}
      </button>
    </div>
  );
}

/** 시트에서 고르는 조건의 곳 수. 고를 때마다 Next.js 서버(/api/search)에 묻고, 답이 오기 전이나 실패하면 null이다. */
function useCount(draft: SearchState): number | null {
  const key = toParams(draft).toString();
  const [count, setCount] = useState<{ key: string; total: number } | null>(null);
  useEffect(() => {
    const abort = new AbortController();
    fetch(`/api/search?${key}${key ? "&" : ""}limit=1`, { signal: abort.signal })
      .then((res) => (res.ok ? (res.json() as Promise<{ total: number }>) : null))
      .then((body) => {
        if (body) setCount({ key, total: body.total });
      })
      .catch(() => {});
    return () => abort.abort();
  }, [key]);
  return count?.key === key ? count.total : null;
}

function Group({ title, note, children }: { title: string; note?: string; children: ReactNode }) {
  return (
    <section className={styles.group}>
      <h3 className={styles.groupTitle}>{title}</h3>
      <div className={styles.groupChips}>{children}</div>
      {note && <p className={sheet.hint}>{note}</p>}
    </section>
  );
}

function Chip({ on, onClick, children }: { on: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" aria-pressed={on} className={on ? sheet.on : sheet.pill} onClick={onClick}>
      {children}
    </button>
  );
}

function SearchIcon() {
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
      <path d="M11 4a7 7 0 1 1 0 14 7 7 0 0 1 0-14zM16.5 16.5L21 21" />
    </svg>
  );
}

function SortIcon() {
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
      <path d="M7 5v14M7 19l-3-3M7 19l3-3M17 19V5M17 5l-3 3M17 5l3 3" />
    </svg>
  );
}
