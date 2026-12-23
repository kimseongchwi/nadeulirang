/*
 * Spring 서버의 조회 API를 부른다. 서버 컴포넌트에서만 쓴다(브라우저는 Spring 서버를 직접 부르지 않는다).
 *
 * 흐름: Next.js 서버 → GET {API_BASE_URL}/api/places → 저장해 둔 값(JSON). 원천 API는 어디서도 부르지 않는다.
 * 선택: 목록은 날짜가 바뀌면 달라지므로 캐시하지 않고 요청할 때마다 읽는다.
 *       실패하면 예외를 던지지 않고 null을 돌려주어, 화면이 '불러오지 못함'을 보여 주게 한다.
 */

import { cache } from "react";

const API_BASE_URL = process.env.API_BASE_URL ?? "http://localhost:8080";

export type Kind = "FESTIVAL" | "EVENT" | "EXHIBITION" | "MUSEUM" | "CULTURAL_SITE";
export type Period = "ONGOING" | "UPCOMING" | "PERMANENT" | "ENDED" | "CANCELLED" | "UNKNOWN";
export type FeeStatus = "FREE" | "PAID" | "UNKNOWN";

/** 목록 카드 한 장. 서버의 PlaceQueries.Card와 같은 모양이다. */
export type Card = {
  id: number;
  kind: Kind;
  title: string | null;
  region: string | null;
  regionName: string | null;
  addr1: string | null;
  addressConflict: boolean;
  imageUrl: string | null;
  startDate: string | null;
  endDate: string | null;
  scheduleConflict: boolean;
  period: Period;
  feeStatus: FeeStatus;
  feeAmount: number | null;
  feeConflict: boolean;
  /** 금액·무료를 확정하지 못했어도 읽을 요금 안내 글은 있는가. 예전에 저장한 북마크에는 없을 수 있다. */
  feeNoted?: boolean;
  distanceMeters: number | null;
  stale: boolean;
};

export type Page = { total: number; items: Card[]; nextOffset: number | null };

export type Region = { code: string; name: string };

export type PlaceQuery = {
  from?: string;
  to?: string;
  soon?: boolean;
  region?: string;
  kinds?: Kind[];
  free?: boolean;
  q?: string;
  /** latest(축제 먼저, 최근에 시작한 순)와 daily(사진 있는 곳 먼저, 날마다 다른 순서)는 홈만 쓴다. */
  sort?: "ending" | "starting" | "name" | "near" | "latest" | "daily";
  /** "위도,경도". 서버가 약 100m로 뭉개 거리 계산에만 쓴다. */
  near?: string;
  /** 이 거리(m) 안만. near와 함께 쓴다('내 주변'). */
  within?: number;
  offset?: number;
  limit?: number;
};


async function read<T>(path: string): Promise<T | null> {
  try {
    const res = await fetch(`${API_BASE_URL}${path}`, { signal: AbortSignal.timeout(5000) });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    // 서버가 꺼져 있거나 늦다. 이유는 화면에 싣지 않는다.
    return null;
  }
}

export function fetchPlaces(query: PlaceQuery): Promise<Page | null> {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value === undefined || value === false) continue;
    params.set(key, Array.isArray(value) ? value.join(",") : String(value));
  }
  return read<Page>(`/api/places?${params}`);
}

/** 상세에만 쓰는 값. 서버가 원문에서 꺼내 글자로 다듬어 준다(Extras). 없으면 null이다. */
export type Extras = {
  venue: string | null;
  hours: string | null;
  closed: string | null;
  feeNote: string | null;
  parking: string | null;
  transit: string | null;
  homepage: string | null;
  overview: string | null;
  images: string[];
};

/** 한 원천이 준 값. 원천끼리 달라도 하나로 합치지 않고 따로 온다. */
export type SourceValue = {
  source: string;
  sourceName: string;
  title: string | null;
  addr1: string | null;
  addr2: string | null;
  tel: string | null;
  startDate: string | null;
  endDate: string | null;
  scheduleConflict: boolean;
  feeText: string | null;
  feeStatus: FeeStatus;
  feeAmount: number | null;
  feeConflict: boolean;
  sourceModified: string | null;
  fetchedAt: string | null;
  stale: boolean;
  extras: Extras;
};

export type Detail = {
  card: Card;
  longitude: number | null;
  latitude: number | null;
  tel: string | null;
  hidden: boolean;
  lastFetchedAt: string | null;
  sources: SourceValue[];
};

/** 상세 한 곳. 없는 번호면 "missing", 서버가 답하지 못하면 null이다(둘은 화면이 다르다). */
export async function fetchPlace(id: number): Promise<Detail | "missing" | null> {
  try {
    const res = await fetch(`${API_BASE_URL}/api/places/${id}`, { signal: AbortSignal.timeout(5000) });
    if (res.status === 404) return "missing";
    if (!res.ok) return null;
    return (await res.json()) as Detail;
  } catch {
    return null;
  }
}

export function fetchRegions(): Promise<Region[] | null> {
  return read<Region[]>("/api/regions");
}

/** 수집 상태. 가장 최근에 받은 행사도 48시간을 넘었으면 eventsStale이다(서버의 PlaceQueries.Status). */
export type Status = {
  eventsCheckedAt: string | null;
  eventsStale: boolean;
  /** 원천마다 마지막으로 받은 시각. */
  sources: { source: string; checkedAt: string }[];
};

/** 한 화면을 그리는 동안에는 여러 번 불러도 한 번만 묻는다(데이터 출처의 줄마다 쓴다). */
export const fetchStatus = cache((): Promise<Status | null> => read<Status>("/api/status"));
