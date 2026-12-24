import type { Metadata } from "next";
import { io } from "next/cache";
import Link from "next/link";
import { Suspense } from "react";
import { MoreResults } from "@/components/MoreResults";
import { NearCount, NearResults } from "@/components/Near";
import { KIND_NAMES, PlaceCard, PlaceList } from "@/components/PlaceCard";
import { KindScene, scenePicks, Spot } from "@/components/Scene";
import { AD_ENABLED, AdSlot } from "@/components/AdSlot";
import { Bone, CountSkeleton, ListSkeleton, SearchSkeleton } from "@/components/Skeleton";
import { LoadFailed } from "@/components/Retry";
import { SearchControls } from "@/components/SearchControls";
import { StaleEvents } from "@/components/StaleEvents";
import { fetchPlaces, fetchRegions, type Page, type Region } from "@/lib/api";
import { seoulToday } from "@/lib/dates";
import {
  DATED_KINDS,
  EMPTY_SEARCH,
  KINDS,
  dateFor,
  dateLabel,
  isBlankSearch,
  readSearch,
  searchHref,
  tidyKinds,
  toParams,
  toPlaceQuery,
  type SearchState,
} from "@/lib/search";
import styles from "./page.module.css";

/*
 * 검색(기획서 3장, 목업 최종판 '검색 첫 화면', '검색 결과', '검색 조건 시트', '검색 결과 없음').
 *
 * 흐름: 주소의 조건을 읽는다(lib/search.ts) → Next.js 서버가 Spring의 /api/places로 첫 쪽(20곳)을 받아 카드로 그린다
 *       → 나머지는 브라우저가 스크롤에 맞춰 /api/search로 이어 받는다(MoreResults).
 *       결과가 없으면 조건을 하나씩 푼 경우의 곳 수를 함께 세어 '풀면 나오는 조건'을 보여 준다.
 *       검색어도 조건도 없으면(하단 '검색' 탭) 결과 대신 검색 첫 화면이다: 종류로 둘러보기, 바로 찾기, 이번 주말 행사가 많은 지역.
 *       홈의 '전체 ›'와 바로가기는 조건이 걸린 주소로 오므로 곧바로 결과가 나온다.
 * 선택: 조건을 주소에 두어 새로 고침·뒤로 가기·링크 공유가 그대로 된다. 홈의 '모두 보기'도 이 주소로 온다.
 *       첫 쪽을 기다리는 동안에도 검색칸과 조건 버튼은 먼저 보이고, 목록 자리에는 카드 모양 자리를 둔다.
 *       조건이 바뀌면 <Suspense key>가 바뀌어 지난 결과 대신 카드 모양 자리를 다시 보여 준다.
 *       내 주변(near=1)은 내 위치가 있어야 해서 서버가 미리 그리지 않고 브라우저가 받는다(components/Near.tsx).
 *       광고 자리(9단계)는 그 단계에서 넣는다.
 */

const PAGE_SIZE = 20;
/** 목록 사이 광고 한 칸의 자리: 이 줄 수 뒤. */
const AD_AFTER = 4;

type Query = { [key: string]: string | string[] | undefined };

