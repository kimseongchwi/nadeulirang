import type { ReactNode } from "react";
import type { Kind } from "@/lib/api";

/*
 * 사진 대신 쓰는 종류별 그림(새 시안 '그림으로').
 *
 * 문제: 축제·행사·전시는 쓸 수 있는 사진이 없고, 박물관·문화관광지도 일부만 있다. 빈칸이나 아이콘 하나로는 화면이 허전했다.
 * 선택: 종류마다 그림을 몇 장 두고, 곳 번호로 한 장을 고른다. 같은 곳은 어느 화면에서나 같은 그림이 나온다.
 *       그림은 그 곳의 실제 모습이 아니라 종류를 알리는 그림이다. 색은 화면 밝기를 따르는 토큰을 쓴다.
 *       들이(Dri)와 기와집은 앱 아이콘의 그림을 그대로 옮긴 것이다.
 */

const SCENES: Record<string, ReactNode> = {
  fest: (
    <>
      <rect width="200" height="110" style={{ fill: "var(--tint-1)" }}/>
      <path d="M0 12 Q100 38 200 12" fill="none" style={{ stroke: "var(--ink)" }} strokeWidth="1.5"/>
      <path d="M22 17l14 1-7 15z" fill="#ff6b4a"/>
      <path d="M56 22l14 1-7 15z" fill="#ffc93c"/>
      <path d="M90 24l14 1-7 15z" fill="#2f5bff"/>
      <path d="M124 23l14 1-7 15z" fill="#ff6b4a"/>
      <path d="M158 19l14 1-7 15z" fill="#ffc93c"/>
      <path d="M60 96l40-50 40 50z" fill="#ff6b4a"/>
      <path d="M86 96l14-50 14 50z" fill="#fff4e8"/>
      <rect x="40" y="96" width="120" height="14" style={{ fill: "var(--hill-2)" }}/>
      <circle cx="168" cy="58" r="12" style={{ fill: "var(--sunny)" }}/>
    </>
  ),
  fest2: (
    <>
      <rect width="200" height="110" style={{ fill: "var(--tint-1)" }}/>
      <g stroke="#ff6b4a" strokeWidth="3" strokeLinecap="round">
      <path d="M58 26v-8M58 58v8M42 42h-8M74 42h8M47 31l-6-6M69 31l6-6M47 53l-6 6M69 53l6 6"/>
      </g>
      <circle cx="58" cy="42" r="5" fill="#ff6b4a"/>
      <g stroke="#2f5bff" strokeWidth="3" strokeLinecap="round">
      <path d="M128 18v-8M128 50v8M112 34h-8M144 34h8M117 23l-6-6M139 23l6-6M117 45l-6 6M139 45l6 6"/>
      </g>
      <circle cx="128" cy="34" r="5" fill="#2f5bff"/>
      <g stroke="#ffc93c" strokeWidth="3" strokeLinecap="round">
      <path d="M160 54v-8M160 86v8M144 70h-8M176 70h8M149 59l-6-6M171 59l6-6M149 81l-6 6M171 81l6 6"/>
      </g>
      <circle cx="160" cy="70" r="5" fill="#ffc93c"/>
      <path d="M0 92q25-10 50 0t50 0 50 0 50 0v18H0z" fill="#2f5bff"/>
      <path d="M0 100q25-8 50 0t50 0 50 0 50 0v10H0z" fill="#8fb0ff"/>
    </>
  ),
  event: (
    <>
      <rect width="200" height="110" style={{ fill: "var(--tint-4)" }}/>
      <path d="M0 8 Q100 34 200 8" fill="none" style={{ stroke: "var(--ink)" }} strokeWidth="1.5"/>
      <path d="M22 13l14 1-7 15z" fill="#ff6b4a"/>
      <path d="M56 18l14 1-7 15z" fill="#ffc93c"/>
      <path d="M90 20l14 1-7 15z" fill="#2f5bff"/>
      <path d="M124 19l14 1-7 15z" fill="#ff6b4a"/>
      <path d="M158 15l14 1-7 15z" fill="#ffc93c"/>
      <rect x="52" y="52" width="96" height="44" rx="4" fill="#2f5bff"/>
      <path d="M44 54h112l-10-16H54z" fill="#ff6b4a"/>
      <rect x="88" y="68" width="24" height="28" fill="#fff4e8"/>
      <rect x="30" y="96" width="140" height="14" style={{ fill: "var(--hill-2)" }}/>
    </>
  ),
  event2: (
    <>
      <rect width="200" height="110" style={{ fill: "var(--tint-4)" }}/>
      <path d="M10 22h180" style={{ stroke: "var(--ink)" }} strokeWidth="1.5"/>
      <path d="M40 22v8" style={{ stroke: "var(--ink)" }} strokeWidth="1.5"/>
      <ellipse cx="40" cy="44" rx="13" ry="15" fill="#ff6b4a"/>
      <rect x="34" y="57" width="12" height="4" fill="#22303a"/>
      <path d="M84 22v8" style={{ stroke: "var(--ink)" }} strokeWidth="1.5"/>
      <ellipse cx="84" cy="44" rx="13" ry="15" fill="#2f5bff"/>
      <rect x="78" y="57" width="12" height="4" fill="#22303a"/>
      <path d="M128 22v8" style={{ stroke: "var(--ink)" }} strokeWidth="1.5"/>
      <ellipse cx="128" cy="44" rx="13" ry="15" fill="#2f9e6e"/>
      <rect x="122" y="57" width="12" height="4" fill="#22303a"/>
      <path d="M166 22v8" style={{ stroke: "var(--ink)" }} strokeWidth="1.5"/>
      <ellipse cx="166" cy="44" rx="13" ry="15" fill="#ff6b4a"/>
      <rect x="160" y="57" width="12" height="4" fill="#22303a"/>
      <rect y="94" width="200" height="16" style={{ fill: "var(--hill-2)" }}/>
    </>
  ),
  exhibit: (
    <>
      <rect width="200" height="110" style={{ fill: "var(--tint-2)" }}/>
      <rect x="28" y="22" width="62" height="54" fill="#fff4e8" stroke="#22303a" strokeWidth="3"/>
      <circle cx="59" cy="49" r="15" fill="#ff6b4a"/>
      <rect x="110" y="30" width="62" height="46" fill="#fff4e8" stroke="#22303a" strokeWidth="3"/>
      <path d="M118 70l18-24 12 14 8-8 10 18z" fill="#2f9e6e"/>
      <rect y="92" width="200" height="18" style={{ fill: "var(--surface-2)" }}/>
    </>
  ),
  exhibit2: (
    <>
      <rect width="200" height="110" style={{ fill: "var(--tint-2)" }}/>
      <rect x="70" y="70" width="60" height="24" fill="#fff4e8"/>
      <path d="M82 70q18-52 36 0z" fill="#ffc93c"/>
      <circle cx="100" cy="34" r="10" fill="#ff6b4a"/>
      <rect x="18" y="28" width="34" height="42" fill="#fff4e8" stroke="#22303a" strokeWidth="3"/>
      <path d="M24 62l10-18 12 18z" fill="#2f5bff"/>
      <rect x="150" y="28" width="34" height="42" fill="#fff4e8" stroke="#22303a" strokeWidth="3"/>
      <circle cx="167" cy="49" r="9" fill="#2f9e6e"/>
      <rect y="94" width="200" height="16" style={{ fill: "var(--surface-2)" }}/>
    </>
  ),
  museum: (
    <>
      <rect width="200" height="110" style={{ fill: "var(--tint-3)" }}/>
      <path d="M50 50l50-28 50 28z" fill="#ff6b4a"/>
      <rect x="56" y="50" width="88" height="8" fill="#fff4e8"/>
      <rect x="62" y="58" width="12" height="34" fill="#fff4e8"/>
      <rect x="82" y="58" width="12" height="34" fill="#fff4e8"/>
      <rect x="102" y="58" width="12" height="34" fill="#fff4e8"/>
      <rect x="122" y="58" width="12" height="34" fill="#fff4e8"/>
      <rect x="46" y="92" width="108" height="8" fill="#22303a"/>
      <circle cx="30" cy="30" r="12" style={{ fill: "var(--sunny)" }}/>
    </>
  ),
  site: (
    <>
      <rect width="200" height="110" style={{ fill: "var(--tint-3)" }}/>
      <circle cx="34" cy="28" r="12" style={{ fill: "var(--sunny)" }}/>
      <path d="M0 110l52-56 34 34 26-26 88 48z" style={{ fill: "var(--hill-1)" }}/>
      <g transform="translate(46 -22) scale(0.32)">
      <rect x="150" y="296" width="160" height="88" fill="#FFF6E5"/>
      <rect x="150" y="296" width="16" height="88" fill="#E2674A"/>
      <rect x="294" y="296" width="16" height="88" fill="#E2674A"/>
      <rect x="206" y="320" width="48" height="64" rx="4" fill="#E2674A"/>
      <rect x="128" y="380" width="204" height="16" rx="4" fill="#D9CDB8"/>
      <path d="M92 300C150 292 192 252 230 212C268 252 310 292 368 300C330 312 130 312 92 300z" fill="#2E3A4D"/>
      </g>
    </>
  ),
  site2: (
    <>
      <rect width="200" height="110" style={{ fill: "var(--tint-3)" }}/>
      <circle cx="164" cy="28" r="12" style={{ fill: "var(--sunny)" }}/>
      <path d="M0 110V62h20v-10h16v10h20v-10h16v10h56v-10h16v10h20v-10h16v10h20v48z" fill="#fff4e8"/>
      <path d="M84 110V82a16 16 0 0 1 32 0v28z" fill="#22303a"/>
      <path d="M0 110V62M200 62" fill="none"/>
      <rect y="104" width="200" height="6" style={{ fill: "var(--hill-2)" }}/>
    </>
  ),
  site3: (
    <>
      <rect width="200" height="110" style={{ fill: "var(--tint-2)" }}/>
      <ellipse cx="100" cy="124" rx="130" ry="34" style={{ fill: "var(--hill-1)" }}/>
      <path d="M64 96h72l-8-12h-56z" fill="#fff4e8"/>
      <rect x="74" y="78" width="52" height="6" fill="#d9cdb8"/>
      <path d="M70 78h60l-8-10h-44z" fill="#fff4e8"/>
      <rect x="80" y="62" width="40" height="6" fill="#d9cdb8"/>
      <path d="M76 63h48l-8-9h-32z" fill="#fff4e8"/>
      <rect x="86" y="48" width="28" height="6" fill="#d9cdb8"/>
      <path d="M82 50h36l-8-8h-20z" fill="#fff4e8"/>
      <rect x="92" y="36" width="16" height="6" fill="#d9cdb8"/>
      <rect x="98" y="22" width="4" height="16" fill="#22303a"/>
      <circle cx="38" cy="34" r="11" style={{ fill: "var(--sunny)" }}/>
    </>
  ),
  exhibit3: (
    <>
      <rect width="200" height="110" style={{ fill: "var(--tint-4)" }}/>
      <rect x="76" y="76" width="48" height="18" fill="#fff4e8"/>
      <path d="M86 76q-18-26 4-44h20q22 18 4 44z" fill="#2f5bff"/>
      <rect x="88" y="26" width="24" height="7" rx="3" fill="#22303a"/>
      <path d="M84 54q16 8 32 0" fill="none" stroke="#fff4e8" strokeWidth="3"/>
      <circle cx="36" cy="40" r="12" fill="#ff6b4a"/>
      <circle cx="166" cy="46" r="9" fill="#2f9e6e"/>
      <rect y="94" width="200" height="16" style={{ fill: "var(--surface-2)" }}/>
    </>
  ),
  exhibit4: (
    <>
      <rect width="200" height="110" style={{ fill: "var(--tint-1)" }}/>
      <rect x="33" y="14" width="30" height="5" fill="#22303a"/>
      <rect x="36" y="19" width="24" height="62" fill="#fff4e8"/>
      <path d="M42 30q10 8 0 18t6 20" fill="none" stroke="#22303a" strokeWidth="4" strokeLinecap="round"/>
      <rect x="33" y="81" width="30" height="5" fill="#22303a"/>
      <rect x="85" y="14" width="30" height="5" fill="#22303a"/>
      <rect x="88" y="19" width="24" height="62" fill="#fff4e8"/>
      <path d="M94 30q10 8 0 18t6 20" fill="none" stroke="#2f5bff" strokeWidth="4" strokeLinecap="round"/>
      <rect x="85" y="81" width="30" height="5" fill="#22303a"/>
      <rect x="137" y="14" width="30" height="5" fill="#22303a"/>
      <rect x="140" y="19" width="24" height="62" fill="#fff4e8"/>
      <path d="M146 30q10 8 0 18t6 20" fill="none" stroke="#2f9e6e" strokeWidth="4" strokeLinecap="round"/>
      <rect x="137" y="81" width="30" height="5" fill="#22303a"/>
      <rect y="96" width="200" height="14" style={{ fill: "var(--surface-2)" }}/>
    </>
  ),
  exhibit5: (
    <>
      <rect width="200" height="110" style={{ fill: "var(--tint-3)" }}/>
      <path d="M100 8v14M60 22h80M60 22v12M140 22v20M100 22v26" fill="none" style={{ stroke: "var(--ink)" }} strokeWidth="2"/>
      <circle cx="60" cy="46" r="12" fill="#ffc93c"/>
      <path d="M128 42h24l-12 22z" fill="#ff6b4a"/>
      <rect x="89" y="48" width="22" height="22" fill="#2f5bff"/>
      <rect y="94" width="200" height="16" style={{ fill: "var(--surface-2)" }}/>
    </>
  ),
  exhibit6: (
    <>
      <rect width="200" height="110" style={{ fill: "var(--tint-2)" }}/>
      <rect x="30" y="18" width="42" height="30" fill="#fff4e8" stroke="#22303a" strokeWidth="2.5"/>
      <rect x="36" y="24" width="30" height="18" fill="#ff6b4a"/>
      <rect x="78" y="18" width="42" height="30" fill="#fff4e8" stroke="#22303a" strokeWidth="2.5"/>
      <rect x="84" y="24" width="30" height="18" fill="#ffc93c"/>
      <rect x="126" y="18" width="42" height="30" fill="#fff4e8" stroke="#22303a" strokeWidth="2.5"/>
      <rect x="132" y="24" width="30" height="18" fill="#2f9e6e"/>
      <rect x="30" y="54" width="42" height="30" fill="#fff4e8" stroke="#22303a" strokeWidth="2.5"/>
      <rect x="36" y="60" width="30" height="18" fill="#2f5bff"/>
      <rect x="78" y="54" width="42" height="30" fill="#fff4e8" stroke="#22303a" strokeWidth="2.5"/>
      <rect x="84" y="60" width="30" height="18" fill="#fff4e8"/>
      <rect x="126" y="54" width="42" height="30" fill="#fff4e8" stroke="#22303a" strokeWidth="2.5"/>
      <rect x="132" y="60" width="30" height="18" fill="#ff6b4a"/>
      <rect y="96" width="200" height="14" style={{ fill: "var(--surface-2)" }}/>
    </>
  ),
  fest3: (
    <>
      <rect width="200" height="110" style={{ fill: "var(--tint-2)" }}/>
      <circle cx="100" cy="52" r="36" fill="none" stroke="#22303a" strokeWidth="3"/>
      <path d="M100 16v72M64 52h72M75 27l50 50M125 27l-50 50" stroke="#22303a" strokeWidth="2"/>
      <circle cx="100" cy="16" r="7" fill="#ff6b4a"/>
      <circle cx="136" cy="52" r="7" fill="#ffc93c"/>
      <circle cx="100" cy="88" r="7" fill="#2f5bff"/>
      <circle cx="64" cy="52" r="7" fill="#2f9e6e"/>
      <circle cx="125" cy="27" r="7" fill="#ffc93c"/>
      <circle cx="75" cy="77" r="7" fill="#ff6b4a"/>
      <circle cx="125" cy="77" r="7" fill="#2f9e6e"/>
      <circle cx="75" cy="27" r="7" fill="#2f5bff"/>
      <path d="M84 104l16-52 16 52z" fill="#22303a"/>
      <rect y="98" width="200" height="12" style={{ fill: "var(--hill-2)" }}/>
    </>
  ),
  museum2: (
    <>
      <rect width="200" height="110" style={{ fill: "var(--tint-4)" }}/>
      <rect x="40" y="36" width="120" height="60" fill="#fff4e8"/>
      <rect x="34" y="28" width="132" height="10" fill="#2f5bff"/>
      <rect x="52" y="48" width="14" height="20" fill="#bfe6ff"/>
      <rect x="78" y="48" width="14" height="20" fill="#bfe6ff"/>
      <rect x="110" y="48" width="14" height="20" fill="#bfe6ff"/>
      <rect x="136" y="48" width="14" height="20" fill="#bfe6ff"/>
      <rect x="90" y="72" width="20" height="24" fill="#ff6b4a"/>
      <path d="M24 96V40" stroke="#22303a" strokeWidth="3"/>
      <path d="M24 40h18l-5 7 5 7H24z" fill="#ff6b4a"/>
      <rect y="96" width="200" height="14" style={{ fill: "var(--hill-2)" }}/>
    </>
  ),
};

