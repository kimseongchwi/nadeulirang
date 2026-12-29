import type { Metadata } from "next";
import { io } from "next/cache";
import { headers } from "next/headers";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense, cache, type ReactNode } from "react";
import { BackButton } from "@/components/BackButton";
import { DistanceFromMe } from "@/components/DistanceFromMe";
import { DetailBarSpace } from "@/components/DetailBarSpace";
import { Directions, type Platform } from "@/components/Directions";
import { CopyAddress, ShareButton } from "@/components/PlaceActions";
import { SaveButton } from "@/components/SaveButton";
import { MoreText } from "@/components/MoreText";
import { PhotoStrip } from "@/components/PhotoStrip";
import { LoadFailed } from "@/components/Retry";
import { AdSlot } from "@/components/AdSlot";
import { ArtCard } from "@/components/ArtCard";
import { KIND_NAMES, closedByName, whereText } from "@/components/PlaceCard";
import { Scene, scenePicks } from "@/components/Scene";
import { DetailSkeleton } from "@/components/Skeleton";
import { CONTACT_EMAIL, mailto } from "@/lib/contact";
import { Contact } from "@/components/Contact";
import { fetchPlace, fetchPlaces, type Card, type SourceValue } from "@/lib/api";
import { checkedTime, daysBetween, fullDate, remainingBadge, seoulToday, shortDate } from "@/lib/dates";
import styles from "./page.module.css";

/*
 * 상세(기획서 3장, 목업 최종판 '상세 2종'): 가기 전에 일정·주소·요금을 확인한다.
 *
 * 모양(새 시안 '그림으로'): 맨 위는 사진(없으면 종류 그림)이고 그 위에 뒤로·공유·북마크 둥근 버튼을 올린다.
 *       → '종류 · 지역'과 상태 꼬리표(마감 임박·진행 중·상시 운영·종료), 이름 → 주의할 것이 있을 때만 주황 칸
 *       → 핵심 칸(언제·어디는 한 줄 전체, 요금·운영시간은 짧으면 반 칸씩) → 소개 → 이용 정보 카드(나머지)
 *       → ※를 단 작은 글과 출처 한 줄 → 근처에 가볼 곳(그림 카드 둘) → 아래에 붙는 주 버튼 하나(길찾기, 누르면 지도 고르기 창).
 *
 * 흐름: 주소의 번호 → Next.js 서버가 Spring 서버의 /api/places/{id}를 부른다 → 원천별 값(sources)을 줄마다 모아 보여 준다.
 * 선택: 같은 말을 두 번 하지 않는다. 날짜와 요금은 핵심 카드에만 두고 꼬리표로 되풀이하지 않는다.
 *       요금은 원문 그대로 보인다(무료(일부 프로그램 유료)처럼 규칙상 미확인인 문장도 감추지 않되, 무료라고 단정하는 표시는 달지 않는다).
 *       늘 여는 곳의 '언제'는 운영시간과 휴무다. 운영시간이 길거나 출처마다 다르면 핵심 카드 대신 이용 정보의 줄에 둔다.
 *       모르는 운영시간·휴무·요금은 따로 떼지 않고 값이 있을 때와 같은 자리에 '미확인'이라고 적는다. 그 뜻은 아래 ※ 한 줄이 알린다.
 *       원천끼리 다른 값은 하나를 고르지 않는다. 서버가 충돌이라고 알린 줄(주소·요금·일정)은 '출처마다 다름'을 달고 둘 다 보여 준다.
 *       운영시간·휴무처럼 문장으로 오는 값은 같은 뜻인지 기계로 알 수 없어, 문장이 다르면 출처 꼬리표만 달아 둘 다 보여 준다.
 *       아래 버튼은 지도 고르기 창을 연다(네이버 지도·카카오맵·구글 지도, Android는 다른 지도 앱도, components/Directions). 좌표가 없으면 길찾기 대신 주소로 지도에서 찾는다.
 *       기기는 요청의 User-Agent로 가른다(어느 쪽도 아니면 PC로 본다).
 *       주소 복사는 주소가 확인됐을 때(하나이고 출처끼리 같을 때)만 보인다(기획서 2장 '값이 없을 때'). 공유는 늘 보인다.
 *       아래 막대는 하단 탭 바로 위에 붙고, 보이는 동안 화면 아래를 그만큼 더 비운다(`DetailBarSpace`). 불러오지 못했거나 없는 곳이면 막대가 없어 하단 탭이 그대로 보인다.
 */