function one(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export const metadata: Metadata = { title: "검색 · 나들이랑" };

export default function SearchPage(props: PageProps<"/search">) {
  return (
    <main>
      <Suspense fallback={<SearchSkeleton />}>
        <SearchContent searchParams={props.searchParams} />
      </Suspense>
    </main>
  );
}

async function SearchContent({ searchParams }: { searchParams: Promise<Query> }) {
  const query = await searchParams;
  // '오늘'·'이번 주말'은 요청할 때마다 서울 날짜로 다시 계산한다(홈과 같은 이유).
  await io();
  const today = seoulToday();
  const state = readSearch((key) => one(query[key]), today);
  const regions = (await fetchRegions()) ?? [];
  // 없는 지역 코드는 버린다. 지역 목록을 못 받았으면 Spring이 코드를 다시 확인한다.
  if (state.region && regions.length > 0 && !regions.some((r) => r.code === state.region)) state.region = null;

  const key = toParams(state).toString();

  if (isBlankSearch(state)) {
    return (
      <>
        <SearchControls today={today} state={state} regions={regions} count={null} />
        <SearchStart today={today} regions={regions} />
      </>
    );
  }

  if (state.near) {
    return (
      <>
        <SearchControls today={today} state={state} regions={regions} count={<NearCount key={key} query={key} />} />
        <Suspense fallback={null}>
          <div className={styles.notices}>
            <StaleEvents />
          </div>
        </Suspense>
        <NearResults key={key} query={key} state={state} today={today} />
      </>
    );
  }

  const page = fetchPlaces({ ...toPlaceQuery(state), limit: PAGE_SIZE });

  return (
    <>
      <SearchControls
        today={today}
        state={state}
        regions={regions}
        count={
          <Suspense key={key} fallback={<CountSkeleton />}>
            <Count page={page} />
          </Suspense>
        }
      />
      <Suspense fallback={null}>
        <div className={styles.notices}>
          <StaleEvents />
        </div>
      </Suspense>
      <Suspense key={key} fallback={<ListSkeleton />}>
        <Results state={state} page={page} today={today} query={key} regions={regions} />
      </Suspense>
    </>
  );
}

async function Count({ page }: { page: Promise<Page | null> }) {
  const result = await page;
  return result ? (
    <span>
      결과 <b>{result.total.toLocaleString("ko-KR")}곳</b>
    </span>
  ) : null;
}

type ResultsProps = { state: SearchState; page: Promise<Page | null>; today: string; query: string; regions: Region[] };

async function Results({ state, page, today, query, regions }: ResultsProps) {
  const result = await page;
  if (result === null) {
    return (
      <div className={styles.list}>
        <LoadFailed />
      </div>
    );
  }
  if (result.total === 0) return <Empty state={state} today={today} regions={regions} />;
  const split = AD_ENABLED ? AD_AFTER : result.items.length;
  const { picks, recent } = scenePicks(result.items);
  return (
    <div className={styles.list}>
      {/* 광고 한 칸은 넷째 줄 뒤에 둔다(새 시안). 광고가 없으면 한 카드로 이어진다. */}
      <PlaceList>
        {result.items.slice(0, split).map((card, i) => (
          <PlaceCard key={card.id} card={card} today={today} pick={picks[i]} />
        ))}
      </PlaceList>
      {result.items.length > split && (
        <>
          <AdSlot />
          <PlaceList>
            {result.items.slice(split).map((card, i) => (
              <PlaceCard key={card.id} card={card} today={today} pick={picks[split + i]} />
            ))}
          </PlaceList>
        </>
      )}
      {result.nextOffset !== null && (
        <MoreResults
          query={query}
          nextOffset={result.nextOffset}
          today={today}
          firstIds={result.items.map((card) => card.id)}
          recent={recent}
        />
      )}
    </div>
  );
}

/** 조건 하나를 푼 검색. 풀 수 있는 조건만, 넓히는 순서대로(목업 '검색 결과 없음'). */
function relaxations(state: SearchState, today: string): { label: string; state: SearchState }[] {
  const list: { label: string; state: SearchState }[] = [];
  if (state.region) list.push({ label: "지역을 전국으로 넓히기", state: { ...state, region: null } });
  if (state.date.mode !== "any") {
    const month = dateFor("month", today);
    // 이번 달이 지금 고른 기간을 다 품을 때만 '넓히기'다. 아니면 날짜 조건을 푼다.
    const widens =
      state.date.mode !== "month" &&
      month.mode !== "any" &&
      month.from <= state.date.from &&
      state.date.to <= month.to;
    list.push(
      widens
        ? { label: "날짜를 이번 달로 넓히기", state: { ...state, date: month } }
        : { label: "날짜 조건 풀기", state: { ...state, date: { mode: "any" } } },
    );
  }
  // 날짜가 있으면 종류를 비워도 축제·행사·전시만 찾으므로, 다섯 종류를 모두 골라 넓힌다.
  if (state.kinds.length > 0 && state.kinds.length < KINDS.length) {
    list.push({ label: "종류를 전체로 넓히기", state: { ...state, kinds: tidyKinds(KINDS, state.date) } });
  } else if (state.kinds.length === 0 && state.date.mode !== "any") {
    list.push({ label: "박물관·문화관광지도 함께 보기", state: { ...state, kinds: KINDS } });
  }
  if (state.free) list.push({ label: "무료만 끄기", state: { ...state, free: false } });
  if (state.q) list.push({ label: `검색어 ‘${state.q}’ 지우기`, state: { ...state, q: "" } });
  return list;
}

/** '전시 · 세종 · 오늘 · 무료만'. 고른 조건을 사람이 읽는 말로. */
function conditionNames(state: SearchState, regions: Region[]): string[] {
  const names: string[] = [];
  if (state.kinds.length > 0) names.push(state.kinds.map((kind) => KIND_NAMES[kind]).join("·"));
  if (state.near) names.push("내 주변");
  else if (state.region) names.push(regions.find((r) => r.code === state.region)?.name ?? "지역");
  const when = dateLabel(state.date);
  if (when) names.push(when);
  if (state.free) names.push("무료만");
  return names;
}

async function Empty({ state, today, regions }: { state: SearchState; today: string; regions: Region[] }) {
  const options = relaxations(state, today);
  const counted = await Promise.all(
    options.map(async (option) => ({
      ...option,
      total: (await fetchPlaces({ ...toPlaceQuery(option.state), limit: 1 }))?.total ?? null,
    })),
  );
  // 풀어도 0곳인 조건은 권하지 않는다. 세지 못한 것은 숫자 없이 둔다.
  const shown = counted.filter((option) => option.total !== 0);
  const names = conditionNames(state, regions);
  const searched = [
    state.q ? `검색어 “${state.q}”` : null,
    names.length > 0 ? `조건 ${names.length}개(${names.join(" · ")})` : null,
  ].filter(Boolean);
  return (
    <div className={styles.empty}>
      <div className={styles.emptyHead}>
        <Spot kind="find" />
        <h2 className={`${styles.emptyTitle} title-font`}>맞는 곳을 찾지 못했어요</h2>
        <p className={styles.emptyNote}>
          {searched.length > 0 && `${searched.join(", ")}에 맞는 곳이 없어요. `}
          {shown.length > 0 && "하나만 바꿔 보세요."}
        </p>
      </div>
      {shown.length > 0 && (
        <>
          <div className={styles.relaxList}>
            {shown.map((option) => (
              <Link key={option.label} href={searchHref(option.state)} className={styles.relax}>
                <span>{option.label}</span>
                {option.total !== null && (
                  <span className={styles.relaxCount}>{option.total.toLocaleString("ko-KR")}곳</span>
                )}
              </Link>
            ))}
          </div>
        </>
      )}
      <Link href={searchHref({ ...EMPTY_SEARCH, sort: state.sort })} className={styles.clearAll}>
        조건 모두 풀고 다시 보기
      </Link>
    </div>
  );
}

/* ---------- 검색 첫 화면 ---------- */

/**
 * 바로 찾기 칩. 축제·행사·전시에서 조건 하나로 찾고, 곳 수를 함께 보인다.
 * 늘 여는 곳까지 세면 어느 날짜든 5천 곳이 넘어 숫자가 고르는 데 도움이 되지 않는다.
 */
function quickSearches(today: string): { label: string; state: SearchState }[] {
  const base: SearchState = { ...EMPTY_SEARCH, kinds: DATED_KINDS };
  return [
    { label: "오늘", state: { ...base, date: dateFor("today", today) } },
    { label: "이번 주말", state: { ...base, date: dateFor("weekend", today) } },
    { label: "이번 달", state: { ...base, date: dateFor("month", today) } },
    { label: "무료", state: { ...base, free: true } },
  ];
}

/** 이번 주말 행사가 많은 지역: 시도마다 이번 주말의 축제·행사·전시 수를 세어 많은 4곳. */
const TOP_REGIONS = 4;
/** 지역 이름 앞의 색 점(꾸밈). */
const DOTS = ["var(--kind-festival)", "var(--kind-exhibition)", "var(--kind-event)", "var(--kind-museum)"];

function SearchStart({ today, regions }: { today: string; regions: Region[] }) {
  return (
    <div className={styles.start}>
      <section className={styles.startSection}>
        <h2 className={styles.startTitle}>종류로 둘러보기</h2>
        <nav aria-label="종류로 둘러보기" className={styles.kinds}>
          {KINDS.map((kind) => (
            <Link key={kind} href={searchHref({ ...EMPTY_SEARCH, kinds: [kind] })} className={styles.kindLink}>
              <KindScene kind={kind} className={styles.kindArt} />
              <span className={styles.kindRow}>
                <span className="title-font">{KIND_NAMES[kind]}</span>
                <Suspense fallback={null}>
                  <QuickCount state={{ ...EMPTY_SEARCH, kinds: [kind] }} unit />
                </Suspense>
              </span>
            </Link>
          ))}
        </nav>
      </section>
      <section className={styles.startSection}>
        <h2 className={styles.startTitle}>축제·행사·전시 바로 찾기</h2>
        <div className={styles.quick}>
          {quickSearches(today).map((quick) => (
            <Link key={quick.label} href={searchHref(quick.state)} className={styles.quickLink}>
              {quick.label}
              <Suspense fallback={<Bone w={32} h={12} />}>
                <QuickCount state={quick.state} />
              </Suspense>
            </Link>
          ))}
        </div>
      </section>
      <Suspense fallback={<BusyRegionsSkeleton />}>
        <BusyRegions today={today} regions={regions} />
      </Suspense>
    </div>
  );
}

/** '이번 주말 행사가 많은 지역'을 세는 동안: 제목과 네 줄. */
function BusyRegionsSkeleton() {
  return (
    <section className={styles.startSection} aria-busy="true">
      <h2 className={styles.startTitle}>이번 주말 행사가 많은 지역</h2>
      <div className={styles.rows}>
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className={styles.row}>
            <Bone w={64} h={15} />
            <Bone w={40} h={13} />
          </div>
        ))}
      </div>
    </section>
  );
}

