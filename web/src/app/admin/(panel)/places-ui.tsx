import Link from "next/link";
import { notFound } from "next/navigation";
import { readAdmin } from "@/lib/admin";
import type { Kind } from "@/lib/api";
import { date, daysSince, KINDS, link, n, one, pageOf, period, SOURCES, time, type Params, type Source } from "./format";
import { ActionButton, Bulk } from "./Actions";
import { Filters } from "./Filters";
import { Icon } from "./icons";
import { Message } from "./Message";
import styles from "./panel.module.css";
import { Card, Chip, Failed, Info, Pager, Sub, Table, Tabs, Title } from "./ui";

/* 수집 공고와 종료 공고. 같은 데이터를 조건만 달리해 보여 주므로 목록과 상세를 함께 쓴다. */

export type Counts = { total: number; visible: number; ended: number; hidden: number; conflict: number; unclassified: number; endedAll: number; endedHidden: number; endedWaiting: number };

type Place = {
  id: number; title: string | null; kind: Kind | null; regionName: string | null; addr1: string | null;
  startDate: string | null; endDate: string | null; feeStatus: "FREE" | "PAID" | "UNKNOWN"; feeAmount: number | null;
  addressConflict: boolean; feeConflict: boolean; scheduleConflict: boolean;
  status: "VISIBLE" | "ENDED" | "HIDDEN" | "UNCLASSIFIED"; sources: Source[];
  /** hiddenBy: 숨긴 까닭. hiddenOn: 숨은 날. hidesOn: 저절로 숨을 날(계속 노출로 정했으면 없다). */
  ended: boolean; hiddenBy: "SOURCE" | "ADMIN" | "EXPIRED" | "RENTAL" | null; hiddenOn: string | null; hidesOn: string | null;
};

type Places = { counts: Counts; total: number; page: number; pageSize: number; items: Place[] };

type Value = {
  source: Source; title: string | null; addr1: string | null; addr2: string | null; startDate: string | null; endDate: string | null;
  feeText: string | null; tel: string | null; sourceModified: string | null; listFetchedAt: string | null; detailFetchedAt: string | null;
};

const always = (kind: Kind | null) => kind === "MUSEUM" || kind === "CULTURAL_SITE";

/** "대구 수성구". 주소 둘째 낱말이 시·군·구일 때만 붙인다. */
function region(place: Place): string {
  if (!place.regionName) return "미확인";
  const second = place.addr1?.trim().split(/\s+/)[1];
  return second && /[시군구]$/.test(second) ? `${place.regionName} ${second}` : place.regionName;
}

function when(place: Place): string {
  if (always(place.kind)) return "상시";
  if (place.scheduleConflict) return "불일치";
  return period(place.startDate, place.endDate) ?? "미확인";
}

function fee(place: Place): string {
  if (place.feeConflict) return "불일치";
  if (place.feeStatus === "FREE") return "무료";
  if (place.feeStatus === "PAID") return place.feeAmount === null ? "유료" : `${n(place.feeAmount)}원`;
  return "미확인";
}

function Status({ status }: { status: Place["status"] }) {
  if (status === "HIDDEN") return <Chip tone="blue">숨김</Chip>;
  if (status === "ENDED") return <Chip>종료</Chip>;
  return status === "VISIBLE" ? "노출" : "미노출";
}

/** 종료 공고의 상태: 숨김, 저절로 숨을 날, 또는 숨기지 않기로 정한 것. */
const endedStatus = (place: Place) => (place.hiddenBy ? <Chip tone="blue">숨김</Chip> : place.hidesOn ? `${date(place.hidesOn)} 숨김` : "계속 노출");

/** 사람이 봐야 하는 까닭. 없으면 null. */
function checks(place: Place) {
  const names = [place.addressConflict && "주소", place.feeConflict && "요금", place.scheduleConflict && "일정", place.kind === null && place.hiddenBy !== "RENTAL" && "분류"].filter((name) => name !== false);
  return names.length === 0 ? null : (
    <span className={styles.chips}>
      {names.map((name) => <Chip key={name} tone="check">{name}</Chip>)}
    </span>
  );
}

const faint = (text: string) => (text === "미확인" ? <Sub>{text}</Sub> : text);

const VIEWS = [
  ["all", "전체", "total"], ["visible", "노출", "visible"], ["ended", "종료", "ended"],
  ["hidden", "숨김", "hidden"], ["conflict", "불일치", "conflict"], ["unclassified", "미분류", "unclassified"],
] as const;

const ENDED_VIEWS = [["ended-all", "전체", "endedAll"], ["ended-hidden", "숨김", "endedHidden"], ["ended-waiting", "숨김 예정", "endedWaiting"]] as const;

const options = (first: string, names: [string, string][]): [string, string][] => [["", first], ...names];