const BY_KIND: Record<Kind, string[]> = {
  FESTIVAL: ["fest", "fest2", "fest3"],
  EVENT: ["event", "event2"],
  EXHIBITION: ["exhibit", "exhibit2", "exhibit3", "exhibit4", "exhibit5", "exhibit6"],
  MUSEUM: ["museum", "museum2"],
  CULTURAL_SITE: ["site", "site2", "site3"],
};

type SceneProps = { kind: Kind; id: number; className?: string; pick?: number };

/** 종류 그림 한 장. 크기와 모서리는 className으로 정한다. 넘치는 쪽은 잘린다(slice). pick이 있으면 그 번째 그림을 쓴다(scenePicks). */
export function Scene({ kind, id, className, pick }: SceneProps) {
  const names = BY_KIND[kind];
  return (
    <svg aria-hidden="true" viewBox="0 0 200 110" preserveAspectRatio="xMidYMid slice" className={className}>
      {SCENES[names[(pick ?? Math.abs(id)) % names.length]]}
    </svg>
  );
}

/*
 * 목록에서 이웃한 곳끼리 같은 그림이 나오지 않게 고른다.
 *
 * 문제: 그림을 곳 번호로만 고르면(번호 % 장 수) 축제는 3장, 행사는 2장뿐이라 같은 그림이 연달아 나왔다.
 * 흐름: 목록 순서대로 본다 → 사진이 없는 곳마다 먼저 곳 번호로 고르고 → 같은 종류에서 바로 앞에 쓴 그림(3장 넘는 종류는 앞의 둘,
 *       두 칸 격자에서는 왼쪽과 위쪽)과 같으면 다음 그림으로 넘긴다.
 * 선택: 그래서 같은 곳도 목록이 바뀌면 그림이 달라질 수 있다(상세는 지금처럼 곳 번호로 고른다). 그림은 꾸밈이라 괜찮다고 보았다.
 *       이어 붙이는 목록(무한 스크롤)은 앞 목록이 끝났을 때의 기록(recent)을 넘겨받아 이음매에서도 겹치지 않게 한다.
 */