async function QuickCount({ state, unit = false }: { state: SearchState; unit?: boolean }) {
  const page = await fetchPlaces({ ...toPlaceQuery(state), limit: 1 });
  return page ? (
    <span className={styles.quickCount}>
      {page.total.toLocaleString("ko-KR")}
      {unit && "곳"}
    </span>
  ) : null;
}

async function BusyRegions({ today, regions }: { today: string; regions: Region[] }) {
  const weekend = dateFor("weekend", today);
  const counted = await Promise.all(
    regions.map(async (region) => {
      const state: SearchState = { ...EMPTY_SEARCH, kinds: DATED_KINDS, region: region.code, date: weekend };
      const page = await fetchPlaces({ ...toPlaceQuery(state), limit: 1 });
      return { region, state, total: page?.total ?? 0 };
    }),
  );
  const top = counted
    .filter((item) => item.total > 0)
    .sort((a, b) => b.total - a.total)
    .slice(0, TOP_REGIONS);
  // 세지 못했거나 이번 주말에 열리는 곳이 없으면 구간을 두지 않는다.
  if (top.length === 0) return null;
  return (
    <section className={styles.startSection}>
      <h2 className={styles.startTitle}>이번 주말 행사가 많은 지역</h2>
      <div className={styles.rows}>
        {top.map((item, index) => (
          <Link key={item.region.code} href={searchHref(item.state)} className={styles.row}>
            <span className={styles.rowName}>
              <i className={styles.dot} style={{ background: DOTS[index % DOTS.length] }} />
              {item.region.name}
            </span>
            <span className={styles.rowCount}>{item.total.toLocaleString("ko-KR")}곳</span>
          </Link>
        ))}
      </div>
    </section>
  );
}

