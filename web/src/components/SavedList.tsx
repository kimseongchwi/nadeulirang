"use client";

import Link from "next/link";
import { useRef, useState, useSyncExternalStore } from "react";
import { daysBetween, isLongRun, seoulToday } from "@/lib/dates";
import { readSavedState, removeSaved, subscribeSaved, type SavedPlace, type SavedState } from "@/lib/saved";
import { PlaceCard, PlaceCardSkeleton, PlaceList } from "./PlaceCard";
import { useSaved } from "./SaveButton";
import { scenePicks, Spot } from "./Scene";
import styles from "./SavedList.module.css";

/*
 * 북마크 화면(새 시안 '북마크', '북마크 없음', '북마크 지우기 확인').
 *
 * 흐름: 이 기기에 저장해 둔 카드 값(lib/saved.ts)을 읽는다 → 오늘(서울 날짜)과 견주어 마감 임박·진행 중·상시 운영·종료로 나눈다
 *       → 다른 목록과 같은 줄(PlaceCard)로 그린다. 서버에는 묻지 않는다. 저장할 때의 값이라 바뀌었을 수 있고, 상세를 열면 새 값으로 고쳐진다.
 * 모양: 제목 옆 곳 수와 '모두 지우기', 나눠 보기 칩(빈 구간의 칩은 숨김), 구간마다 한 카드 안의 줄 목록, 아래에 어디에 저장되는지(이 브라우저만, 계정에 연동) 안내.
 *       종료된 곳은 흐리게 보이고 'N곳 지우기'가 있다.
 * 선택: 마감 임박은 이미 시작했고 일주일 안에 끝나는 곳이다(홈의 알림 한 줄과 같은 기준). 아직 시작하지 않은 곳은 진행 중 구간에 함께 둔다.
 *       날짜가 있는 구간은 끝나는 날이 빠른 순(날짜를 모르는 것은 뒤), 상시 운영은 이름순이다.
 *       책갈피를 눌러 한 곳을 빼면 줄이 바로 사라진다. 되돌리기는 SaveButton이 띄우는 알림에 있다.
 *       모두 지우기·종료된 곳 지우기는 되돌릴 수 없어서 같은 확인 창(<dialog>)으로 한 번 묻는다.
 *       서버에서 그릴 때는 북마크를 모르므로 제목과 줄 모양 자리만 그린다.
 */

type Group = "all" | "soon" | "dated" | "always" | "ended";

const GROUP_NAMES: Record<Exclude<Group, "all">, string> = {
  soon: "마감 임박",
  dated: "진행 중",
  always: "상시 운영",
  ended: "종료",
};

/** 마감 임박으로 보는 날 수(오늘 포함 일주일 안). */
const SOON_DAYS = 7;

function byEnd(a: SavedPlace, b: SavedPlace): number {
  const x = a.card.endDate ?? "9999-12-31";
  const y = b.card.endDate ?? "9999-12-31";
  return x === y ? byTitle(a, b) : x < y ? -1 : 1;
}

function byTitle(a: SavedPlace, b: SavedPlace): number {
  return (a.card.title ?? "").localeCompare(b.card.title ?? "", "ko");
}

/** 북마크가 어디에 저장되는지. 로그인하지 않았으면 로그인하면 연동된다고 알린다. */
function Where({ state, empty = false }: { state: SavedState; empty?: boolean }) {
  if (state === "synced") return <p className={styles.footer}>로그인한 모든 기기에서 같은 북마크를 볼 수 있어요.</p>;
  return (
    <p className={styles.footer}>
      {state === "expired"
        ? "로그인이 끝나 다른 기기와 연동되지 않고 있어요."
        : empty
          ? "다른 기기에서 담아 둔 북마크가 있나요?"
          : "북마크는 지금 쓰는 브라우저에만 저장돼요. 로그인하면 어느 기기에서나 볼 수 있어요."}{" "}
      <Link href="/more/login">{state === "expired" ? "다시 로그인하기" : "로그인하기"}</Link>
    </p>
  );
}