/** 원천 이름을 꼬리표에 쓸 만큼 줄인 것. */
const SHORT_NAMES: Record<string, string> = {
  TOURAPI: "TourAPI",
  MUSEUM_STD: "박물관 표준데이터",
  FESTIVAL_STD: "축제 표준데이터",
  KCISA_EXHIBITION: "전시정보(통합)",
  CULTURE_INFO: "문화정보",
};

/** 일정 아래의 한 줄. 남은 날은 옆의 노란 꼬리표가 알린다. 일정이 출처마다 다르면 지금 어떤지 말하지 않는다. */
function periodText(card: Card): string | null {
  if (card.scheduleConflict) return null;
  switch (card.period) {
    case "ONGOING":
      return "지금 진행 중이에요";
    case "UPCOMING":
      return "아직 시작 전이에요";
    case "ENDED":
      return "종료된 행사예요";
    case "CANCELLED":
      return "취소된 행사예요";
    default:
      return null;
  }
}

/** 핵심 카드에 둘 만큼 짧은 운영시간인가. 계절마다 나눠 적은 긴 문장은 이용 정보의 줄에 둔다. */
function isShort(text: string): boolean {
  return text.length <= 60 && text.split("\n").length <= 2;
}

/** 지도 앱을 열 수 있는 휴대폰인가, PC인가. 요청의 User-Agent로 가른다. */
async function readPlatform(): Promise<Platform> {
  const agent = (await headers()).get("user-agent") ?? "";
  if (/Android/i.test(agent)) return "android";
  if (/iPhone|iPad|iPod/i.test(agent)) return "ios";
  return "web";
}

/** 한 줄에 보여 줄 값 하나와 그 값을 준 원천들. */
type Value = { text: string; sources: string[] };

/** 값 옆에 다는 꼬리표: 데이터 이름 대신 그 값을 낸 곳의 이름(lib/sources.ts의 제공기관). 표준데이터 2종은 항목마다 낸 곳이 다르다. */
const TAG_NAMES: Record<string, string> = {
  TOURAPI: "한국관광공사",
  MUSEUM_STD: "지방자치단체 등",
  FESTIVAL_STD: "지방자치단체 등",
  KCISA_EXHIBITION: "전시 기관",
  CULTURE_INFO: "한국문화정보원",
};

/**
 * 전화 값에서 걸 번호 하나를 꺼낸다. 하나로 정해지지 않으면 null(전화 걸기 버튼을 두지 않는다).
 *
 * 문제: 값이 번호 하나가 아닐 때가 있다('청주갤러리원 043-221-5985', '1899-5566 ※ 단체문의 : 02-…', '갤러리 지하').
 *       숫자를 모두 이어 붙이면 없는 번호가 되고, 이름이 붙었다고 버튼을 빼면 번호가 있는데도 걸 수 없다.
 * 흐름: 전화번호 모양이 정확히 하나일 때만 그 번호를 쓴다. 국제 표기(+82 (0)70-…)의 (0)은 뺀다.
 *       번호만 있는 짧은 값('02-120')은 그대로 쓴다. '4301~2'처럼 번호가 이어지는 값은 하나로 정할 수 없어 쓰지 않는다.
 */
const PHONE = /\+82[\s\-‒–]*(?:\(0\))?[\s\-‒–]*\d{1,2}[\s\-‒–]\d{3,4}[\s\-‒–]\d{4}|0\d{1,2}[\s\-‒–.)]{1,2}\d{3,4}[\s\-‒–.]\d{4}|1\d{3}[\s\-‒–]\d{4}/g;

function dial(text: string): string | null {
  const found = text.match(PHONE) ?? [];
  if (found.length === 1 && !/\d\s*[~,]\s*\d/.test(text)) return found[0].replace(/\(0\)/, "").replace(/[^\d+]/g, "");
  return found.length === 0 && isPhone(text) ? text.replace(/[^\d+]/g, "") : null;
}

/** 견줄 때 보는 글자만 남긴다(띄어쓰기·괄호·쉼표·줄표 같은 기호는 뺀다). */
function bare(text: string): string {
  // 표준데이터의 운영시간은 '평일·공휴일 09:00~18:00'으로 적는다. 앞말을 빼야 '09:00~18:00 (매표 마감 17:30)'과 같은 값으로 본다.
  return text.replace(/^평일·공휴일\s*/, "").replace(/[\s\-.,()·:/~※[\]]/g, "");
}

