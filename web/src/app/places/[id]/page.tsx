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
import { KIND_NAMES, PlaceCard, kindStyle, whereText } from "@/components/PlaceCard";
import { DetailSkeleton } from "@/components/Skeleton";
import { mailto } from "@/lib/contact";
import { fetchPlace, fetchPlaces, type Card, type SourceValue } from "@/lib/api";
import { checkedTime, fullDate, remainingBadge, seoulToday, shortDate } from "@/lib/dates";
import styles from "./page.module.css";

/*
 * 상세(기획서 3장, 목업 최종판 '상세 2종'): 가기 전에 일정·주소·요금을 확인한다.
 *
 * 모양: 사진 위에 뒤로·공유·북마크 둥근 버튼(사진이 없으면 버튼 한 줄만) → 종류·남은 기간·이름·지역 → 기간·요금 꼬리표
 *       → 안내 한 칸(주의할 것이 있으면 주황 테두리, 모르는 값이 없으면 '자세히'로 펼치는 청록 칸) → 이용 정보 카드 → 소개
 *       → 출처 한 줄 → 근처에 가볼 곳 → 아래에 붙는 주 버튼 하나(네이버 지도로 길찾기, 없으면 공식 홈페이지).
 *
 * 흐름: 주소의 번호 → Next.js 서버가 Spring 서버의 /api/places/{id}를 부른다 → 원천별 값(sources)을 줄마다 모아 보여 준다.
 * 선택: 모르는 운영시간·휴무·요금은 여러 곳에서 되풀이하지 않고 이용 정보 카드 끝의 '아직 확인하지 못했어요' 한 칸에 모은다
 *       (2026-12-22 시안). 그 칸이 있으면 같은 말을 하는 요금 꼬리표와 청록 안내 칸은 두지 않는다.
 *       원천끼리 다른 값은 하나를 고르지 않는다. 서버가 충돌이라고 알린 줄(주소·요금·일정)은 '출처마다 다름'을 달고 둘 다 보여 준다.
 *       운영시간·휴무처럼 문장으로 오는 값은 같은 뜻인지 기계로 알 수 없어, 문장이 다르면 출처 꼬리표만 달아 둘 다 보여 준다.
 *       길찾기는 좌표가 있고 주소가 출처마다 같을 때만, 그리고 네이버 지도 앱을 열 수 있는 휴대폰(Android·iOS)에서만 보인다.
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

/** "12.27". 기간 꼬리표에 쓴다. */
function monthDay(date: string): string {
  const [, month, day] = date.split("-");
  return `${Number(month)}.${Number(day)}`;
}

type Pill = { text: string; tone: "primary" | "plain" | "warn" | "unknown" };

/** 기간 꼬리표(목업 최종판: '진행 중 · 12.27까지', '상시 운영'). */
function periodPill(card: Card): Pill {
  if (card.scheduleConflict) return { text: "일정 출처마다 다름", tone: "warn" };
  switch (card.period) {
    case "ONGOING":
      return { text: card.endDate ? `진행 중 · ${monthDay(card.endDate)}까지` : "진행 중", tone: "primary" };
    case "UPCOMING":
      return { text: card.startDate ? `시작 전 · ${monthDay(card.startDate)}부터` : "시작 전", tone: "plain" };
    case "PERMANENT":
      return { text: "상시 운영", tone: "plain" };
    case "ENDED":
      return { text: "종료", tone: "warn" };
    case "CANCELLED":
      return { text: "취소", tone: "warn" };
    default:
      return { text: "일정 미확인", tone: "unknown" };
  }
}

