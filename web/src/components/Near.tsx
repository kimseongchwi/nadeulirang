"use client";

import Link from "next/link";
import { useEffect, useState, useSyncExternalStore } from "react";
import homeStyles from "@/app/page.module.css";
import searchStyles from "@/app/search/page.module.css";
import type { Page } from "@/lib/api";
import { locate, readLocation, serverLocation, subscribeLocation, type Located } from "@/lib/location";
import { fetchPage } from "@/lib/near";
import { EMPTY_SEARCH, searchHref, type SearchState } from "@/lib/search";
import { MoreResults } from "./MoreResults";
import { PlaceCard, PlaceCardSkeleton } from "./PlaceCard";
import { CountSkeleton, RowsSkeleton, TileRowSkeleton } from "./Skeleton";
import { PlaceRows } from "./PlaceRows";
import { PlaceTile } from "./PlaceTile";
import { TileRow } from "./TileRow";
import { SectionHead } from "./SectionHead";
import { LoadFailed } from "./Retry";
import { LOCATION, StatusCard, statusButton } from "./StatusCard";

/*
 * 내 주변 목록(목업 '홈 내 주변', '찾기 조건 시트'의 내 주변·가까운 순, '상태 모음'의 위치 권한 없음).
 *
 * 문제: 내 주변 목록은 내 위치가 있어야 만들 수 있다. 위치는 브라우저만 알고, 주소에도 서버 기록에도 남기지 않기로 했다.
 *       그래서 다른 목록과 달리 서버가 미리 그릴 수 없다.
 * 흐름: 화면이 열리면 위치를 얻는다(lib/location.ts) → 얻으면 POST /api/search로 30km 안을 가까운 순으로 받는다 → 카드로 그린다.
 *       위치를 못 쓰면 상태 카드를 보이고, '지역 고르기'는 화면 위쪽의 시트를 연다(pick-region 알림).
 * 선택: 같은 조건·위치의 첫 쪽은 1분 동안 나눠 쓴다(찾기의 결과 수와 목록이 한 번만 받는다).
 */

/** 위쪽 부품(HomeControls·SearchControls)에 지역 시트를 열라고 알린다. */
export const PICK_REGION = "nadeulirang:pick-region";

export function useLocation(): Located {
  return useSyncExternalStore(subscribeLocation, readLocation, serverLocation);
}

const SHARE_MS = 60_000;
const shared = new Map<string, { at: number; page: Promise<Page> }>();

function firstPage(query: string, limit: number, near: string): Promise<Page> {
  const key = `${query}|${near}|${limit}`;
  const hit = shared.get(key);
  if (hit && Date.now() - hit.at < SHARE_MS) return hit.page;
  const page = fetchPage(query, 0, limit, near);
  shared.set(key, { at: Date.now(), page });
  page.catch(() => shared.delete(key));
  return page;
}

type NearPage =
  | { kind: "locating" }
  | { kind: "blocked"; reason: "denied" | "unsupported" | "outside" | "unavailable" }
  | { kind: "loading" }
  | { kind: "failed" }
  | { kind: "ok"; page: Page; near: string };

/** 내 주변 첫 쪽. 열 때 위치를 얻고(처음이면 브라우저가 허용을 묻는다), 얻으면 받는다. */
export function useNearPage(query: string, limit: number): { state: NearPage; retry: () => void } {
  const located = useLocation();
  const [attempt, setAttempt] = useState(0);
  const near = located.status === "ok" ? located.near : null;
  const key = near ? `${query}|${near}|${limit}|${attempt}` : null;
  const [result, setResult] = useState<{ key: string; page: Page | null } | null>(null);

  useEffect(() => {
    locate();
  }, []);

  useEffect(() => {
    if (!key || !near) return;
    let live = true;
    firstPage(query, limit, near).then(
      (page) => live && setResult({ key, page }),
      () => live && setResult({ key, page: null }),
    );
    return () => {
      live = false;
    };
  }, [key, near, query, limit]);

  function retry() {
    if (located.status === "ok") setAttempt((n) => n + 1);
    else locate(true);
  }

  let state: NearPage;
  if (located.status === "idle" || located.status === "asking") state = { kind: "locating" };
  else if (located.status !== "ok") state = { kind: "blocked", reason: located.status };
  else if (result?.key !== key) state = { kind: "loading" };
  else if (result.page === null) state = { kind: "failed" };
  else state = { kind: "ok", page: result.page, near: located.near };
  return { state, retry };
}

