import { io } from "next/cache";
import { headers } from "next/headers";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense, cache, type ReactNode } from "react";
import { BackButton } from "@/components/BackButton";
import { DistanceFromMe } from "@/components/DistanceFromMe";
import { HideTabBar } from "@/components/HideTabBar";
import { NaverDirections } from "@/components/NaverDirections";
import { CopyAddress, ShareButton } from "@/components/PlaceActions";
import { SaveButton } from "@/components/SaveButton";
import { MoreText } from "@/components/MoreText";
import { PhotoStrip } from "@/components/PhotoStrip";
import { LoadFailed } from "@/components/Retry";
import { Toaster } from "@/components/Toast";
import { KIND_ICONS, KIND_NAMES, PlaceCard, kindStyle, whereText } from "@/components/PlaceCard";
import { DetailSkeleton } from "@/components/Skeleton";
import { mailto } from "@/lib/contact";
import { fetchPlace, fetchPlaces, type Card, type SourceValue } from "@/lib/api";
import { checkedTime, fullDate, remainingBadge, seoulToday, shortDate } from "@/lib/dates";
import styles from "./page.module.css";

/*
 * 상세(기획서 3장, 목업 최종판 '상세 2종'): 가기 전에 일정·주소·요금을 확인한다.
 *
 * 모양(2026-12-22 시안): 맨 위만 사진에 따라 다르다. 사진이 있으면 사진 위에 뒤로·공유·북마크 둥근 버튼을 올리고 그 아래에 이름을 둔다.
 *       없으면 버튼 한 줄 아래에 목록 카드와 같은 종류 색 아이콘 칸을 이름 위에 둔다(색을 넓게 깔면 위쪽만 떠 보였다).
 *       → 주의할 것이 있을 때만 주황 테두리 칸 → 핵심 카드(언제·어디·얼마) → 소개 → 이용 정보 카드(나머지)
 *       → ※를 단 작은 글(바뀔 수 있다는 것)과 출처 한 줄 → 근처에 가볼 곳 → 아래에 붙는 주 버튼 하나(네이버 지도로 길찾기).
 *
 * 흐름: 주소의 번호 → Next.js 서버가 Spring 서버의 /api/places/{id}를 부른다 → 원천별 값(sources)을 줄마다 모아 보여 준다.
 * 선택: 같은 말을 두 번 하지 않는다. 날짜와 요금은 핵심 카드에만 두고 꼬리표로 되풀이하지 않는다.
 *       요금은 원문 그대로 보인다(무료(일부 프로그램 유료)처럼 규칙상 미확인인 문장도 감추지 않되, 무료라고 단정하는 표시는 달지 않는다).
 *       늘 여는 곳의 '언제'는 운영시간과 휴무다. 운영시간이 길거나 출처마다 다르면 핵심 카드 대신 이용 정보의 줄에 둔다.
 *       모르는 운영시간·휴무·요금은 이용 정보 카드 끝의 한 칸에 모으고, 무엇을 모르는지 제목에 적는다('운영시간·요금을 아직 확인하지 못했어요').
 *       원천끼리 다른 값은 하나를 고르지 않는다. 서버가 충돌이라고 알린 줄(주소·요금·일정)은 '출처마다 다름'을 달고 둘 다 보여 준다.
 *       운영시간·휴무처럼 문장으로 오는 값은 같은 뜻인지 기계로 알 수 없어, 문장이 다르면 출처 꼬리표만 달아 둘 다 보여 준다.
 *       아래 버튼은 네이버 지도 앱을 열 수 있는 휴대폰(Android·iOS)에서 늘 보인다. 좌표가 없거나 주소가 출처마다 다르면 길찾기 대신 네이버 지도에서 찾는다.
 *       기기는 요청의 User-Agent로 가른다(앱을 열 수 없는 PC에서는 주소 복사만 둔다, 2026-12-21 결정).
 *       주소 복사는 주소가 확인됐을 때(하나이고 출처끼리 같을 때)만 보인다(기획서 2장 '값이 없을 때'). 공유는 늘 보인다.
 *       아래 막대가 보이는 동안 하단 탭은 숨긴다(`HideTabBar`). 막대가 없으면 하단 탭이 그대로 보인다.
 */