/**
 * 원천마다의 값을 모은다(2026-12-23 결정).
 *
 * 문제: 같은 값이 원천마다 조금씩 다르게 적혀 두 번 나왔다('서빙고로 137 (용산동6가)'와 '서빙고로 137', '무료 ※ 단, …'과 '무료').
 * 흐름: 기호와 띄어쓰기를 빼고 견주어, 같거나 한쪽이 다른 쪽을 품으면 한 값으로 치고 더 자세한(긴) 글을 보인다.
 *       그래도 둘 이상 남으면 정말 다른 값이라 낸 곳의 꼬리표를 달아 모두 보여 준다(Values). 하나로 모이면 꼬리표가 없다.
 */
function collect(sources: SourceValue[], pick: (source: SourceValue) => string | null | undefined): Value[] {
  const values: Value[] = [];
  for (const source of sources) {
    const text = pick(source)?.trim();
    if (!text) continue;
    const tag = TAG_NAMES[source.source] ?? source.sourceName;
    const key = bare(text);
    const same = values.find((value) => bare(value.text).includes(key) || key.includes(bare(value.text)));
    if (!same) {
      values.push({ text, sources: [tag] });
      continue;
    }
    if (text.length > same.text.length) same.text = text;
    if (!same.sources.includes(tag)) same.sources.push(tag);
  }
  return values;
}

/**
 * 서버가 충돌이 아니라고 한 값(주소·요금·일정)은 표기가 달라도 같은 말이다. 가장 자세한 글 하나만 보인다.
 * 예: 표준데이터 '어른 3,000원'과 TourAPI '[개인] 일반 3,000원 / 청소년 2,000원 …'.
 */
function agreed(values: Value[], conflict: boolean): Value[] {
  if (conflict || values.length <= 1) return values;
  const longest = values.reduce((a, b) => (b.text.length > a.text.length ? b : a));
  return [{ text: longest.text, sources: [...new Set(values.flatMap((value) => value.sources))] }];
}

/**
 * 홈페이지 주소가 출처마다 http·https, www, 뒤쪽 경로만 다르면 같은 사이트다. 하나만 보인다(https를 먼저, 없으면 먼저 온 것).
 * 사이트가 다르면(구청 홈페이지와 축제 홈페이지 등) 지금처럼 모두 보인다.
 */