export async function PlaceList({ params, ended = false }: { params: Params; ended?: boolean }) {
  const path = ended ? "/admin/ended" : "/admin/places";
  const views = ended ? ENDED_VIEWS : VIEWS;
  const view = views.find(([code]) => code === one(params, "view"))?.[0] ?? views[0][0];
  const sort = one(params, "sort");
  const kept = { q: one(params, "q").slice(0, 50), kind: one(params, "kind"), region: one(params, "region"), source: one(params, "source"), sort };
  const page = pageOf(params);
  const [data, regions] = await Promise.all([
    readAdmin<Places>(link("/places", { ...kept, view, sort: sort || (ended ? "ended" : "recent"), page })),
    readAdmin<{ code: string; name: string }[]>("/regions"),
  ]);
  if (!data) return <Failed />;
  const tab = view === views[0][0] ? "" : view;
  // 숨은 것만 고를 수 있다(삭제할 수 있는 것과 같다).
  const pickable = ended && data.items.some((place) => place.hiddenBy);
  const pick = (place: Place) => place.hiddenBy && <input type="checkbox" data-pick value={place.id} className={styles.pick} aria-label={`${place.title ?? "이름 없음"} 선택`} />;
  const filters = (
    <Filters
        action={path}
        q={kept.q}
        placeholder="이름, 주소, 번호 검색"
        hidden={{ view: tab }}
        selects={[
          { name: "kind", label: "종류", value: kept.kind, options: options("종류", Object.entries(KINDS).filter(([code]) => !ended || !always(code as Kind))) },
          { name: "region", label: "지역", value: kept.region, options: options("지역", (regions ?? []).map(({ code, name }) => [code, name])) },
          { name: "source", label: "출처", value: kept.source, options: options("출처", Object.entries(SOURCES).map(([code, { name }]) => [code, name])) },
          { name: "sort", label: "정렬", value: sort, options: ended ? [["", "최근 종료순"], ["ending", "오래된 종료순"], ["name", "이름순"]] : [["", "최근 수집순"], ["name", "이름순"], ["ending", "종료일순"]] },
        ]}
      />
  );
  const list = (
    <Card>
        <Table
          head={1}
          empty="조건에 맞는 공고가 없어요"
          columns={ended
            ? [[pickable ? <input key="all" type="checkbox" data-pick-all className={styles.pick} aria-label="숨김 전체 선택" /> : "번호", 6], ["이름", 39], ["종류", 9], ["지역", 14], ["종료일", 10], ["경과", 9], ["상태", 13]]
            : [["번호", 6], ["이름", 25], ["종류", 9], ["지역", 11], ["기간", 17], ["요금", 8], ["출처", 11], ["상태", 6], ["확인 필요", 7]]}
          rows={data.items.map((place) => {
            const href = `${path}/${place.id}`;
            const name = place.title ?? "이름 없음";
            const kind = place.kind ? KINDS[place.kind] : "-";
            const past = place.endDate ? `${n(daysSince(place.endDate))}일` : "-";
            const need = checks(place);
            const id = <Sub key="id">{place.id}</Sub>;
            const anchor = <Link key="name" href={href}>{name}</Link>;
            return {
              key: place.id,
              cells: ended
                ? [pickable ? pick(place) : id, anchor, kind, region(place), date(place.endDate) ?? "-", past, <span key="status">{endedStatus(place)}</span>]
                : [id, anchor, kind, faint(region(place)), faint(when(place)), faint(fee(place)), <Sub key="source">{place.sources.map((source) => SOURCES[source].short).join(", ")}</Sub>, <Status key="status" status={place.status} />, need],
              line: {
                left: ended && pick(place) ? <label className={styles.pickArea}>{pick(place)}</label> : null,
                title: name,
                sub: ended ? `${kind} · ${date(place.endDate) ?? "-"} 종료 · ${past} 지남` : [place.kind && kind, region(place), when(place)].filter(Boolean).join(" · "),
                right: ended ? (place.hiddenBy ? endedStatus(place) : null) : need ?? (place.status === "VISIBLE" ? null : <Status status={place.status} />),
                href,
              },
            };
          })}
        />
      </Card>
  );
  return (
    <>
      <Title actions={ended && <span className={styles.note}>종료 6개월 뒤 자동 숨김</span>}>{ended ? "종료 공고" : "수집 공고"}</Title>
      <Message done={one(params, "done")} count={one(params, "n")} />
      <Tabs items={views.map(([code, name, count]) => ({ name, count: data.counts[count], href: link(path, { ...kept, view: code === views[0][0] ? "" : code }), on: code === view }))} />
      {pickable ? <Bulk key={data.items.map((place) => place.id).join()} filters={filters}>{list}</Bulk> : <>{filters}{list}</>}
      <Pager page={data.page} size={data.pageSize} total={data.total} href={(to) => link(path, { ...kept, view: tab, page: to })} />
    </>
  );
}