/** 위치를 쓸 수 없을 때의 카드. 찾지 못한 것만 다시 시도하고, 나머지는 지역 고르기를 권한다. */
function Blocked({ reason, retry }: { reason: "denied" | "unsupported" | "outside" | "unavailable"; retry: () => void }) {
  return (
    <StatusCard {...LOCATION[reason]}>
      {reason === "unavailable" ? (
        <button type="button" className={statusButton} onClick={retry}>
          다시 시도
        </button>
      ) : (
        <button type="button" className={statusButton} onClick={() => window.dispatchEvent(new Event(PICK_REGION))}>
          지역 고르기
        </button>
      )}
    </StatusCard>
  );
}

/* ---------- 찾기 ---------- */

const PAGE_SIZE = 20;

/** 찾기의 결과 수 자리(내 주변). 목록과 같은 요청을 나눠 쓴다. */
export function NearCount({ query }: { query: string }) {
  const { state } = useNearPage(query, PAGE_SIZE);
  if (state.kind === "ok")
    return (
      <span>
        결과 <b>{state.page.total.toLocaleString("ko-KR")}곳</b> · 30km 안
      </span>
    );
  if (state.kind === "locating") return <span>위치를 찾는 중</span>;
  if (state.kind === "loading") return <CountSkeleton />;
  return null;
}

/** 찾기의 결과 목록(내 주변). */
export function NearResults({ query, state: search, today }: { query: string; state: SearchState; today: string }) {
  const { state, retry } = useNearPage(query, PAGE_SIZE);
  if (state.kind === "locating" || state.kind === "loading") {
    return (
      <div className={searchStyles.list} aria-busy="true">
        <PlaceCardSkeleton />
        <PlaceCardSkeleton />
        <PlaceCardSkeleton />
      </div>
    );
  }
  if (state.kind === "blocked" || state.kind === "failed") {
    return (
      <div className={searchStyles.list}>
        {state.kind === "blocked" ? <Blocked reason={state.reason} retry={retry} /> : <LoadFailed onRetry={retry} />}
      </div>
    );
  }
  const { page, near } = state;
  if (page.total === 0) {
    // 조건을 하나씩 푼 곳 수는 세지 않는다(위치마다 다시 물어야 한다). 가장 넓히는 두 가지만 권한다.
    const wide: SearchState = { ...search, near: false, sort: search.sort === "near" ? "ending" : search.sort };
    return (
      <div className={searchStyles.empty}>
        <div className={searchStyles.emptyHead}>
          <h2 className={searchStyles.emptyTitle}>내 위치 30km 안에는 조건에 맞는 곳이 없어요</h2>
        </div>
        <div className={searchStyles.relaxList}>
          <Link href={searchHref(wide)} className={searchStyles.relax}>
            <span>지역을 전국으로 넓히기</span>
          </Link>
        </div>
        <Link href={searchHref({ ...EMPTY_SEARCH, near: true, sort: "near" })} className={searchStyles.clearAll}>
          조건 모두 풀고 다시 보기
        </Link>
      </div>
    );
  }
  return (
    <div className={searchStyles.list}>
      {page.items.map((card) => (
        <PlaceCard key={card.id} card={card} today={today} />
      ))}
      {page.nextOffset !== null && (
        <MoreResults
          query={query}
          near={near}
          nextOffset={page.nextOffset}
          today={today}
          firstIds={page.items.map((card) => card.id)}
        />
      )}
    </div>
  );
}

