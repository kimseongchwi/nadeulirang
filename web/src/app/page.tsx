import { io } from "next/cache";
import Link from "next/link";
import { Suspense } from "react";
import { HomeControls, type When } from "@/components/HomeControls";
import { NearHome } from "@/components/Near";
import { KIND_ICONS, KIND_NAMES, PlaceCard, PlaceCardSkeleton, kindStyle } from "@/components/PlaceCard";
import { PlaceTile, TileRow } from "@/components/PlaceTile";
import { SectionHead } from "@/components/SectionHead";
import { LoadFailed } from "@/components/Retry";
import { StaleEvents } from "@/components/StaleEvents";
import { DATED_KINDS, PERMANENT_KINDS, fetchPlaces, fetchRegions, type Kind, type Page } from "@/lib/api";
import { dateRange, isDate, seoulToday, thisWeekend } from "@/lib/dates";
import styles from "./page.module.css";

/*
 * 홈(기획서 3장, 목업 최종판 '홈'): 그날 그곳에 열리는 것을 바로 본다.
 *
 * 흐름: 주소의 조건(when, from, to, region)을 읽는다 → Next.js 서버가 Spring 서버의 /api/places를 두 번 부른다
 *       (기간이 있는 것, 상시 운영하는 곳) → 카드로 그려 브라우저에 보낸다.
 * 모양: 이름과 인사말, 날짜·지역 셀렉트, 종류 바로가기 5칸, 첫 구간은 가로로 넘기는 큰 카드, 둘째 구간은 목록 카드다.
 *       구간 제목은 고른 날짜를 따라간다('오늘의 축제·전시', '이번 주말의 축제·전시', '12.24 (목)의 축제·전시').
 * 선택: 조건이 없으면 '오늘·전국'이다. 조건을 주소에 두어서 새로 고침·뒤로 가기·링크 공유가 그대로 된다.
 *       주소를 읽는 부분은 요청마다 달라지므로 <Suspense> 안에 둔다. 제목은 그 밖에 있어 먼저 보인다(Next.js 16 Cache Components).
 *       구간마다 따로 <Suspense>를 두어, 먼저 온 구간부터 보이고 늦는 구간은 카드 모양 자리를 보여 준다.
 *       '내 주변'(near=1)은 내 위치가 있어야 해서 브라우저가 받아 그린다(components/Near.tsx, 목업 '홈 내 주변').
 *       목업대로 '가까운 축제·전시'와 '가까운 박물관·관광지' 두 구간이다.
 *       첫판에 목업 없이 더했던 '곧 시작하는 것' 구간은 최종 목업에 맞춰 뺐다.
 */

/** 홈의 구간마다 보여 주는 카드 수. 전부는 검색에서 본다. */
const TODAY_LIMIT = 10;
const OTHER_LIMIT = 5;

type Query = { [key: string]: string | string[] | undefined };