function sameSites(pages: Value[]): Value[] {
  const site = (url: string) => url.replace(/^https?:\/\//i, "").replace(/^www\./i, "").split(/[/?#]/)[0].toLowerCase();
  const kept: Value[] = [];
  for (const page of pages) {
    const index = kept.findIndex((other) => site(other.text) === site(page.text));
    if (index < 0) kept.push(page);
    else if (!/^https:/i.test(kept[index].text) && /^https:/i.test(page.text)) kept[index] = page;
  }
  return kept;
}

/** 요금을 금액으로 보지 않는 기준(서버 Fees.IMPLAUSIBLE과 같다, docs/data.md '요금 상태'). */
const IMPLAUSIBLE_FEE = 100_000;

/**
 * 요금 원문. 숫자만 온 값은 금액으로 적는다("1500" → "1,500원", "0" → "무료").
 * 박물관 표준데이터의 숫자는 어른 요금이라 '어른'을 붙인다(아래 줄의 청소년·어린이와 구별하려고).
 * 10만 이상인 숫자는 원천 오류로 보여 금액으로 적지 않고 원문 그대로 둔다.
 */
function feeLine(source: SourceValue): string | null {
  const text = source.feeText?.trim();
  if (!text) return null;
  if (!/^\d+$/.test(text)) return text;
  const label = source.source === "MUSEUM_STD" ? "어른 " : "";
  const amount = Number(text);
  if (amount >= IMPLAUSIBLE_FEE) return `${label}${text}(원천 값 그대로)`;
  if (amount === 0) return "무료";
  return `${label}${amount.toLocaleString("ko-KR")}원`;
}

/** 올해 안에서 끝나는 일정은 연도를 빼고 적는다. */
function scheduleLine(start: string | null, end: string | null, today: string): string | null {
  if (!start || !end) return null;
  const year = today.slice(0, 4);
  if (start.startsWith(year) && end.startsWith(year)) return start === end ? shortDate(start) : `${shortDate(start)} ~ ${shortDate(end)}`;
  return start === end ? fullDate(start) : `${fullDate(start)} ~ ${start.slice(0, 4) === end.slice(0, 4) ? shortDate(end) : fullDate(end)}`;
}

/** 한 요청 안에서 같은 곳을 두 번 받지 않도록 결과를 나눠 쓴다(React cache). */
const getPlace = cache(fetchPlace);

/**
 * 브라우저 탭·방문 기록·공유할 때의 제목을 곳 이름으로, 설명을 종류·지역·일정으로 한다. 전에는 모든 상세가 '나들이랑'이라 구별되지 않았다.
 * 값은 화면이 쓰는 것과 같은 요청(getPlace, React cache)을 함께 써서 서버에 한 번만 묻는다.
 */
export async function generateMetadata(props: PageProps<"/places/[id]">): Promise<Metadata> {
  const { id } = await props.params;
  if (!/^\d{1,12}$/.test(id)) return {};
  const detail = await getPlace(Number(id));
  if (!detail || detail === "missing" || !detail.card.title) return {};
  const { card } = detail;
  const title = `${card.title} · 나들이랑`;
  // 설명은 화면 제목 아래 줄과 같은 값이다: 종류 · 지역, 일정이 하나로 확인됐으면 일정까지.
  const schedule = card.scheduleConflict ? null : scheduleLine(card.startDate, card.endDate, seoulToday());
  const description = [KIND_NAMES[card.kind], whereText(card), schedule].filter(Boolean).join(" · ");
  // 메신저의 링크 미리 보기(Open Graph)에도 같은 제목과 설명을 준다.
  // 사진은 넣지 않는다. 미리 보기를 만드는 쪽이 사진 파일을 제 서버에 담아 두기 때문이다(사진은 저장하지 않는다는 규칙).
  return { title, description, openGraph: { title, description, siteName: "나들이랑", locale: "ko_KR", type: "website" } };
}

export default function PlacePage(props: PageProps<"/places/[id]">) {
  return (
    <Suspense fallback={<DetailSkeleton />}>
      <PlaceDetail params={props.params} />
    </Suspense>
  );
}

async function PlaceDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  // 번호가 아닌 주소(/places/abc)는 없는 곳이다. 서버에 묻지 않는다.
  if (!/^\d{1,12}$/.test(id)) notFound();
  const detail = await getPlace(Number(id));
  if (detail === "missing") notFound();
  if (detail === null) {
    return (
      <main className={styles.main}>
        <LoadFailed />
      </main>
    );
  }
  await io();
  const today = seoulToday();
  const { card, sources } = detail;
  const dated = card.period !== "PERMANENT";
  const badge = remainingBadge(card.startDate, card.endDate, today);

  const images = [...new Set([card.imageUrl, ...sources.flatMap((s) => s.extras.images)].filter((url) => url !== null))];

  const addresses = collect(sources, (s) => [s.addr1, s.addr2].filter(Boolean).join(" "));
  // 카드 값(card)은 수집이 끝날 때 다시 만들어져, 주소를 하나로 정한 뒤에도 그때까지는 충돌로 남아 있다. 실제로 둘 이상일 때만 충돌이다.
  const addressConflict = card.addressConflict && addresses.length > 1;
  // 충돌이 아니면 맨 앞(한국관광공사 먼저) 주소 하나만 보인다. 길찾기 좌표도 같은 원천의 것이라 서로 맞는다.
  const address = addressConflict ? addresses : addresses.slice(0, 1);
  const fees = agreed(collect(sources, feeLine), card.feeConflict);
  const feeNotes = collect(sources, (s) => s.extras.feeNote);
  const schedules = agreed(collect(sources, (s) => scheduleLine(s.startDate, s.endDate, today)), card.scheduleConflict);
  const tels = collect(sources, (s) => s.tel);
  const homepages = sameSites(collect(sources, (s) => s.extras.homepage));
  // 소개는 사실 값이 아니라 설명 글이라, 원천마다 있어도 가장 자세한 글 하나만 보인다.
  const overviews = agreed(collect(sources, (s) => s.extras.overview), false);
  const fetched = detail.lastFetchedAt ? seoulToday(new Date(detail.lastFetchedAt)) : null;
  const platform = await readPlatform();
  // 값마다 걸 번호가 하나로 정해질 때만 전화 걸기 버튼을 둔다. 값은 원문 그대로 보인다.
  // 번호가 출처마다 달라도(행사장과 구청 등) 둘 다 걸 수 있는 번호라 꼬리표 없이 나란히 둔다(2026-12-29 결정).
  const phones = tels.map((tel) => ({ text: tel.text, call: dial(tel.text) }));
  const phone = phones.some((item) => item.call);
  const homepage = homepages.length === 1 ? homepages[0].text : null;
  const name = card.title ?? "이름 미확인";
  // 길찾기 목적지. 주소가 출처마다 달라도 화면의 '어디'에 크게 적은 주소(대표)로 연다(2026-12-29 결정: 이름으로 찾으면 엉뚱한 곳이 나왔다).
  const destination =
    detail.latitude !== null && detail.longitude !== null
      ? { latitude: detail.latitude, longitude: detail.longitude }
      : null;
  const report = mailto(
    `[나들이랑] 정보가 달라요: ${name}`,
    `곳: ${name}\n번호: ${card.id}\n\n어떤 정보가 어떻게 다른지 적어 주세요(예: 요금, 운영시간, 일정).\n\n`,
  );
  // 운영시간·휴무는 문장이라 출처마다 표기가 달라, 둘 다 보이면 길고 헷갈린다. 가장 자세한 글 하나만 보인다(2026-12-24 결정).
  //   주소·요금·일정은 지금처럼 다르면 둘 다 보인다.
  const hours = agreed(collect(sources, (s) => s.extras.hours), false);
  const closed = agreed(collect(sources, (s) => s.extras.closed), false);
  // 같은 전시를 여는 기관이 직접 알린 장소가 있으면, 더 받지 않는 문화정보의 장소는 되풀이하지 않는다(서버의 ValueReview와 같은 규칙).
  const direct = sources.some((s) => s.source === "KCISA_EXHIBITION" && s.extras.venue);
  const venues = collect(sources, (s) => (direct && s.source === "CULTURE_INFO" ? null : s.extras.venue));
  // 지도에서 찾을 말. 이름은 지도에 없는 것이 많아(축제·전시) 주소를 먼저 쓰고, 주소를 모르면 장소 이름을 쓴다.
  // 뒤에 붙은 괄호와 장소 설명은 뺀다. 붙이면 지도가 찾지 못한다.
  const mapQuery = sources.find((s) => s.addr1?.trim())?.addr1?.replace(/\([^)]*\)/g, " ").replace(/\s+/g, " ").trim() || venues[0]?.text || name;
  const parking = collect(sources, (s) => s.extras.parking);
  // 교통 안내도 운영시간처럼 문장이라 가장 자세한 글 하나만 보인다.
  const transit = agreed(collect(sources, (s) => s.extras.transit), false);
  const period = periodText(card);
  // 늘 여는 곳의 짧은 운영시간 하나는 핵심 카드의 '언제'에 둔다. 휴무도 하나면 그 아래에 붙인다.
  // 운영시간은 모르거나 짧은 값 하나일 때 핵심 칸에 둔다. 길거나 출처마다 다르면 이용 정보의 줄에 둔다.
  const keyHours = hours.length === 0 ? "" : hours.length === 1 && isShort(hours[0].text) ? hours[0].text : null;
  const keyClosed = keyHours && closed.length === 1 ? closed[0].text : null;
  // 요금과 운영시간이 둘 다 짧으면 반 칸씩 나란히 둔다.
  const half =
    keyHours !== null &&
    keyHours.length <= 14 &&
    keyClosed === null &&
    !card.feeConflict &&
    fees.length <= 1 &&
    feeNotes.length === 0 &&
    (fees[0]?.text.length ?? 0) <= 10;
  // 상태 꼬리표: 일주일 안에 끝나면 마감 임박이다.
  const left = dated && card.endDate && !card.scheduleConflict ? daysBetween(today, card.endDate) : null;
  const status = !dated
    ? closedByName(card.title)
      ? { text: "휴관", tone: styles.chipEnded }
      : { text: "상시 운영", tone: styles.chipAlways }
    : card.period === "ENDED"
      ? { text: "종료", tone: styles.chipEnded }
      : badge
        ? { text: left !== null && left >= 0 && left <= 7 && card.period === "ONGOING" ? `마감 임박 · ${badge}` : badge, tone: styles.chipSoon }
        : card.period === "ONGOING"
          ? { text: "진행 중", tone: styles.chipOn }
          : null;

  // 주의할 것(목업 최종판: 한 칸 '가기 전에 꼭 확인해 주세요'에 해당하는 줄만 모은다).
  const conflictNames = [
    addressConflict && "주소",
    card.feeConflict && "요금",
    card.scheduleConflict && "일정",
  ].filter((item): item is string => typeof item === "string");
  const warnings = [
    detail.hidden && "원천에서 지금은 보여 주지 않는 정보예요. 취소되었다는 뜻은 아니에요.",
    card.stale &&
      (dated
        ? `정보 업데이트가 늦어지고 있어요 · 마지막 확인 ${detail.lastFetchedAt ? checkedTime(detail.lastFetchedAt) : "미확인"}`
        : "확인한 지 30일이 넘은 정보예요."),
    conflictNames.length > 0 &&
      `${conflictNames.join("·")}${conflictNames[conflictNames.length - 1] === "주소" ? "가" : "이"} 출처마다 달라요. ${conflictNames.length === 1 && addressConflict ? "길찾기는 ‘어디’의 맨 위 주소로 열려요." : "모두 아래에 보여 드려요."}`,
  ].filter((item): item is string => typeof item === "string");

  // 모르는 것이 있으면 아래 ※에서 '미확인'이 무슨 뜻인지 알린다. 행사의 휴무는 묻지 않는다.
  const feeMissing = fees.length === 0 && feeNotes.length === 0;
  const unknown = hours.length === 0 || (!dated && closed.length === 0) || feeMissing;
  // 홈페이지도 전화도 모르는 곳은 확인할 길을 알려 준다: 아래 버튼으로 지도를 열면 그 지도가 아는 연락처·운영 정보를 볼 수 있다.
  const checkWith = homepage ? "공식 홈페이지에서 " : phone ? "전화로 " : "아래 버튼으로 지도를 열어 ";
  const hasInfo =
    keyHours === null || (!dated && keyClosed === null) || closed.length > 0 && keyClosed === null || parking.length + transit.length + tels.length + homepages.length > 0;

  return (
    <main>
      <div className={styles.hero}>
        {images.length > 0 ? <PhotoStrip images={images} title={card.title ?? "이름 미확인"} /> : <Scene kind={card.kind} id={card.id} className={styles.heroArt} />}
        <div className={styles.heroLeft}>
          <BackButton round />
        </div>
        <div className={styles.heroRight}>
          <ShareButton title={name} round />
          <SaveButton card={card} refresh floating="hero" />
        </div>
      </div>

      <div className={styles.main}>
        <div className={styles.head}>
          <p className={styles.kind}>
            <span>
              {KIND_NAMES[card.kind]} · {whereText(card)}
              {detail.latitude !== null && detail.longitude !== null && (
                <DistanceFromMe latitude={detail.latitude} longitude={detail.longitude} />
              )}
            </span>
            {status && <span className={`${styles.chip} ${status.tone}`}>{status.text}</span>}
          </p>
          <h1 className={`${styles.title} title-font`}>{name}</h1>
        </div>

        {warnings.length > 0 && (
          <div className={styles.warnBox} role="note">
            <p className={styles.warnTitle}>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M12 4l9 16H3zM12 10v4M12 17h.01" />
              </svg>
              가기 전에 꼭 확인해 주세요
            </p>
            <ul className={styles.warnList}>
              {warnings.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          </div>
        )}

        <dl className={styles.facts}>
          {dated && (
            <KeyRow label="언제" icon="M6 5h12a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2zM4 10h16M8 3v4M16 3v4" values={schedules} conflict={card.scheduleConflict} tone="when" empty="일정 미확인">
              {period && <p className={card.period === "ENDED" || card.period === "CANCELLED" ? styles.over : styles.small}>{period}</p>}
            </KeyRow>
          )}
          <KeyRow label="어디" icon="M12 21s7-6.2 7-11a7 7 0 1 0-14 0c0 4.8 7 11 7 11zM12 12.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z" values={venues.length > 0 ? venues : address.slice(0, 1)} tone="where" empty="주소 미확인">
            {venues.length > 0 && address.length > 0 && <p className={styles.small}>{address[0].text}</p>}
            {address.length > 1 && <OtherAddresses values={address.slice(1)} />}
            {address.length > 0 && <CopyAddress address={address[0].text} />}
          </KeyRow>
          <KeyRow label="요금" icon="M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM7 9l2.5 7L12 9l2.5 7L17 9M6.5 12h11" values={fees} conflict={card.feeConflict} tone="fee" half={half} empty={feeMissing ? "미확인" : "입장료 미확인"}>
            {feeNotes.map((note) => (
              <p key={note.text} className={styles.small}>
                {note.text}
              </p>
            ))}
          </KeyRow>
          {keyHours !== null && (
            <KeyRow label="운영시간" icon="M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3 2" values={hours} tone="hours" half={half} empty="미확인">
              {keyClosed !== null && <p className={styles.small}>휴무 {keyClosed}</p>}
            </KeyRow>
          )}
        </dl>

        {overviews.length > 0 && (
          <section className={styles.section}>
            <h2 className={styles.h2}>소개</h2>
            {overviews.map((overview) => (
              <div key={overview.text} className={styles.overview}>
                <MoreText text={overview.text} />
                {tagged(overviews) && <Tags sources={overview.sources} />}
              </div>
            ))}
          </section>
        )}

        {hasInfo && (
          <section className={styles.section}>
            <h2 className={styles.h2}>이용 정보</h2>
            <dl className={styles.card}>
              {keyHours === null && <Row label="운영시간" values={hours} />}
              {keyClosed === null && <Row label="휴무" values={closed} empty={dated ? undefined : "미확인"} />}
              <Row label="주차" values={parking} />
              <Row label="교통" values={transit} />
              {phone ? (
                <div className={styles.rowAction}>
                  <dt>연락처</dt>
                  <dd>
                    {phones.map(({ text, call }) => (
                      <div key={text} className={styles.phone}>
                        <span>{text}</span>
                        {call && (
                          <a className={styles.call} href={`tel:${call}`} aria-label={`${text} 전화 걸기`}>
                            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                              <path d="M6 3h4l1.5 5-2.5 1.5a11 11 0 0 0 5.5 5.5L16 12.5l5 1.5v4a2 2 0 0 1-2 2C10.7 20 4 13.3 4 5a2 2 0 0 1 2-2z" />
                            </svg>
                          </a>
                        )}
                      </div>
                    ))}
                  </dd>
                </div>
              ) : (
                <Row label="연락처" values={tels.map((tel) => ({ ...tel, sources: [] }))} />
              )}
              {homepages.length > 0 && (
                <div className={styles.rowAction}>
                  <dt>홈페이지</dt>
                  <dd>
                    {homepages.map((page) => (
                      <a key={page.text} className={styles.link} href={page.text} target="_blank" rel="noopener noreferrer">
                        {homepages.length > 1 ? `${page.text.replace(/^https?:\/\//, "")} ↗` : "공식 홈페이지 열기 ↗"}
                      </a>
                    ))}
                  </dd>
                </div>
              )}
            </dl>
          </section>
        )}

        <div className={styles.sourceBlock}>
          <ul className={styles.notes}>
            <li>
              {dated ? "일정과 요금" : "운영시간과 요금"}은 바뀔 수 있어요. 가기 전에 {checkWith}확인해 주세요.
            </li>
            {dated && <li>진행 기간에도 쉬는 날이 있을 수 있어요.</li>}
            {unknown && <li>‘미확인’은 공공데이터에 없거나 아직 받지 못한 정보예요.</li>}
          </ul>
          <Link href="/more/sources" className={styles.source}>
            출처 · {[...new Set(sources.map((s) => SHORT_NAMES[s.source] ?? s.sourceName))].join(", ")} · 마지막 확인{" "}
            {fetched ? fetched.replaceAll("-", ".") : "미확인"} ›
          </Link>
          {/* 정보가 달라요: 문의 창을 연다. 메일 앱을 열면 이 곳의 이름과 번호가 채워진다(components/Contact.tsx). 문의 주소가 없으면 숨긴다. */}
          {report && CONTACT_EMAIL && (
            <Contact
              email={CONTACT_EMAIL}
              href={report}
              title="정보가 달라요"
              hint="어떤 정보가 어떻게 다른지 메일로 알려 주세요. 확인한 뒤 고칠게요."
              className={styles.report}
            >
              정보가 달라요
            </Contact>
          )}
        </div>

        {detail.latitude !== null && detail.longitude !== null && (
          <Suspense fallback={null}>
            <Nearby id={card.id} latitude={detail.latitude} longitude={detail.longitude} today={today} />
          </Suspense>
        )}
        <AdSlot />
      </div>

      <div className={styles.bottomBar}>
        <DetailBarSpace />
        <Directions platform={platform} name={name} place={destination} query={mapQuery} />
      </div>
    </main>
  );
}