export async function PlaceView({ id, query, ended = false }: { id: string; query: Params; ended?: boolean }) {
  if (!/^\d{1,18}$/.test(id)) notFound();
  const data = await readAdmin<{ place: Place; values: Value[]; recollect: { source: Source; calls: number; left: number }[] }>(`/places/${id}`);
  if (!data) return <Failed />;
  const { place, values, recollect } = data;
  const list = ended ? "/admin/ended" : "/admin/places";
  const back = `${list}/${place.id}`;
  // 원천이 비표출로 돌린 것은 앱 상세에서 열 수 있고, 나머지 숨긴 것은 앱에서 없는 곳이다.
  const open = place.kind && (!place.hiddenBy || place.hiddenBy === "SOURCE");
  const address = ({ addr1, addr2 }: Value) => [addr1, addr2].filter(Boolean).join(" ") || null;
  const rows: { name: string; values: (string | null)[]; conflict?: boolean }[] = [
    { name: "이름", values: values.map((value) => value.title) },
    { name: "주소", values: values.map(address), conflict: place.addressConflict },
    { name: "기간", values: values.map((value) => period(value.startDate, value.endDate)), conflict: place.scheduleConflict },
    { name: "요금", values: values.map((value) => value.feeText), conflict: place.feeConflict },
    { name: "전화", values: values.map((value) => value.tel) },
    { name: "출처 수정일", values: values.map((value) => date(value.sourceModified)) },
    { name: "목록 수집", values: values.map((value) => value.listFetchedAt && time(value.listFetchedAt)) },
    { name: "상세 수집", values: values.map((value) => value.detailFetchedAt && time(value.detailFetchedAt)) },
  ];
  const need = checks(place);
  return (
    <>
      <Title
        back={list}
        chip={place.status === "VISIBLE" ? <Chip tone="good">노출</Chip> : <Status status={place.status} />}
        actions={
          <>
            {open && (
              <a href={`/places/${place.id}`} target="_blank" rel="noopener" className={styles.button}>
                <Icon name="open" size={16} />
                앱에서 보기
              </a>
            )}
            {place.hiddenBy !== "SOURCE" && place.hiddenBy !== "RENTAL" && (
              <ActionButton action={place.hiddenBy ? "show" : "hide"} ids={[place.id]} back={back}>{place.hiddenBy ? "노출로 변경" : "숨기기"}</ActionButton>
            )}
            {place.ended && place.hiddenBy && <ActionButton action="delete" ids={[place.id]} back="/admin/ended" primary>삭제</ActionButton>}
            {!place.ended && recollect.length > 0 && recollect.every(({ calls, left }) => left >= calls) && (
              <ActionButton action="recollect" ids={[place.id]} back={back} busyText="재수집 중" primary><Icon name="sync" size={16} />재수집</ActionButton>
            )}
          </>
        }
      >
        {place.title ?? "이름 없음"}
      </Title>
      <Message done={one(query, "done")} count="" />
      <Info
        items={[
          ["번호", place.id],
          ["종류", place.kind ? KINDS[place.kind] : "미분류"],
          ["지역", region(place)],
          ["기간", when(place)],
          ["요금", fee(place)],
          ...(place.status === "ENDED" && place.endDate ? [["경과", `${n(daysSince(place.endDate))}일`] as [string, string]] : []),
          ...(place.hiddenBy === "SOURCE" ? [["숨김 사유", "출처에서 비공개"] as [string, string]] : []),
          ...(place.hiddenBy === "ADMIN" ? [["숨김 사유", "관리자 숨김"] as [string, string]] : []),
          ...(place.hiddenBy === "RENTAL" ? [["숨김 사유", "대관 모집 공고"] as [string, string]] : []),
          ...(place.hiddenOn ? [["숨김일", date(place.hiddenOn)] as [string, string | null]] : []),
          ...(place.ended && !place.hiddenBy && place.hidesOn ? [["숨김 예정일", date(place.hidesOn)] as [string, string | null]] : []),
          ...(need ? [["확인 필요", need] as [string, typeof need]] : []),
        ]}
      />
      <Card title="출처별 데이터">
        <table className={`${styles.table} ${styles.hasLines}`}>
          <thead>
            <tr>
              <th scope="col" style={{ width: "13%" }}>항목</th>
              {values.map((value, i) => <th key={i} scope="col">{SOURCES[value.source].name}</th>)}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.name}>
                <th scope="row"><Sub>{row.name}</Sub></th>
                {row.values.map((value, i) => <td key={i} className={row.conflict ? styles.warn : undefined}>{value ?? <Sub>-</Sub>}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
        <div className={styles.lines}>
          {rows.map((row) => {
            const same = new Set(row.values).size === 1;
            return (
              <div key={row.name} className={styles.compare}>
                <div className={styles.compareName}>{row.name}{row.conflict && <Chip tone="check">불일치</Chip>}</div>
                {(same ? row.values.slice(0, 1) : row.values).map((value, i) => (
                  <div key={i} className={styles.compareRow}>
                    <span>{same && values.length > 1 ? "전체" : SOURCES[values[i].source].short}</span>
                    <span>{value ?? "-"}</span>
                  </div>
                ))}
              </div>
            );
          })}
        </div>
      </Card>
      {!place.ended && (
        <p className={`${styles.note} ${styles.under}`}>
          {recollect.length > 0
            ? `재수집하면 상세 정보를 다시 불러와요. ${recollect.map(({ source, calls, left }) => `${SOURCES[source].name} 호출 ${calls}회 사용(${n(left)}회 남음)`).join(", ")}`
            : "표준데이터는 개별 재수집을 지원하지 않아요."}
        </p>
      )}
    </>
  );
}