export type SceneRecent = Partial<Record<Kind, number[]>>;

export function scenePicks(
  cards: { id: number; kind: Kind; imageUrl: string | null }[],
  before: SceneRecent = {},
): { picks: (number | undefined)[]; recent: SceneRecent } {
  const recent: SceneRecent = { ...before };
  const picks = cards.map((card) => {
    if (card.imageUrl) return undefined;
    const count = BY_KIND[card.kind].length;
    const avoid = (recent[card.kind] ?? []).slice(-Math.min(2, count - 1));
    let pick = Math.abs(card.id) % count;
    while (avoid.includes(pick)) pick = (pick + 1) % count;
    recent[card.kind] = [...avoid, pick].slice(-2);
    return pick;
  });
  return { picks, recent };
}

/** 종류를 대표하는 그림(검색 첫 화면의 종류 칸). */
export function KindScene({ kind, className }: { kind: Kind; className?: string }) {
  return <Scene kind={kind} id={0} className={className} />;
}

export type Mood = "smile" | "happy" | "sad" | "puzzled";

const MOUTHS: Record<Mood, ReactNode> = {
  smile: <path d="M236 300Q256 320 276 300" fill="none" stroke="#2E3A4D" strokeWidth="8" strokeLinecap="round" />,
  happy: <path d="M228 296Q256 334 284 296z" fill="#2E3A4D" />,
  sad: (
    <>
      <path d="M238 316Q256 298 274 316" fill="none" stroke="#2E3A4D" strokeWidth="8" strokeLinecap="round" />
      <path d="M190 246l28 8M322 246l-28 8" stroke="#2E3A4D" strokeWidth="7" strokeLinecap="round" />
    </>
  ),
  puzzled: (
    <>
      <circle cx="256" cy="310" r="9" fill="#2E3A4D" />
      <path d="M290 244l30-8" stroke="#2E3A4D" strokeWidth="7" strokeLinecap="round" />
    </>
  ),
};

