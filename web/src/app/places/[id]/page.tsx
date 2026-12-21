import { io } from "next/cache";
import { notFound } from "next/navigation";
import { Suspense, cache, type ReactNode } from "react";
import { BackButton } from "@/components/BackButton";
import { Directions } from "@/components/Directions";
import { CalendarButton, CopyAddress, ShareButton } from "@/components/PlaceActions";
import { SaveButton } from "@/components/SaveButton";
import { MoreText } from "@/components/MoreText";
import { PhotoStrip } from "@/components/PhotoStrip";
import { LoadFailed } from "@/components/Retry";
import { StaleNotice } from "@/components/StatusCard";
import { KIND_ICONS, KIND_NAMES, PlaceCard, whereText } from "@/components/PlaceCard";
import { fetchPlace, fetchPlaces, type SourceValue } from "@/lib/api";
import { checkedTime, fullDate, remainingBadge, seoulToday, shortDate } from "@/lib/dates";
import styles from "./page.module.css";

/*
 * 상세(기획서 3장, 목업 '상세 2종'): 가기 전에 일정·주소·요금을 확인한다.
 *
 * 흐름: 주소의 번호 → Next.js 서버가 Spring 서버의 /api/places/{id}를 부른다 → 원천별 값(sources)을 줄마다 모아 보여 준다.
 * 선택: 원천끼리 다른 값은 하나를 고르지 않는다. 서버가 충돌이라고 알린 줄(주소·요금·일정)은 '출처마다 다름'을 달고 둘 다 보여 준다.
 *       운영시간·휴무처럼 문장으로 오는 값은 같은 뜻인지 기계로 알 수 없어, 문장이 다르면 출처 꼬리표만 달아 둘 다 보여 준다.
 *       길찾기는 좌표가 있고 주소가 출처마다 같을 때만 보인다(2026-12-16 결정 '주소가 출처마다 다르면 길찾기를 숨긴다').
 *       주소 복사는 주소가 확인됐을 때(하나이고 출처끼리 같을 때), 일정에 넣기는 기간이 확인됐고 끝나지 않았을 때만 보인다
 *       (기획서 2장 '값이 없을 때'). 공유는 늘 보인다. 버튼들은 components/PlaceActions.tsx에 있다.
 */

/** 원천 이름을 꼬리표에 쓸 만큼 줄인 것. */
const SHORT_NAMES: Record<string, string> = {
  TOURAPI: "TourAPI",
  MUSEUM_STD: "박물관 표준데이터",
  FESTIVAL_STD: "축제 표준데이터",
  CULTURE_INFO: "문화정보",
};

const PERIOD_NAMES: Record<string, string> = {
  ONGOING: "기간 중",
  UPCOMING: "시작 전",
  PERMANENT: "늘 여는 곳",
  ENDED: "종료",
  CANCELLED: "취소",
  UNKNOWN: "일정 미확인",
};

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

/** 요금 원문. 숫자만 온 값은 금액으로 적는다("1500" → "1,500원", "0" → "무료"). */
function feeLine(source: SourceValue): string | null {
  const text = source.feeText?.trim();
  if (!text) return null;
  if (/^\d+$/.test(text)) return Number(text) === 0 ? "무료" : `${Number(text).toLocaleString("ko-KR")}원`;
  return text;
}

function scheduleLine(start: string | null, end: string | null): string | null {
  if (!start || !end) return null;
  return start === end ? fullDate(start) : `${fullDate(start)} ~ ${start.slice(0, 4) === end.slice(0, 4) ? shortDate(end) : fullDate(end)}`;
}

/**
 * 위쪽 줄의 저장 버튼과 본문이 같은 곳을 한 번만 받도록, 한 요청 안에서는 결과를 나눠 쓴다(React cache).
 */
const getPlace = cache(fetchPlace);

export default function PlacePage(props: PageProps<"/places/[id]">) {
  return (
    <>
      <header className={styles.bar}>
        <BackButton />
        <Suspense fallback={null}>
          <SaveSlot params={props.params} />
        </Suspense>
      </header>
      <Suspense fallback={<DetailSkeleton />}>
        <PlaceDetail params={props.params} />
      </Suspense>
    </>
  );
}

