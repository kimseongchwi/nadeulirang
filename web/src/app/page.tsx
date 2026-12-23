import { io } from "next/cache";
import { Suspense, type ReactNode } from "react";
import { HomeControls, type When } from "@/components/HomeControls";
import { NearHome } from "@/components/Near";
import { AdSlot } from "@/components/AdSlot";
import { ArtCard } from "@/components/ArtCard";
import { scenePicks } from "@/components/Scene";
import { HomeHero } from "@/components/HomeHero";
import { SoonNotice } from "@/components/SoonNotice";
import { HomeSectionSkeleton, HomeSkeleton } from "@/components/Skeleton";
import { TileRow } from "@/components/TileRow";
import { SectionHead } from "@/components/SectionHead";
import { LoadFailed } from "@/components/Retry";
import { StaleEvents } from "@/components/StaleEvents";
import { fetchPlaces, fetchRegions, type Card, type Kind, type Page } from "@/lib/api";
import { dateRange, isDate, longDate, seoulToday, thisWeekend } from "@/lib/dates";
import { PERMANENT_KINDS } from "@/lib/search";
import styles from "./page.module.css";

/*
 * 홈(기획서 3장): 그날 그곳에서 갈 곳을 바로 고른다. 조건을 자세히 골라 찾는 일은 검색 화면이 맡는다.
 *
 * 흐름: 주소의 조건(when, from, to, region)을 읽는다 → Next.js 서버가 Spring 서버의 /api/places를 세 번 부른다
 *       (축제·행사, 전시, 상시 운영하는 곳) → 구간마다 다른 모양으로 그려 브라우저에 보낸다.
 * 모양(새 시안 '그림으로'): 위쪽에 풍경과 인사말(HomeHero), 축제·행사는 가로로 넘기는 그림 카드, 전시와 상시 운영하는 곳은 두 칸 격자의 그림 카드다.
 *       구간 제목은 고른 날짜를 따라간다('오늘 열리는 축제·행사', '이번 주말 열리는 축제·행사', '12.24 (목)에 열리는 축제·행사').
 * 선택: 축제·행사를 전시와 나눈다. 한 구간에 두면 수가 훨씬 많은 전시에 묻힌다(2026-12-22 기준 216곳 중 전시 175곳).
 *       종류 바로가기는 검색 첫 화면에만 둔다.
 *       조건이 없으면 '오늘·전국'이다. 조건을 주소에 두어서 새로 고침·뒤로 가기·링크 공유가 그대로 된다.
 *       주소를 읽는 부분은 요청마다 달라지므로 <Suspense> 안에 둔다(Next.js 16 Cache Components).
 *       구간마다 따로 <Suspense>를 두어, 먼저 온 구간부터 보이고 늦는 구간은 같은 모양의 자리를 보여 준다.
 *       '내 주변'(near=1)은 내 위치가 있어야 해서 브라우저가 받아 그린다(components/Near.tsx).
 */

/** 홈의 구간마다 보여 주는 수. 전부는 검색에서 본다. */
const FESTIVAL_LIMIT = 10;
const EXHIBITION_LIMIT = 4;
const ALWAYS_LIMIT = 4;

const FESTIVAL_KINDS: Kind[] = ["FESTIVAL", "EVENT"];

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
      <Suspense fallback={<HomeSkeleton />}>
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

  // 제목의 앞말. 날짜를 직접 골랐으면 '에'를 붙인다.
  const whenTitle =
    when.mode === "today" ? "오늘" : when.mode === "weekend" ? "이번 주말" : `${dateRange(when.from, when.to)}에`;

  return (
    <>
      <HomeHero dateText={longDate(today)} near={near}>
        <HomeControls today={today} when={when} region={region} near={near} regions={regions} />
      </HomeHero>
      <SoonNotice today={today} />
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

/** 전국·시도의 세 구간. */
function RegionSections({ today, when, region, whenTitle }: RegionProps) {
  const dates = { from: when.from, to: when.to };
  const place = region ?? undefined;
  return (
    <>
      <Suspense fallback={<HomeSectionSkeleton shape="tiles" />}>
        <Section
          title={`${whenTitle} 열리는 축제·행사`}
          empty="이 날짜와 지역에는 열리는 축제·행사가 없어요."
          page={fetchPlaces({ ...dates, region: place, kinds: FESTIVAL_KINDS, sort: "latest", limit: FESTIVAL_LIMIT })}
          more={{ kinds: FESTIVAL_KINDS.join(","), ...dates, ...(region && { region }) }}
        >
          {(cards) => (
            <TileRow>
              {cards.map((card, i) => (
                <ArtCard key={card.id} card={card} today={today} wide pick={scenePicks(cards).picks[i]} />
              ))}
            </TileRow>
          )}
        </Section>
      </Suspense>
      <Suspense fallback={<HomeSectionSkeleton shape="grid" />}>
        <Section
          title={`${when.mode === "today" ? "지금" : whenTitle} 볼 수 있는 전시`}
          empty="이 날짜와 지역에는 열리는 전시가 없어요."
          page={fetchPlaces({ ...dates, region: place, kinds: ["EXHIBITION"], sort: "latest", limit: EXHIBITION_LIMIT })}
          more={{ kinds: "EXHIBITION", ...dates, ...(region && { region }) }}
        >
          {(cards) => <Grid cards={cards} today={today} />}
        </Section>
      </Suspense>
      <AdSlot />
      <Suspense fallback={<HomeSectionSkeleton shape="grid" />}>
        <Section
          title="언제 가도 좋은 곳"
          empty="이 지역에는 박물관·문화관광지가 없어요."
          page={fetchPlaces({ region: place, kinds: PERMANENT_KINDS, sort: "daily", limit: ALWAYS_LIMIT })}
          more={{ kinds: PERMANENT_KINDS.join(","), ...(region && { region }) }}
        >
          {(cards) => <Grid cards={cards} today={today} />}
        </Section>
      </Suspense>
    </>
  );
}

/** 두 칸 격자의 그림 카드. */
function Grid({ cards, today }: { cards: Card[]; today: string }) {
  const { picks } = scenePicks(cards);
  return (
    <div className={styles.grid}>
      {cards.map((card, i) => (
        <ArtCard key={card.id} card={card} today={today} pick={picks[i]} />
      ))}
    </div>
  );
}

type SectionProps = {
  title: string;
  empty: string;
  page: Promise<Page | null>;
  /** '전체'가 검색 결과로 넘기는 조건. */
  more: Record<string, string>;
  children: (cards: Card[]) => ReactNode;
};

async function Section({ title, empty, page, more, children }: SectionProps) {
  const result = await page;
  return (
    <section className={styles.section}>
      <SectionHead title={title} href={`/search?${new URLSearchParams(more)}`} total={result?.total ?? null} />
      {result === null ? (
        <LoadFailed />
      ) : result.items.length === 0 ? (
        <p className={styles.notice}>{empty}</p>
      ) : (
        children(result.items)
      )}
    </section>
  );
}