/** 원천 이름을 꼬리표에 쓸 만큼 줄인 것. */
const SHORT_NAMES: Record<string, string> = {
  TOURAPI: "TourAPI",
  MUSEUM_STD: "박물관 표준데이터",
  FESTIVAL_STD: "축제 표준데이터",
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

/** 네이버 지도 앱을 열 수 있는 휴대폰인가. 요청의 User-Agent로 가른다. */
async function mobilePlatform(): Promise<"android" | "ios" | null> {
  const agent = (await headers()).get("user-agent") ?? "";
  if (/Android/i.test(agent)) return "android";
  if (/iPhone|iPad|iPod/i.test(agent)) return "ios";
  return null;
}

/** 한 줄에 보여 줄 값 하나와 그 값을 준 원천들. */
type Value = { text: string; sources: string[] };

/**
 * 원천마다의 값을 모은다. 띄어쓰기와 끝의 '/'만 다른 값은 같은 값으로 친다.
 * 값이 하나로 모이면 꼬리표 없이, 둘 이상이면 원천 꼬리표를 달아 보여 준다.
 */
function collect(sources: SourceValue[], pick: (source: SourceValue) => string | null | undefined): Value[] {
  const values = new Map<string, Value>();
  for (const source of sources) {
    const text = pick(source)?.trim();
    if (!text) continue;
    const key = text.replace(/\s+/g, "").replace(/\/$/, "");
    const value = values.get(key) ?? { text, sources: [] };
    value.sources.push(SHORT_NAMES[source.source] ?? source.sourceName);
    values.set(key, value);
  }
  return [...values.values()];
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

export default function PlacePage(props: PageProps<"/places/[id]">) {
  return (
    <>
      <Suspense fallback={<DetailSkeleton />}>
        <PlaceDetail params={props.params} />
      </Suspense>
      <Toaster />
    </>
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

  const address = collect(sources, (s) => [s.addr1, s.addr2].filter(Boolean).join(" "));
  const fees = collect(sources, feeLine);
  const feeNotes = collect(sources, (s) => s.extras.feeNote);
  const schedules = collect(sources, (s) => scheduleLine(s.startDate, s.endDate, today));
  const tels = collect(sources, (s) => s.tel);
  const homepages = collect(sources, (s) => s.extras.homepage);
  const overviews = collect(sources, (s) => s.extras.overview);
  const fetched = detail.lastFetchedAt ? seoulToday(new Date(detail.lastFetchedAt)) : null;
  const platform = await mobilePlatform();
  const phone = tels.length === 1 && isPhone(tels[0].text) ? tels[0].text : null;
  const knownAddress = address.length === 1 && !card.addressConflict ? address[0].text : null;
  const homepage = homepages.length === 1 ? homepages[0].text : null;
  const name = card.title ?? "이름 미확인";
  // 길찾기 목적지. 주소가 출처마다 다르거나 좌표가 없으면 고르지 않고 네이버 지도에서 찾는다.
  const target =
    detail.latitude !== null && detail.longitude !== null && !card.addressConflict
      ? { latitude: detail.latitude, longitude: detail.longitude }
      : { query: knownAddress ?? name };
  const report = mailto(
    `[나들이랑] 정보가 달라요: ${name}`,
    `곳: ${name}\n번호: ${card.id}\n\n어떤 정보가 어떻게 다른지 적어 주세요(예: 요금, 운영시간, 일정).\n\n`,
  );
  const hours = collect(sources, (s) => s.extras.hours);
  const closed = collect(sources, (s) => s.extras.closed);
  const venues = collect(sources, (s) => s.extras.venue);
  const parking = collect(sources, (s) => s.extras.parking);
  const transit = collect(sources, (s) => s.extras.transit);
  const period = periodText(card);
  // 늘 여는 곳의 짧은 운영시간 하나는 핵심 카드의 '언제'에 둔다. 휴무도 하나면 그 아래에 붙인다.
  const keyHours = !dated && hours.length === 1 && isShort(hours[0].text) ? hours[0].text : null;
  const keyClosed = keyHours !== null && closed.length === 1 ? closed[0].text : null;

  // 주의할 것(목업 최종판: 한 칸 '가기 전에 꼭 확인해 주세요'에 해당하는 줄만 모은다).
  const conflictNames = [
    card.addressConflict && "주소",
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
      `${conflictNames.join("·")}${conflictNames[conflictNames.length - 1] === "주소" ? "가" : "이"} 출처마다 달라요. 둘 다 아래에 보여 드려요.`,
  ].filter((item): item is string => typeof item === "string");

  // 이용 정보 카드 끝의 한 칸: 값이 없는 운영시간·휴무·요금(행사는 휴무를 묻지 않는다).
  // 입장료는 없고 셔틀버스 같은 기타 요금만 있으면 요금 줄을 그대로 두어 기타 요금을 보인다.
  const feeMissing = fees.length === 0 && feeNotes.length === 0;
  const missing = [hours.length === 0 && "운영시간", !dated && closed.length === 0 && "휴무", feeMissing && "요금"].filter(
    (item): item is string => typeof item === "string",
  );
  const checkWith = homepage ? "공식 홈페이지에서" : phone ? "전화로" : "가기 전에";
  const missingTitle =
    missing.length === 0 ? null : `${missing.join("·")}${missing[missing.length - 1] === "휴무" ? "를" : "을"} 아직 확인하지 못했어요`;
  const hasInfo =
    (hours.length > 0 && keyHours === null) || (closed.length > 0 && keyClosed === null) || parking.length + transit.length + tels.length + homepages.length > 0 || missingTitle !== null;

  const heading = (
    <div className={styles.head}>
      <p className={styles.kind}>
        {images.length === 0 && (
          <span className={styles.kindIcon}>
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d={KIND_ICONS[card.kind]} />
            </svg>
          </span>
        )}
        {KIND_NAMES[card.kind]}
        {!dated && " · 상시 운영"}
      </p>
      <h1 className={styles.title}>{name}</h1>
      <p className={styles.sub}>
        {whereText(card)}
        {detail.latitude !== null && detail.longitude !== null && (
          <DistanceFromMe latitude={detail.latitude} longitude={detail.longitude} />
        )}
      </p>
    </div>
  );

  return (
    <main style={kindStyle(card.kind)}>
      {images.length > 0 ? (
        <div className={styles.hero}>
          <PhotoStrip images={images} />
          <div className={styles.heroLeft}>
            <BackButton round />
          </div>
          <div className={styles.heroRight}>
            <ShareButton title={name} round />
            <SaveButton card={card} refresh floating="hero" toast />
          </div>
        </div>
      ) : (
        <div className={styles.bar}>
          <BackButton />
          <div className={styles.barRight}>
            <ShareButton title={name} />
            <SaveButton card={card} refresh toast />
          </div>
        </div>
      )}

      <div className={images.length > 0 ? styles.main : `${styles.main} ${styles.noPhoto}`}>
        {heading}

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
            <p className={styles.small}>전화나 공식 홈페이지가 가장 정확해요.</p>
          </div>
        )}

        <dl className={styles.card}>
          {dated && (
            <KeyRow label="언제" icon="M6 5h12a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2zM4 10h16M8 3v4M16 3v4" values={schedules} conflict={card.scheduleConflict} empty="일정 미확인" aside={badge ? <span className={styles.badge}>{badge}</span> : card.period === "ENDED" && <span className={styles.ended}>종료</span>}>
              {period && <p className={card.period === "ENDED" || card.period === "CANCELLED" ? styles.over : styles.small}>{period}</p>}
            </KeyRow>
          )}
          {keyHours !== null && (
            <KeyRow label="운영시간" icon="M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3 2" values={hours}>
              {keyClosed !== null && <p className={styles.small}>휴무 {keyClosed}</p>}
            </KeyRow>
          )}
          <KeyRow label="어디" icon="M12 21s7-6.2 7-11a7 7 0 1 0-14 0c0 4.8 7 11 7 11zM12 12.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z" values={venues.length > 0 ? venues : address} conflict={venues.length === 0 && card.addressConflict} empty="주소 미확인" aside={knownAddress && <CopyAddress address={knownAddress} />}>
            {venues.length > 0 && (
              <>
                {card.addressConflict && <p className={styles.conflict}>주소 출처마다 다름</p>}
                {address.map((value) => (
                  <p key={value.text} className={styles.small}>
                    {value.text}
                    {address.length > 1 && <Tags sources={value.sources} />}
                  </p>
                ))}
              </>
            )}
            {card.addressConflict && address.length > 1 && (
              <p className={styles.small}>주소가 출처마다 달라 {platform ? "길찾기 대신 네이버 지도에서 찾아 드려요." : "주소 복사는 보여 드리지 않아요."}</p>
            )}
          </KeyRow>
          {!feeMissing && (
            <KeyRow label="요금" icon="M4 7h16v3a2 2 0 0 0 0 4v3H4v-3a2 2 0 0 0 0-4zM14 7v2M14 11v2M14 15v2" values={fees} conflict={card.feeConflict} empty="입장료 미확인">
              {feeNotes.map((note) => (
                <p key={note.text} className={styles.small}>
                  {note.text}
                </p>
              ))}
            </KeyRow>
          )}
        </dl>

        {overviews.length > 0 && (
          <section className={styles.section}>
            <h2 className={styles.h2}>소개</h2>
            {overviews.map((overview) => (
              <div key={overview.text} className={styles.overview}>
                <MoreText text={overview.text} />
                {overviews.length > 1 && <Tags sources={overview.sources} />}
              </div>
            ))}
          </section>
        )}

        {hasInfo && (
          <section className={styles.section}>
            <h2 className={styles.h2}>이용 정보</h2>
            <dl className={styles.card}>
              {keyHours === null && <Row label="운영시간" values={hours} />}
              {keyClosed === null && <Row label="휴무" values={closed} />}
              <Row label="주차" values={parking} />
              <Row label="교통" values={transit} />
              {phone ? (
                <div className={styles.rowAction}>
                  <dt>연락처</dt>
                  <dd>
                    <div className={styles.phone}>
                      <span>{phone}</span>
                      <a className={styles.call} href={`tel:${phone.replace(/[^\d+]/g, "")}`} aria-label={`${phone} 전화 걸기`}>
                        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                          <path d="M6 3h4l1.5 5-2.5 1.5a11 11 0 0 0 5.5 5.5L16 12.5l5 1.5v4a2 2 0 0 1-2 2C10.7 20 4 13.3 4 5a2 2 0 0 1 2-2z" />
                        </svg>
                      </a>
                    </div>
                  </dd>
                </div>
              ) : (
                <Row label="연락처" values={tels} />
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
              {missingTitle && (
                <div className={styles.missing}>
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 11v5M12 8h.01" />
                  </svg>
                  <div>
                    <p className={styles.missingTitle}>{missingTitle}</p>
                    <p className={styles.small}>{checkWith} 확인해 주세요.</p>
                  </div>
                </div>
              )}
            </dl>
          </section>
        )}

        <div className={styles.sourceBlock}>
          {/* 운영시간도 요금도 모르면 위의 '확인하지 못했어요'가 이미 같은 말을 한다. */}
          {(dated || hours.length > 0 || !feeMissing) && (
            <ul className={styles.notes}>
              <li>{dated ? "일정과 요금" : "운영시간과 요금"}은 바뀔 수 있어요. 가기 전에 확인해 주세요.</li>
              {dated && <li>진행 기간에도 쉬는 날이 있을 수 있어요.</li>}
            </ul>
          )}
          <Link href="/more/sources" className={styles.source}>
            출처 · {sources.map((s) => SHORT_NAMES[s.source] ?? s.sourceName).join(", ")} · 마지막 확인{" "}
            {fetched ? fetched.replaceAll("-", ".") : "미확인"} ›
          </Link>
          {/* 정보가 달라요: 메일 앱에 이 곳의 이름과 번호를 채워 연다(lib/contact.ts). 문의 주소가 없으면 숨긴다. */}
          {report && (
            <a href={report} className={styles.report}>
              정보가 달라요
            </a>
          )}
        </div>

        {detail.latitude !== null && detail.longitude !== null && (
          <Suspense fallback={null}>
            <Nearby id={card.id} latitude={detail.latitude} longitude={detail.longitude} today={today} />
          </Suspense>
        )}
      </div>

      {platform && (
        <div className={styles.bottomBar}>
          <HideTabBar />
          <NaverDirections platform={platform} name={name} target={target} />
        </div>
      )}
    </main>
  );
}

/** 이용 정보의 한 줄. 값이 없으면 보이지 않는다. */
function Row({ label, values }: { label: string; values: Value[] }) {
  if (values.length === 0) return null;
  return (
    <div className={styles.row}>
      <dt>{label}</dt>
      <dd>
        <Values values={values} />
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
  /** 오른쪽 끝에 두는 것(남은 날 꼬리표, 주소 복사). */
  aside?: ReactNode;
  children?: ReactNode;
};

/** 핵심 카드(언제·어디·얼마)의 한 줄. */
function KeyRow({ label, icon, values, conflict = false, empty, aside, children }: KeyRowProps) {
  return (
    <div className={styles.keyRow}>
      <dt>
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d={icon} />
        </svg>
        <span className={styles.srOnly}>{label}</span>
      </dt>
      <dd>
        {conflict && values.length > 1 && <p className={styles.conflict}>출처마다 다름</p>}
        {values.length === 0 ? <p className={styles.unknown}>{empty}</p> : <Values values={values} />}
        {children}
      </dd>
      {aside && <dd className={styles.aside}>{aside}</dd>}
    </div>
  );
}

/** 값들. 둘 이상이면 원천 꼬리표를 단다. */
function Values({ values }: { values: Value[] }) {
  return values.map((value) => (
    <p key={value.text} className={styles.value}>
      {value.text}
      {values.length > 1 && <Tags sources={value.sources} />}
    </p>
  ));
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

/** 근처에 가볼 곳: 이곳의 좌표에서 가까운 순으로 세 곳. 방문자의 위치는 쓰지 않는다. */
async function Nearby({ id, latitude, longitude, today }: { id: number; latitude: number; longitude: number; today: string }) {
  const page = await fetchPlaces({ near: `${latitude},${longitude}`, sort: "near", limit: 4 });
  const items = (page?.items ?? []).filter((card) => card.id !== id).slice(0, 3);
  if (items.length === 0) return null;
  return (
    <section className={styles.section}>
      <h2 className={styles.h2}>근처에 가볼 곳</h2>
      {items.map((card) => (
        <PlaceCard key={card.id} card={card} today={today} />
      ))}
    </section>
  );
}