/** 위쪽 줄 오른쪽의 저장 버튼(목업 상세). 열 때마다 저장해 둔 값을 새로 받은 값으로 고친다. 없는 곳이거나 받지 못하면 그리지 않는다. */
async function SaveSlot({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^\d{1,12}$/.test(id)) return null;
  const detail = await getPlace(Number(id));
  if (detail === null || detail === "missing") return null;
  return <SaveButton card={detail.card} refresh />;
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
  const conflicts = [card.addressConflict, card.feeConflict, card.scheduleConflict].filter(Boolean).length;

  const address = collect(sources, (s) => [s.addr1, s.addr2].filter(Boolean).join(" "));
  const fees = collect(sources, feeLine);
  const feeNotes = collect(sources, (s) => s.extras.feeNote);
  const schedules = collect(sources, (s) => scheduleLine(s.startDate, s.endDate));
  const tels = collect(sources, (s) => s.tel);
  const homepages = collect(sources, (s) => s.extras.homepage);
  const overviews = collect(sources, (s) => s.extras.overview);
  const fetched = detail.lastFetchedAt ? seoulToday(new Date(detail.lastFetchedAt)) : null;
  const directions =
    detail.latitude !== null && detail.longitude !== null && !card.addressConflict
      ? { latitude: detail.latitude, longitude: detail.longitude }
      : null;
  const phone = tels.length === 1 && isPhone(tels[0].text) ? tels[0].text : null;
  const knownAddress = address.length === 1 && !card.addressConflict ? address[0].text : null;
  const calendar =
    dated && card.startDate && card.endDate && !card.scheduleConflict && card.period !== "ENDED"
      ? { start: card.startDate, end: card.endDate }
      : null;
  const name = card.title ?? "이름 미확인";

  return (
    <main>
      {card.stale && (
        // 갱신 지연(목업 '상태 모음'): 행사는 받은 지 48시간, 시설은 30일이 넘었을 때 위쪽에 알린다.
        <div className={styles.staleTop}>
          <StaleNotice>
            {dated ? "행사 정보 갱신이 늦어지고 있어요." : "확인한 지 30일이 넘은 정보예요."} 마지막 확인{" "}
            {detail.lastFetchedAt ? checkedTime(detail.lastFetchedAt) : "미확인"}
          </StaleNotice>
        </div>
      )}
      {images.length > 0 ? (
        <PhotoStrip images={images} />
      ) : (
        <div className={styles.noPhoto}>
          <svg width="56" height="56" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d={KIND_ICONS[card.kind]} />
          </svg>
          <span>쓸 수 있는 사진이 없어요</span>
        </div>
      )}

      <div className={styles.main}>
        <div className={styles.head}>
          <div className={styles.tags}>
            <span className={styles.kind}>{KIND_NAMES[card.kind]}</span>
            {badge && <span className={styles.badge}>{badge}</span>}
            {card.period === "ENDED" && <span className={styles.ended}>종료</span>}
          </div>
          <h1 className={styles.title}>{card.title ?? "이름 미확인"}</h1>
          <p className={styles.sub}>
            {PERIOD_NAMES[card.period]} · {whereText(card)}
          </p>
        </div>

        {/* 가기 버튼들 */}
        <div className={styles.actions}>
          {directions && (
            <Directions
              name={card.title ?? "목적지"}
              latitude={directions.latitude}
              longitude={directions.longitude}
              address={address.length === 1 ? address[0].text : null}
            />
          )}
          <div className={styles.actionRow}>
            {phone && (
              <a className={styles.action} href={`tel:${phone.replace(/[^\d+]/g, "")}`}>
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M6 3h4l1.5 5-2.5 1.5a11 11 0 0 0 5.5 5.5L16 12.5l5 1.5v4a2 2 0 0 1-2 2C10.7 20 4 13.3 4 5a2 2 0 0 1 2-2z" />
                </svg>
                전화
              </a>
            )}
            {calendar && (
              <CalendarButton id={card.id} title={name} start={calendar.start} end={calendar.end} location={knownAddress} />
            )}
            <ShareButton title={name} />
          </div>
        </div>

        {detail.hidden && (
          <p className={styles.warnBox}>원천에서 지금은 보여 주지 않는 정보예요. 취소되었다는 뜻은 아니에요. 가기 전에 꼭 확인해 주세요.</p>
        )}

        <div className={styles.infoBox}>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M12 4l9 16H3zM12 10v4M12 17h.01" />
          </svg>
          <p>
            {conflicts > 0
              ? `출처마다 값이 다른 항목이 ${conflicts}개 있어요. 하나를 고르지 않고 둘 다 보여 드려요. 가기 전에 전화나 공식 홈페이지로 확인해 주세요.`
              : dated
                ? "일정과 요금은 바뀔 수 있어요. 가기 전에 공식 홈페이지나 전화로 확인해 주세요. 기간 중이라고 해서 그날 문을 연다는 뜻은 아니에요."
                : "운영시간과 요금은 바뀔 수 있어요. 가기 전에 공식 홈페이지나 전화로 확인해 주세요."}
          </p>
        </div>

        <dl className={styles.rows}>
          {dated && (
            <Row label="일정" conflict={card.scheduleConflict} values={schedules} empty="미확인" />
          )}
          <Row label="장소" values={collect(sources, (s) => s.extras.venue)} />
          <Row label="주소" conflict={card.addressConflict} values={address} empty="미확인">
            {knownAddress && <CopyAddress address={knownAddress} />}
          </Row>
          <Row label="운영시간" values={collect(sources, (s) => s.extras.hours)} empty="미확인 · 공식 홈페이지에서 확인해 주세요" />
          <Row label="휴무" values={collect(sources, (s) => s.extras.closed)} empty={dated ? undefined : "미확인"} />
          <Row label="요금" conflict={card.feeConflict} values={fees} empty="미확인 · 요금 정보가 없어요">
            {feeNotes.map((note) => (
              <p key={note.text} className={styles.small}>
                {note.text}
              </p>
            ))}
          </Row>
          <Row label="주차" values={collect(sources, (s) => s.extras.parking)} />
          <Row label="교통" values={collect(sources, (s) => s.extras.transit)} />
          {tels.length > 0 && (
            <div className={styles.row}>
              <dt>연락처</dt>
              <dd>
                {tels.map((tel) =>
                  isPhone(tel.text) ? (
                    <a key={tel.text} className={styles.link} href={`tel:${tel.text.replace(/[^\d+]/g, "")}`}>
                      {tel.text}
                    </a>
                  ) : (
                    <p key={tel.text}>{tel.text}</p>
                  ),
                )}
              </dd>
            </div>
          )}
          {homepages.length > 0 && (
            <div className={styles.row}>
              <dt>홈페이지</dt>
              <dd>
                {homepages.map((page) => (
                  <a key={page.text} className={styles.link} href={page.text} target="_blank" rel="noopener noreferrer">
                    {homepages.length > 1 ? page.text.replace(/^https?:\/\//, "") : "공식 홈페이지 열기"}
                  </a>
                ))}
              </dd>
            </div>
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

        <div className={styles.checked}>
          <p className={styles.small}>
            {fetched ? `마지막 확인 ${fetched.replaceAll("-", ".")}` : "마지막 확인 미확인"} ·{" "}
            {sources.map((s) => SHORT_NAMES[s.source] ?? s.sourceName).join(", ")}
          </p>
        </div>

        {detail.latitude !== null && detail.longitude !== null && (
          <Suspense fallback={null}>
            <Nearby id={card.id} latitude={detail.latitude} longitude={detail.longitude} today={today} />
          </Suspense>
        )}
      </div>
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
  children?: ReactNode;
};

function Row({ label, values, conflict = false, empty, children }: RowProps) {
  if (values.length === 0 && empty === undefined) return null;
  return (
    <div className={styles.row}>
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

/** 이 근처 다른 곳: 이곳의 좌표에서 가까운 순으로 세 곳. 방문자의 위치는 쓰지 않는다. */
async function Nearby({ id, latitude, longitude, today }: { id: number; latitude: number; longitude: number; today: string }) {
  const page = await fetchPlaces({ near: `${latitude},${longitude}`, sort: "near", limit: 4 });
  const items = (page?.items ?? []).filter((card) => card.id !== id).slice(0, 3);
  if (items.length === 0) return null;
  return (
    <section className={styles.section}>
      <h2 className={styles.h2}>이 근처 다른 곳</h2>
      {items.map((card) => (
        <PlaceCard key={card.id} card={card} today={today} />
      ))}
    </section>
  );
}

function DetailSkeleton() {
  return (
    <main aria-busy="true">
      <div className={styles.noPhoto} />
      <div className={styles.main}>
        <span className={`${styles.bone} ${styles.boneShort}`} />
        <span className={`${styles.bone} ${styles.boneTitle}`} />
        <span className={styles.bone} />
        <span className={styles.bone} />
      </div>
    </main>
  );
}