/** 이용 정보의 한 줄. 값이 없으면 empty를 적고, empty도 없으면 줄을 두지 않는다. */
function Row({ label, values, empty }: { label: string; values: Value[]; empty?: string }) {
  if (values.length === 0 && !empty) return null;
  return (
    <div className={styles.row}>
      <dt>{label}</dt>
      <dd>
        {values.length === 0 ? <p className={styles.unknown}>{empty}</p> : <Values values={values} />}
      </dd>
    </div>
  );
}

type KeyRowProps = {
  /** 아이콘 대신 화면 읽기 프로그램이 읽는 이름. */
  label: string;
  icon: string;
  values: Value[];
  /** 서버가 충돌이라고 알린 줄. '출처마다 다름'을 단다. */
  conflict?: boolean;
  /** 값이 없을 때 적을 말. */
  empty?: string;
  /** 아이콘 동그라미의 색. */
  tone: "when" | "where" | "fee" | "hours";
  /** 반 칸(요금·운영시간이 둘 다 짧을 때). */
  half?: boolean;
  children?: ReactNode;
};

/** 핵심 카드(언제·어디·얼마)의 한 줄. */
function KeyRow({ label, icon, values, conflict = false, empty, tone, half = false, children }: KeyRowProps) {
  return (
    <div className={half ? styles.factHalf : styles.fact}>
      <dt>
        <span className={`${styles.factIcon} ${styles[tone]}`}>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d={icon} />
          </svg>
        </span>
        {label}
      </dt>
      <dd>
        {conflict && values.length > 1 && <p className={styles.conflict}>출처마다 다름</p>}
        {values.length === 0 ? <p className={styles.unknown}>{empty}</p> : <Values values={values} />}
        {children}
      </dd>
    </div>
  );
}

