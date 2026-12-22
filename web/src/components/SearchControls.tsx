"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import type { Kind, Region } from "@/lib/api";
import { dateRange } from "@/lib/dates";
import { locate } from "@/lib/location";
import { fetchPage } from "@/lib/near";
import {
  EMPTY_SEARCH,
  KINDS,
  MAX_Q,
  SORT_NAMES,
  conditionCount,
  dateFor,
  dateLabel,
  onlyPermanent,
  searchHref,
  sortName,
  tidyKinds,
  toParams,
  type DateCond,
  type SearchState,
  type Sort,
} from "@/lib/search";
import { Calendar } from "./Calendar";
import { PICK_REGION, useLocation } from "./Near";
import { KIND_ICONS, KIND_NAMES, kindStyle } from "./PlaceCard";
import styles from "./SearchControls.module.css";
import sheet from "./Sheet.module.css";
import { SheetHead } from "./SheetHead";

/*
 * 검색 위쪽: 제목, 이름 검색칸, 필터 아이콘과 셀렉트 셋(종류·지역·날짜), 결과 수와 정렬, 그리고 조건 시트
 * (목업 최종판 '검색 결과', '검색 조건 시트').
 *
 * 흐름: 조건은 주소에 있다(lib/search.ts). 이 부품은 주소를 바꾸기만 하고, 서버가 주소를 읽어 결과를 다시 만든다.
 *       - 검색칸: 글자를 멈추고 잠깐(0.5초) 지나거나 Enter를 누르면 주소의 q를 바꾼다.
 *       - 필터 아이콘·셀렉트·정렬: 모두 같은 조건 시트를 연다. 시트에서 고르는 값은 'N곳 보기'를 눌러야 주소에 들어간다.
 *         필터 아이콘의 숫자는 고른 조건 수다(검색어는 세지 않는다). 무료만과 정렬은 시트에서만 고른다.
 *       - 검색 첫 화면(검색어도 조건도 없을 때)에는 결과 수와 정렬 줄이 없다.
 * 선택: 검색칸은 기록을 남기지 않게 router.replace로 바꾼다(글자마다 뒤로 가기가 쌓이지 않는다). 시트의 '보기'는 push다.
 *       결과 수는 서버가 목록을 받아야 알 수 있어, 서버가 만든 조각(count)을 받아 그 자리에 끼운다.
 *       지역의 '내 주변'을 누르면 그때 위치를 얻고(처음이면 브라우저가 허용을 묻는다) 정렬을 가까운 순으로 바꾼다.
 *       박물관·문화관광지만 고르면 마감도 시작일도 없어 정렬은 '이름순' 하나다.
 *       가까운 순은 내 주변일 때만 누를 수 있다. 내 주변을 풀면 정렬도 마감 임박순으로 돌아간다.
 */

type Props = { today: string; state: SearchState; regions: Region[]; count: ReactNode | null };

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

  const regionName = state.near ? "내 주변" : regions.find((r) => r.code === state.region)?.name;
  const kindsLabel =
    state.kinds.length === 0
      ? null
      : state.kinds.length <= 2
        ? state.kinds.map((kind) => KIND_NAMES[kind]).join("·")
        : `종류 ${state.kinds.length}개`;
  const whenLabel = dateLabel(state.date);
  const picked = conditionCount(state);

  return (
    <>
      <header className={styles.header}>
        <h1 className={styles.title}>검색</h1>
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
              placeholder="축제·박물관 이름으로 검색"
              aria-label="이름으로 검색"
              enterKeyHint="search"
              className={styles.input}
              onChange={(event) => setText(event.target.value)}
            />
          </label>
        </form>

        <div className={styles.chips} role="group" aria-label="검색 조건">
          <button
            type="button"
            onClick={open}
            className={picked > 0 ? styles.selectOn : styles.select}
            aria-label={picked > 0 ? `필터, 조건 ${picked}개 고름` : "필터"}
          >
            <FilterIcon />
            {picked > 0 ? picked : count === null && "필터"}
          </button>
          <Select label="종류" value={kindsLabel} onClick={open} />
          <Select label="지역" value={regionName ?? null} onClick={open} />
          <Select label="날짜" value={whenLabel} onClick={open} />
        </div>
      </header>

      {count !== null && (
        <div className={styles.countRow}>
          <div className={styles.count} aria-live="polite">
            {count}
          </div>
          <button type="button" onClick={open} className={styles.sort}>
            <SortIcon />
            {sortName(state)}
          </button>
        </div>
      )}

      <dialog
        ref={dialog}
        className={sheet.sheet}
        aria-label="검색 조건"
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
    </>
  );
}

/** 셀렉트 한 칸. 고르지 않았으면 이름표(종류), 골랐으면 고른 값을 보인다. 누르면 조건 시트를 연다. */
function Select({ label, value, onClick }: { label: string; value: string | null; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={value ? styles.selectOn : styles.select}
      aria-label={`${label} ${value ?? "전체"}, 바꾸기`}
    >
      {value ?? label}
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M6 9l6 6 6-6" />
      </svg>
    </button>
  );
}

function FilterIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M4 7h9M17 7h3M4 17h3M11 17h9M15 5v4M9 15v4" />
    </svg>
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
  const [calendar, setCalendar] = useState(draft.date.mode === "custom");
  const total = useCount(draft);

  function toggleKind(kind: Kind) {
    const kinds = draft.kinds.includes(kind) ? draft.kinds.filter((k) => k !== kind) : [...draft.kinds, kind];
    setDraft({ ...draft, kinds: tidyKinds(kinds, draft.date) });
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

  const date: DateCond = draft.date;

  return (
    <div className={sheet.sheetBody}>
      <SheetHead title="조건">
        <button
          type="button"
          className={styles.clear}
          onClick={() => {
            setCalendar(false);
            setDraft({ ...EMPTY_SEARCH, q: draft.q, sort: draft.sort === "near" ? "ending" : draft.sort });
          }}
        >
          초기화
        </button>
      </SheetHead>

      <Group title="종류">
        {KINDS.map((kind) => {
          const on = draft.kinds.includes(kind);
          return (
            <button
              key={kind}
              type="button"
              role="checkbox"
              aria-checked={on}
              className={on ? styles.kindOn : styles.kind}
              style={kindStyle(kind)}
              onClick={() => toggleKind(kind)}
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d={KIND_ICONS[kind]} />
              </svg>
              {KIND_NAMES[kind]}
            </button>
          );
        })}
      </Group>

      <Group title="지역">
        <Chip on={!draft.near && draft.region === null} onClick={() => setDraft(leaveNear({ ...draft, region: null }))}>
          전국
        </Chip>
        <Chip
          on={draft.near}
          onClick={() => {
            locate();
            setDraft({ ...draft, near: true, region: null, sort: "near" });
          }}
        >
          내 주변
        </Chip>
        {regions.map((r) => (
          <Chip key={r.code} on={!draft.near && draft.region === r.code} onClick={() => setDraft(leaveNear({ ...draft, region: r.code }))}>
            {r.name}
          </Chip>
        ))}
      </Group>

      <Group title="날짜" note={
          date.mode !== "any" && draft.kinds.length === 0
            ? "날짜를 고르면 축제·행사·전시만 찾아요. 박물관·문화관광지도 보려면 종류에서 골라 주세요."
            : undefined
        }>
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

      <Group title="요금" note="요금을 확인하지 못한 곳은 무료만 보기에서 빠져요.">
        <Chip on={draft.free} onClick={() => setDraft({ ...draft, free: !draft.free })}>
          무료만
        </Chip>
      </Group>

      <Group title="정렬" note={draft.near ? undefined : "가까운 순은 지역을 내 주변으로 고르면 쓸 수 있어요."}>
        {onlyPermanent(draft.kinds) ? (
          <Chip on={draft.sort !== "near"} onClick={() => setDraft({ ...draft, sort: "ending" })}>
            이름순
          </Chip>
        ) : (
          (["ending", "starting"] as Sort[]).map((sort) => (
            <Chip key={sort} on={draft.sort === sort} onClick={() => setDraft({ ...draft, sort })}>
              {SORT_NAMES[sort]}
            </Chip>
          ))
        )}
        {draft.near ? (
          <Chip on={draft.sort === "near"} onClick={() => setDraft({ ...draft, sort: "near" })}>
            {SORT_NAMES.near}
          </Chip>
        ) : (
          <button type="button" className={sheet.pill} disabled>
            {SORT_NAMES.near}
          </button>
        )}
      </Group>

      <div className={styles.applyBar}>
        <button type="button" className={sheet.apply} onClick={onApply}>
          {total === null ? "결과 보기" : `${total.toLocaleString("ko-KR")}곳 보기`}
        </button>
      </div>
    </div>
  );
}

/** 내 주변을 풀면 가까운 순도 푼다. */
function leaveNear(state: SearchState): SearchState {
  return { ...state, near: false, sort: state.sort === "near" ? "ending" : state.sort };
}

/**
 * 시트에서 고르는 조건의 곳 수. 고를 때마다 Next.js 서버(/api/search)에 묻고, 답이 오기 전이나 실패하면 null이다.
 * 내 주변이면 위치를 얻은 뒤에 좌표를 실어 묻는다.
 */
function useCount(draft: SearchState): number | null {
  const located = useLocation();
  const near = draft.near ? (located.status === "ok" ? located.near : null) : null;
  const key = `${toParams(draft).toString()}|${near ?? ""}`;
  const ready = !draft.near || near !== null;
  const [count, setCount] = useState<{ key: string; total: number } | null>(null);
  useEffect(() => {
    if (!ready) return;
    const abort = new AbortController();
    fetchPage(key.split("|")[0], 0, 1, near, abort.signal)
      .then((page) => setCount({ key, total: page.total }))
      .catch(() => {});
    return () => abort.abort();
  }, [key, near, ready]);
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