/* ---------- 홈 ---------- */

const NEAR_LIMIT = 10;
const EXHIBITION_LIMIT = 4;
const ALWAYS_LIMIT = 5;

/** 홈의 내 주변: 고른 날짜의 가까운 축제·행사(가로 카드)와 전시(줄 목록), 그리고 가까운 박물관·관광지(목록 카드). 모두 가까운 순이다. */
export function NearHome({ from, to, today }: { from: string; to: string; today: string }) {
  const festivals = new URLSearchParams({ kinds: "FESTIVAL,EVENT", from, to, near: "1", sort: "near" }).toString();
  const exhibitions = new URLSearchParams({ kinds: "EXHIBITION", from, to, near: "1", sort: "near" }).toString();
  const always = new URLSearchParams({ kinds: "MUSEUM,CULTURAL_SITE", near: "1", sort: "near" }).toString();
  const first = useNearPage(festivals, NEAR_LIMIT);
  const second = useNearPage(exhibitions, EXHIBITION_LIMIT);
  const third = useNearPage(always, ALWAYS_LIMIT);

  // 위치를 쓸 수 없으면 구간마다 같은 카드를 되풀이하지 않고 한 번만 보인다.
  if (first.state.kind === "blocked") {
    return (
      <section className={homeStyles.section}>
        <SectionHead title="가까운 축제·행사" href={null} total={null} />
        <Blocked reason={first.state.reason} retry={first.retry} />
      </section>
    );
  }
  return (
    <>
      <NearSection
        title="가까운 축제·행사"
        shape="tiles"
        empty="내 위치 30km 안에 이 날짜에 열리는 축제·행사가 없어요."
        today={today}
        result={first}
        moreHref={`/search?${festivals}`}
      />
      <NearSection
        title="가까운 전시"
        shape="rows"
        empty="내 위치 30km 안에 이 날짜에 열리는 전시가 없어요."
        today={today}
        result={second}
        moreHref={`/search?${exhibitions}`}
      />
      <NearSection
        title="가까운 박물관·관광지"
        shape="cards"
        empty="내 위치 30km 안에는 박물관·문화관광지가 없어요."
        today={today}
        result={third}
        moreHref={`/search?${always}`}
      />
    </>
  );
}

type SectionProps = {
  title: string;
  shape: "tiles" | "rows" | "cards";
  empty: string;
  today: string;
  result: { state: NearPage; retry: () => void };
  moreHref: string;
};

function NearSection({ title, shape, empty, today, result, moreHref }: SectionProps) {
  const { state, retry } = result;
  const page = state.kind === "ok" ? state.page : null;
  return (
    <section className={homeStyles.section} aria-busy={page === null && state.kind !== "failed" ? "true" : undefined}>
      <SectionHead title={title} href={moreHref} total={page?.total ?? null} />
      {state.kind === "failed" ? (
        <LoadFailed onRetry={retry} />
      ) : state.kind === "blocked" ? (
        <Blocked reason={state.reason} retry={retry} />
      ) : page === null ? (
        shape === "tiles" ? (
          <TileRowSkeleton />
        ) : shape === "rows" ? (
          <RowsSkeleton />
        ) : (
          <>
            <PlaceCardSkeleton />
            <PlaceCardSkeleton />
          </>
        )
      ) : page.items.length === 0 ? (
        <p className={homeStyles.notice}>{empty}</p>
      ) : shape === "tiles" ? (
        <TileRow>
          {page.items.map((card) => (
            <PlaceTile key={card.id} card={card} today={today} />
          ))}
        </TileRow>
      ) : shape === "rows" ? (
        <PlaceRows cards={page.items} today={today} />
      ) : (
        page.items.map((card) => <PlaceCard key={card.id} card={card} today={today} />)
      )}
    </section>
  );
}