/**
 * 대표 주소와 다른 주소들. 접어 두고, 누르면 낸 곳과 함께 보인다(2026-12-29 결정).
 *
 * 문제: 주소가 셋이면 꼬리표까지 여섯 줄이 되어 어디로 가야 할지 알기 어려웠다. 축제는 행사장 대신 주관한 구청 주소가 온 것도 섞여 있다.
 * 선택: 먼저 보이는 것은 한국관광공사의 주소다(이름·좌표의 대표와 같은 원천, 없으면 다른 원천). 맞는 주소라고 정한 것은 아니라서
 *       다른 주소가 있다고 알리고, 길찾기도 지금처럼 좌표 대신 이름으로 찾는다.
 */
function OtherAddresses({ values }: { values: Value[] }) {
  return (
    <details className={styles.others}>
      <summary>다르게 적힌 주소 {values.length}개</summary>
      <ul>
        {values.map((value) => (
          <li key={value.text}>
            {value.text}
            <span> · {value.sources.join(", ")}</span>
          </li>
        ))}
      </ul>
    </details>
  );
}

/** 값들. 둘 이상이면(정말 다른 값) 낸 곳의 꼬리표를 단다. */
function Values({ values }: { values: Value[] }) {
  return values.map((value) => (
    <p key={value.text} className={styles.value}>
      {value.text}
      {tagged(values) && <Tags sources={value.sources} />}
    </p>
  ));
}