/** 들이. (x, y)는 몸 가운데, s는 크기(512 기준 그림의 배율)다. SVG 안에서 쓴다. */
export function Dri({ x, y, s, mood = "smile" }: { x: number; y: number; s: number; mood?: Mood }) {
  const tilt = mood === "puzzled" ? " rotate(-8 256 300)" : "";
  return (
    <g transform={`translate(${(x - 256 * s).toFixed(1)} ${(y - 290 * s).toFixed(1)}) scale(${s})${tilt}`}>
      <ellipse cx="216" cy="440" rx="30" ry="14" fill="#F29A3F" />
      <ellipse cx="296" cy="440" rx="30" ry="14" fill="#F29A3F" />
      <ellipse cx="256" cy="300" rx="150" ry="140" fill="#FFC94D" />
      <ellipse cx="256" cy="346" rx="96" ry="78" fill="#FFE7A8" />
      <circle cx="206" cy="272" r="14" fill="#2E3A4D" />
      <circle cx="306" cy="272" r="14" fill="#2E3A4D" />
      <circle cx="211" cy="267" r="4" fill="#FFFFFF" />
      <circle cx="311" cy="267" r="4" fill="#FFFFFF" />
      <circle cx="170" cy="308" r="18" fill="#FF9E7A" />
      <circle cx="342" cy="308" r="18" fill="#FF9E7A" />
      {MOUTHS[mood]}
      <path d="M172 182Q178 96 256 92Q334 96 340 182z" fill="#2BA88F" />
      <ellipse cx="256" cy="182" rx="132" ry="26" fill="#1F8F7A" />
    </g>
  );
}

