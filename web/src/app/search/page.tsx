import { io } from "next/cache";
import Link from "next/link";
import { Suspense } from "react";
import { MoreResults } from "@/components/MoreResults";
import { NearCount, NearResults } from "@/components/Near";
import { PlaceCard, PlaceCardSkeleton } from "@/components/PlaceCard";
import { LoadFailed } from "@/components/Retry";
import { SearchControls } from "@/components/SearchControls";
import { StaleEvents } from "@/components/StaleEvents";
import { fetchPlaces, fetchRegions, type Page } from "@/lib/api";
import { seoulToday } from "@/lib/dates";
import {
  EMPTY_SEARCH,
  dateFor,
  readSearch,
  searchHref,
  toParams,
  toPlaceQuery,
  type SearchState,
} from "@/lib/search";
import styles from "./page.module.css";

/*
 * 찾기(기획서 3장, 목업 '찾기 결과', '찾기 조건 시트', '찾기 결과 없음').
 *
 * 흐름: 주소의 조건을 읽는다(lib/search.ts) → Next.js 서버가 Spring의 /api/places로 첫 쪽(20곳)을 받아 카드로 그린다
 *       → 나머지는 브라우저가 스크롤에 맞춰 /api/search로 이어 받는다(MoreResults).
 *       결과가 없으면 조건을 하나씩 푼 경우의 곳 수를 함께 세어 '풀면 나오는 조건'을 보여 준다.
 * 선택: 조건을 주소에 두어 새로 고침·뒤로 가기·링크 공유가 그대로 된다. 홈의 '모두 보기'도 이 주소로 온다.
 *       첫 쪽을 기다리는 동안에도 검색칸과 조건 버튼은 먼저 보이고, 목록 자리에는 카드 모양 자리를 둔다.
 *       조건이 바뀌면 <Suspense key>가 바뀌어 지난 결과 대신 카드 모양 자리를 다시 보여 준다.
 *       내 주변(near=1)은 내 위치가 있어야 해서 서버가 미리 그리지 않고 브라우저가 받는다(components/Near.tsx).
 *       광고 자리(9단계)는 그 단계에서 넣는다.
 */

const PAGE_SIZE = 20;

type Query = { [key: string]: string | string[] | undefined };

function one(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export default function SearchPage(props: PageProps<"/search">) {
  return (
    <main>
      <h1 className={styles.hidden}>찾기</h1>
      <Suspense fallback={<ListSkeleton />}>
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
          <Suspense key={key} fallback={<span>결과를 세는 중</span>}>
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
        <Results state={state} page={page} today={today} query={key} />
      </Suspense>
    </>
  );
}

async function Count({ page }: { page: Promise<Page | null> }) {
  const result = await page;
  return result ? <span>결과 {result.total.toLocaleString("ko-KR")}곳</span> : null;
}

type ResultsProps = { state: SearchState; page: Promise<Page | null>; today: string; query: string };

async function Results({ state, page, today, query }: ResultsProps) {
  const result = await page;
  if (result === null) {
    return (
      <div className={styles.list}>
        <LoadFailed />
      </div>
    );
  }
  if (result.total === 0) return <Empty state={state} today={today} />;
  return (
    <div className={styles.list}>
      {result.items.map((card) => (
        <PlaceCard key={card.id} card={card} today={today} />
      ))}
      {result.nextOffset !== null && (
        <MoreResults
          query={query}
          nextOffset={result.nextOffset}
          today={today}
          firstIds={result.items.map((card) => card.id)}
        />
      )}
    </div>
  );
}

/** 조건 하나를 푼 찾기. 풀 수 있는 조건만, 넓히는 순서대로(목업 '찾기 결과 없음'). */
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
  if (state.kinds.length > 0) list.push({ label: "종류를 모두로 넓히기", state: { ...state, kinds: [] } });
  if (state.free) list.push({ label: "무료만 끄기", state: { ...state, free: false } });
  if (state.q) list.push({ label: `검색어 ‘${state.q}’ 지우기`, state: { ...state, q: "" } });
  return list;
}

async function Empty({ state, today }: { state: SearchState; today: string }) {
  const options = relaxations(state, today);
  const counted = await Promise.all(
    options.map(async (option) => ({
      ...option,
      total: (await fetchPlaces({ ...toPlaceQuery(option.state), limit: 1 }))?.total ?? null,
    })),
  );
  // 풀어도 0곳인 조건은 권하지 않는다. 세지 못한 것은 숫자 없이 둔다.
  const shown = counted.filter((option) => option.total !== 0);
  const hasConditions = options.length > 0;
  return (
    <div className={styles.empty}>
      <div className={styles.emptyHead}>
        <h2 className={styles.emptyTitle}>
          {hasConditions ? "조건에 맞는 곳이 없어요" : "아직 보여 드릴 곳이 없어요"}
        </h2>
        {shown.length > 0 && <p className={styles.emptyNote}>조건을 하나 풀면 아래만큼 나와요.</p>}
      </div>
      {shown.length > 0 && (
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
      )}
      {hasConditions && (
        <Link href={searchHref({ ...EMPTY_SEARCH, sort: state.sort })} className={styles.clearAll}>
          조건 모두 지우기
        </Link>
      )}
    </div>
  );
}

function ListSkeleton() {
  return (
    <div className={styles.list} aria-busy="true">
      <PlaceCardSkeleton />
      <PlaceCardSkeleton />
      <PlaceCardSkeleton />
    </div>
  );
}