/** 요금 꼬리표. 빈 요금은 무료로 보지 않는다(미확인). */
function feePill(card: Card): Pill {
  if (card.feeConflict) return { text: "요금 출처마다 다름", tone: "warn" };
  if (card.feeStatus === "FREE") return { text: "무료", tone: "primary" };
  if (card.feeStatus === "PAID") {
    return { text: card.feeAmount !== null ? `${card.feeAmount.toLocaleString("ko-KR")}원` : "유료", tone: "plain" };
  }
  return { text: "요금 미확인", tone: "unknown" };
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

function scheduleLine(start: string | null, end: string | null): string | null {
  if (!start || !end) return null;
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
  const schedules = collect(sources, (s) => scheduleLine(s.startDate, s.endDate));
  const tels = collect(sources, (s) => s.tel);
  const homepages = collect(sources, (s) => s.extras.homepage);
  const overviews = collect(sources, (s) => s.extras.overview);
  const fetched = detail.lastFetchedAt ? seoulToday(new Date(detail.lastFetchedAt)) : null;
  const platform = await mobilePlatform();
  const directions =
    platform && detail.latitude !== null && detail.longitude !== null && !card.addressConflict
      ? { latitude: detail.latitude, longitude: detail.longitude }
      : null;
  const phone = tels.length === 1 && isPhone(tels[0].text) ? tels[0].text : null;
  const knownAddress = address.length === 1 && !card.addressConflict ? address[0].text : null;
  const homepage = homepages.length === 1 ? homepages[0].text : null;
  const name = card.title ?? "이름 미확인";
  const report = mailto(
    `[나들이랑] 정보가 달라요: ${name}`,
    `곳: ${name}\n번호: ${card.id}\n\n어떤 정보가 어떻게 다른지 적어 주세요(예: 요금, 운영시간, 일정).\n\n`,
  );
  const hours = collect(sources, (s) => s.extras.hours);
  const closed = collect(sources, (s) => s.extras.closed);
  const period = periodPill(card);
  const fee = feePill(card);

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
  const missingLine =
    missing.length === 0
      ? null
      : `${missing.join("·")}${missing[missing.length - 1] === "휴무" ? "는" : "은"} ${checkWith} 확인해 주세요.${dated ? " 진행 기간에도 쉬는 날이 있을 수 있어요." : ""}`;

  return (
    <main>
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

      <div className={styles.main}>
        <div className={styles.head} style={kindStyle(card.kind)}>
          <div className={styles.tags}>
            <span className={styles.kind}>
              {KIND_NAMES[card.kind]}
              {!dated && " · 상시 운영"}
            </span>
            {badge && <span className={styles.badge}>{badge}</span>}
          </div>
          <h1 className={styles.title}>{name}</h1>
          <p className={styles.sub}>
            {whereText(card)}
            {detail.latitude !== null && detail.longitude !== null && (
              <DistanceFromMe latitude={detail.latitude} longitude={detail.longitude} />
            )}
          </p>
          {(dated || !feeMissing) && (
            <div className={styles.pills}>
              {dated && <span className={styles[period.tone]}>{period.text}</span>}
              {!feeMissing && <span className={styles[fee.tone]}>{fee.text}</span>}
            </div>
          )}
        </div>

        {warnings.length > 0 ? (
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
        ) : missingLine === null ? (
          <details className={styles.note}>
            <summary className={styles.noteHead}>
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 11v5M12 8h.01" />
              </svg>
              <span className={styles.noteText}>
                {dated ? "가기 전에 일정과 요금을 꼭 확인해 주세요." : "가기 전에 운영시간과 요금을 꼭 확인해 주세요."}
              </span>
              <span className={styles.noteMore}>
                자세히
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M6 9l6 6 6-6" />
                </svg>
              </span>
            </summary>
            <ul className={styles.noteList}>
              {dated ? (
                <>
                  <li>일정과 요금은 주최 측 사정으로 바뀔 수 있어요.</li>
                  <li>진행 기간이라도 날마다 여는 것은 아니에요. 쉬는 날이 있을 수 있어요.</li>
                </>
              ) : (
                <li>운영시간·휴무·요금은 바뀔 수 있어요.</li>
              )}
              <li>여기 정보는 공공데이터를 받아 보여 드리는 것이라 늦을 수 있어요. 전화나 공식 홈페이지가 가장 정확해요.</li>
            </ul>
          </details>
        ) : null}

        <section className={styles.section}>
          <h2 className={styles.h2}>이용 정보</h2>
          <dl className={styles.card}>
            {dated && <Row label="일정" conflict={card.scheduleConflict} values={schedules} empty="미확인" />}
            <Row label="장소" values={collect(sources, (s) => s.extras.venue)} />
            <Row label="주소" conflict={card.addressConflict} values={address} empty="미확인" tight={knownAddress !== null}>
              {knownAddress && <CopyAddress address={knownAddress} />}
              {card.addressConflict && address.length > 1 && (
                <p className={styles.small}>주소가 출처마다 달라 길찾기와 주소 복사는 보여 드리지 않아요.</p>
              )}
            </Row>
            <Row label="운영시간" values={hours} />
            <Row label="휴무" values={closed} />
            <Row label="요금" conflict={card.feeConflict} values={fees} empty={feeMissing ? undefined : "미확인 · 입장료 정보가 아직 없어요"}>
              {feeNotes.map((note) => (
                <p key={note.text} className={styles.small}>
                  {note.text}
                </p>
              ))}
            </Row>
            <Row label="주차" values={collect(sources, (s) => s.extras.parking)} />
            <Row label="교통" values={collect(sources, (s) => s.extras.transit)} />
            {tels.length > 0 && (
              <div className={styles.rowAction}>
                <dt>연락처</dt>
                <dd>
                  {phone ? (
                    <div className={styles.phone}>
                      <span>{phone}</span>
                      <a className={styles.call} href={`tel:${phone.replace(/[^\d+]/g, "")}`} aria-label={`${phone} 전화 걸기`}>
                        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                          <path d="M6 3h4l1.5 5-2.5 1.5a11 11 0 0 0 5.5 5.5L16 12.5l5 1.5v4a2 2 0 0 1-2 2C10.7 20 4 13.3 4 5a2 2 0 0 1 2-2z" />
                        </svg>
                      </a>
                    </div>
                  ) : (
                    tels.map((tel) => (
                      <p key={tel.text} className={styles.value}>
                        {tel.text}
                        {tels.length > 1 && <Tags sources={tel.sources} />}
                      </p>
                    ))
                  )}
                </dd>
              </div>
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
            {missingLine && (
              <div className={styles.missing}>
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 11v5M12 8h.01" />
                </svg>
                <div>
                  <p className={styles.missingTitle}>아직 확인하지 못했어요</p>
                  <p className={styles.small}>{missingLine}</p>
                </div>
              </div>
            )}
          </dl>
        </section>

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

        <div className={styles.sourceBlock}>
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

      {(directions || homepage) && (
        <div className={styles.bottomBar}>
          <HideTabBar />
          {directions && platform ? (
            <NaverDirections platform={platform} name={name} latitude={directions.latitude} longitude={directions.longitude} />
          ) : (
            homepage && (
              <a className={styles.homepage} href={homepage} target="_blank" rel="noopener noreferrer">
                공식 홈페이지 ↗
              </a>
            )
          )}
        </div>
      )}
    </main>
  );
}

type RowProps = {
  label: string;
  values: Value[];
  /** 서버가 충돌이라고 알린 줄. '출처마다 다름'을 단다. */
  conflict?: boolean;
  /** 값이 없을 때 적을 말. 없으면 줄을 보이지 않는다. */
  empty?: string;
  /** 아래에 44px 글자 버튼(주소 복사)이 붙어 아래 여백을 줄인다. */
  tight?: boolean;
  children?: ReactNode;
};

function Row({ label, values, conflict = false, empty, tight = false, children }: RowProps) {
  if (values.length === 0 && empty === undefined) return null;
  return (
    <div className={tight ? `${styles.row} ${styles.tight}` : styles.row}>
      <dt>{label}</dt>
      <dd>
        {conflict && values.length > 1 && <p className={styles.conflict}>출처마다 다름</p>}
        {values.length === 0 && <p className={styles.unknown}>{empty}</p>}
        {values.map((value) => (
          <p key={value.text} className={styles.value}>
            {value.text}
            {values.length > 1 && <Tags sources={value.sources} />}
          </p>
        ))}
        {children}
      </dd>
    </div>
  );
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

/** 전화번호 하나만 있는 값인가. 설명이 섞인 값("간성향교 033-…")은 링크로 만들지 않는다. */
function isPhone(text: string): boolean {
  return /^[\d\-+() ]{7,20}$/.test(text);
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