/** 기와집(앱 아이콘의 정자). SVG 안에서 쓴다. */
export function Pavilion({ x, y, s }: { x: number; y: number; s: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <rect x="150" y="296" width="160" height="88" fill="#FFF6E5" />
      <rect x="150" y="296" width="16" height="88" fill="#E2674A" />
      <rect x="294" y="296" width="16" height="88" fill="#E2674A" />
      <rect x="206" y="320" width="48" height="64" rx="4" fill="#E2674A" />
      <rect x="128" y="380" width="204" height="16" rx="4" fill="#D9CDB8" />
      <path d="M92 300C150 292 192 252 230 212C268 252 310 292 368 300C330 312 130 312 92 300z" fill="#2E3A4D" />
    </g>
  );
}

const SPOTS = {
  empty: (
    <>
      <path d="M134 34h24v40l-12-9-12 9z" fill="#ff6b4a" />
      <path d="M134 34v70" stroke="#22303a" strokeWidth="3" strokeLinecap="round" />
    </>
  ),
  find: (
    <>
      <circle cx="146" cy="56" r="18" fill="none" stroke="#2f5bff" strokeWidth="5" />
      <path d="M159 70l14 15" stroke="#2f5bff" strokeWidth="6" strokeLinecap="round" />
    </>
  ),
  fail: (
    <>
      <ellipse cx="60" cy="40" rx="28" ry="12" style={{ fill: "var(--surface-2)" }} />
      <ellipse cx="80" cy="48" rx="24" ry="10" style={{ fill: "var(--surface-2)" }} />
      <path d="M140 34l20 20M160 34l-20 20" stroke="#ff6b4a" strokeWidth="5" strokeLinecap="round" />
    </>
  ),
  offline: (
    <>
      <ellipse cx="64" cy="42" rx="30" ry="13" style={{ fill: "var(--surface-2)" }} />
      <ellipse cx="88" cy="50" rx="24" ry="10" style={{ fill: "var(--surface-2)" }} />
      <path d="M136 64q14-16 28 0M128 54q22-26 44 0" fill="none" stroke="#2f5bff" strokeWidth="4" strokeLinecap="round" />
      <path d="M126 76l50-44" stroke="#ff6b4a" strokeWidth="5" strokeLinecap="round" />
    </>
  ),
  location: (
    <>
      <path d="M150 76s18-16 18-30a18 18 0 0 0-36 0c0 14 18 30 18 30z" style={{ fill: "var(--surface-2)" }} />
      <path d="M128 78l46-52" stroke="#ff6b4a" strokeWidth="5" strokeLinecap="round" />
    </>
  ),
  consent: (
    <>
      <path d="M150 76s18-16 18-30a18 18 0 0 0-36 0c0 14 18 30 18 30z" fill="#ff6b4a" />
      <circle cx="150" cy="46" r="7" fill="#fff4e0" />
    </>
  ),
  missing: (
    <>
      <path d="M146 40v64" stroke="#22303a" strokeWidth="4" strokeLinecap="round" />
      <path d="M130 30h38l10 9-10 9h-38z" fill="#ffc93c" />
      <path d="M140 39h.01M150 39h.01M160 39h.01" stroke="#22303a" strokeWidth="4" strokeLinecap="round" />
    </>
  ),
};

export type SpotKind = keyof typeof SPOTS;

const SPOT_MOODS: Record<SpotKind, Mood> = {
  empty: "smile",
  find: "puzzled",
  fail: "sad",
  offline: "sad",
  location: "puzzled",
  consent: "smile",
  missing: "puzzled",
};

/** 상태 화면의 그림: 언덕 위의 들이와 상황을 알리는 작은 그림 하나. */
export function Spot({ kind }: { kind: SpotKind }) {
  return (
    <svg aria-hidden="true" width="200" height="140" viewBox="0 0 200 140">
      <ellipse cx="100" cy="150" rx="120" ry="56" style={{ fill: "var(--hill-1)" }} />
      <Dri x={100} y={80} s={0.15} mood={SPOT_MOODS[kind]} />
      {SPOTS[kind]}
    </svg>
  );
}