function one(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

/** 주소의 조건을 읽는다. 잘못된 값은 버리고 기본값(오늘)으로 본다. */
function readWhen(query: Query, today: string): When {
  if (one(query.when) === "weekend") return { mode: "weekend", ...thisWeekend(today) };
  const from = one(query.from);
  const to = one(query.to) ?? from;
  if (isDate(from) && isDate(to) && from <= to && to >= today) {
    if (from === today && to === today) return { mode: "today", from, to };
    return { mode: "custom", from, to };
  }
  return { mode: "today", from: today, to: today };
}

export default function Home(props: PageProps<"/">) {
  return (
    <main className={styles.page}>
      <Suspense fallback={<SectionSkeleton title="오늘의 축제·전시" />}>
        <HomeContent searchParams={props.searchParams} />
      </Suspense>
    </main>
  );
}

async function HomeContent({ searchParams }: { searchParams: Promise<Query> }) {
  const query = await searchParams;
  // '오늘'은 요청할 때마다 새로 읽어야 한다. io()는 "여기부터는 미리 만들어 두지 말라"고 Next.js에 알린다.
  // 이 줄이 없으면 미리 만든 화면에 그때의 날짜가 굳어 버릴 수 있어 Next.js가 오류로 막는다.
  await io();
  const today = seoulToday();
  const when = readWhen(query, today);
  const regions = (await fetchRegions()) ?? [];
  const near = one(query.near) === "1";
  const regionCode = one(query.region);
  const region = !near && regions.some((r) => r.code === regionCode) ? (regionCode as string) : null;

  const whenTitle =
    when.mode === "today" ? "오늘" : when.mode === "weekend" ? "이번 주말" : dateRange(when.from, when.to);

  return (
    <>
      <header className={styles.head}>
        <p className={styles.brand}>나들이랑</p>
        <h1 className={styles.greeting}>{near ? "가까운 곳부터 볼게요" : "오늘, 어디 갈까요"}</h1>
      </header>
      <div className={styles.controls}>
        <HomeControls today={today} when={when} region={region} near={near} regions={regions} />
        {near && <p className={styles.hint}>내 위치에서 30km 안을 가까운 순으로 보여 드려요</p>}
      </div>
      <KindShortcuts region={region} />
      <Suspense fallback={null}>
        <StaleEvents />
      </Suspense>
      {near ? (
        <NearHome from={when.from} to={when.to} today={today} />
      ) : (
        <RegionSections today={today} when={when} region={region} whenTitle={whenTitle} />
      )}
    </>
  );
}

type RegionProps = { today: string; when: When; region: string | null; whenTitle: string };

/** 전국·시도의 두 구간. */
function RegionSections({ today, when, region, whenTitle }: RegionProps) {
  const title = `${whenTitle}의 축제·전시`;
  return (
    <>
      <Suspense fallback={<SectionSkeleton title={title} />}>
        <Section
          title={title}
          tiles
          empty="이 날짜와 지역에는 열리는 축제·행사·전시가 없어요."
          today={today}
          kinds={DATED_KINDS}
          page={fetchPlaces({ from: when.from, to: when.to, region: region ?? undefined, kinds: DATED_KINDS, limit: TODAY_LIMIT })}
          more={{ from: when.from, to: when.to, region }}
        />
      </Suspense>
      <Suspense fallback={<SectionSkeleton title="상시 운영하는 곳" />}>
        <Section
          title="상시 운영하는 곳"
          empty="이 지역에는 박물관·문화관광지가 없어요."
          today={today}
          kinds={PERMANENT_KINDS}
          page={fetchPlaces({ region: region ?? undefined, kinds: PERMANENT_KINDS, limit: OTHER_LIMIT })}
          more={{ region }}
        />
      </Suspense>
    </>
  );
}

/** 종류 바로가기 5칸(목업 최종판). 누르면 그 종류만 검색 결과로 본다. 고른 지역은 함께 넘긴다. */
function KindShortcuts({ region }: { region: string | null }) {
  const kinds: Kind[] = [...DATED_KINDS, ...PERMANENT_KINDS];
  return (
    <nav aria-label="종류로 검색" className={styles.kinds}>
      {kinds.map((kind) => {
        const params = new URLSearchParams({ kinds: kind });
        if (region) params.set("region", region);
        return (
          <Link key={kind} href={`/search?${params}`} className={styles.kindLink} style={kindStyle(kind)}>
            <span className={styles.kindIcon}>
              <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d={KIND_ICONS[kind]} />
              </svg>
            </span>
            {KIND_NAMES[kind]}
          </Link>
        );
      })}
    </nav>
  );
}

type SectionProps = {
  title: string;
  /** 가로로 넘기는 큰 카드로 그린다(홈 첫 구간). */
  tiles?: boolean;
  empty: string;
  today: string;
  kinds: Kind[];
  page: Promise<Page | null>;
  /** '전체'가 검색 결과로 넘기는 조건. 없으면 링크를 내지 않는다. */
  more: { from?: string; to?: string; region: string | null } | null;
};

async function Section({ title, tiles = false, empty, today, kinds, page, more }: SectionProps) {
  const result = await page;
  let moreHref: string | null = null;
  if (more && result && result.total > 0) {
    const params = new URLSearchParams({ kinds: kinds.join(",") });
    if (more.from) params.set("from", more.from);
    if (more.to) params.set("to", more.to);
    if (more.region) params.set("region", more.region);
    moreHref = `/search?${params}`;
  }
  return (
    <section className={styles.section}>
      <SectionHead title={title} href={moreHref} total={result?.total ?? null} />
      {result === null ? (
        <LoadFailed />
      ) : result.items.length === 0 ? (
        <p className={styles.notice}>{empty}</p>
      ) : tiles ? (
        <TileRow>
          {result.items.map((card) => (
            <PlaceTile key={card.id} card={card} today={today} />
          ))}
        </TileRow>
      ) : (
        result.items.map((card) => <PlaceCard key={card.id} card={card} today={today} />)
      )}
    </section>
  );
}

function SectionSkeleton({ title }: { title: string }) {
  return (
    <section className={styles.section} aria-busy="true">
      <div className={styles.sectionHead}>
        <h2 className={styles.sectionTitle}>{title}</h2>
      </div>
      <PlaceCardSkeleton />
      <PlaceCardSkeleton />
    </section>
  );
}