/** 꼬리표를 달 것인가. 값이 둘 이상이고 낸 곳도 서로 달라야 한다(같은 원천의 두 행이 묶인 곳은 꼬리표가 모두 같아 구별이 안 된다). */
function tagged(values: Value[]): boolean {
  return values.length > 1 && new Set(values.flatMap((value) => value.sources)).size > 1;
}

function Tags({ sources }: { sources: string[] }) {
  return (
    <>
      {sources.map((source) => (
        <span key={source} className={styles.tag}>
          {source}
        </span>
      ))}
    </>
  );
}

/** 전화번호 하나만 있는 값인가("02-120"처럼 짧은 안내 번호 포함). 설명이 섞인 값("간성향교 033-…")은 링크로 만들지 않는다. */
function isPhone(text: string): boolean {
  return /^[\d\-+() ]{3,20}$/.test(text) && text.replace(/\D/g, "").length >= 3;
}

/** 근처에 가볼 곳: 이곳의 좌표에서 가까운 순으로 두 곳(그림 카드). 방문자의 위치는 쓰지 않는다. */
async function Nearby({ id, latitude, longitude, today }: { id: number; latitude: number; longitude: number; today: string }) {
  const page = await fetchPlaces({ near: `${latitude},${longitude}`, sort: "near", limit: 3 });
  const items = (page?.items ?? []).filter((card) => card.id !== id).slice(0, 2);
  if (items.length === 0) return null;
  return (
    <section className={styles.section}>
      <h2 className={styles.h2}>근처에 가볼 곳</h2>
      <div className={styles.nearby}>
        {items.map((card, i) => (
          <ArtCard key={card.id} card={card} today={today} pick={scenePicks(items).picks[i]} />
        ))}
      </div>
    </section>
  );
}