export function SavedList() {
  const saved = useSaved();
  const state = useSyncExternalStore<SavedState>(subscribeSaved, readSavedState, () => "guest");
  const [group, setGroup] = useState<Group>("all");
  const [confirm, setConfirm] = useState<"all" | "ended">("all");
  const dialog = useRef<HTMLDialogElement>(null);

  if (saved === null) {
    return (
      <>
        <header className={styles.head}>
          <h1 className={`${styles.title} title-font`}>북마크</h1>
        </header>
        <div className={styles.list}>
          <PlaceList busy>
            <PlaceCardSkeleton />
            <PlaceCardSkeleton />
            <PlaceCardSkeleton />
          </PlaceList>
        </div>
      </>
    );
  }

  if (saved.length === 0) {
    return (
      <>
        <header className={styles.head}>
          <h1 className={`${styles.title} title-font`}>북마크</h1>
        </header>
        <div className={styles.empty}>
          <Spot kind="empty" />
          <h2 className={`${styles.emptyTitle} title-font`}>아직 북마크한 곳이 없어요</h2>
          <Link href="/" className={`${styles.primaryButton} title-font`}>
            가볼 만한 곳 보기
          </Link>
          <Where state={state} empty />
        </div>
      </>
    );
  }

  const today = seoulToday();
  const permanent = (item: SavedPlace) => item.card.kind === "MUSEUM" || item.card.kind === "CULTURAL_SITE";
  const ended = (item: SavedPlace) => !permanent(item) && item.card.endDate !== null && item.card.endDate < today;
  const soon = (item: SavedPlace) =>
    !permanent(item) &&
    !ended(item) &&
    item.card.endDate !== null &&
    item.card.startDate !== null &&
    item.card.startDate <= today &&
    !isLongRun(item.card.startDate, item.card.endDate) &&
    daysBetween(today, item.card.endDate) <= SOON_DAYS;
  const groups: Record<Exclude<Group, "all">, SavedPlace[]> = {
    soon: saved.filter(soon).sort(byEnd),
    dated: saved.filter((item) => !permanent(item) && !ended(item) && !soon(item)).sort(byEnd),
    always: saved.filter(permanent).sort(byTitle),
    ended: saved.filter(ended).sort(byEnd),
  };
  // 고른 칩의 구간이 비면(지운 뒤) 전체로 본다.
  const shown: Group = group !== "all" && groups[group].length === 0 ? "all" : group;
  // 진행 중 구간에 아직 시작하지 않은 곳이 섞여 있으면 이름에 함께 적는다.
  const hasUpcoming = groups.dated.some((item) => item.card.startDate !== null && item.card.startDate > today);
  const nameOf = (g: Exclude<Group, "all">) => (g === "dated" && hasUpcoming ? "진행 중·시작 전" : GROUP_NAMES[g]);

  function ask(kind: "all" | "ended") {
    setConfirm(kind);
    dialog.current?.showModal();
  }

  function remove() {
    const ids = (confirm === "all" ? saved ?? [] : groups.ended).map((item) => item.card.id);
    removeSaved(ids);
    dialog.current?.close();
  }

  const confirmCount = confirm === "all" ? saved.length : groups.ended.length;

  return (
    <>
      <header className={styles.head}>
        <div className={styles.titleRow}>
          <h1 className={`${styles.title} title-font`}>
            북마크 <span className={styles.count}>{saved.length.toLocaleString("ko-KR")}곳</span>
          </h1>
          <button type="button" className={styles.danger} onClick={() => ask("all")}>
            모두 지우기
          </button>
        </div>
        <div className={styles.chips} role="group" aria-label="북마크 나눠 보기">
          {(["all", "soon", "dated", "always", "ended"] as Group[])
            .filter((g) => g === "all" || groups[g].length > 0)
            .map((g) => (
              <button
                key={g}
                type="button"
                aria-pressed={shown === g}
                className={shown === g ? styles.chipOn : styles.chip}
                onClick={() => setGroup(g)}
              >
                {g === "all" ? "전체" : nameOf(g)}
              </button>
            ))}
        </div>
      </header>

      <div className={styles.list}>
        {(["soon", "dated", "always", "ended"] as const)
          .filter((g) => (shown === "all" || shown === g) && groups[g].length > 0)
          .map((g) => (
            <section key={g} className={styles.section}>
              <div className={styles.sectionHead}>
                <h2 className={styles.sectionTitle}>{nameOf(g)}</h2>
                {g === "ended" ? (
                  <button type="button" className={styles.danger} onClick={() => ask("ended")}>
                    {groups.ended.length}곳 지우기
                  </button>
                ) : (
                  <span className={styles.sectionCount}>
                    {g === "soon" && "일주일 안에 끝나요 · "}
                    {groups[g].length}곳
                  </span>
                )}
              </div>
              <PlaceList>
                {groups[g].map((item, i) => (
                  <PlaceCard key={item.card.id} card={item.card} today={today} pick={scenePicks(groups[g].map((each) => each.card)).picks[i]} />
                ))}
              </PlaceList>
            </section>
          ))}

        <Where state={state} />
      </div>

      <dialog
        ref={dialog}
        className={styles.dialog}
        role="alertdialog"
        aria-labelledby="saved-confirm-title"
        onClick={(event) => event.target === event.currentTarget && dialog.current?.close()}
      >
        <div className={styles.dialogBody}>
          <h2 id="saved-confirm-title" className={`${styles.dialogTitle} title-font`}>
            {confirm === "all" ? `북마크 ${confirmCount}곳을 모두 지울까요?` : `종료된 ${confirmCount}곳을 지울까요?`}
          </h2>
          <p className={styles.dialogText}>{state !== "guest" && "로그인한 다른 기기에서도 지워져요. "}지우면 되돌릴 수 없어요. 다시 보려면 검색해서 북마크해 주세요.</p>
          <div className={styles.dialogButtons}>
            <button type="button" className={styles.cancel} onClick={() => dialog.current?.close()} autoFocus>
              취소
            </button>
            <button type="button" className={styles.remove} onClick={remove}>
              {confirm === "all" ? "모두 지우기" : "지우기"}
            </button>
          </div>
        </div>
      </dialog>
    </>
  );
}
