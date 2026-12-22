"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { daysBetween, remainingBadge, seoulToday, shortDate } from "@/lib/dates";
import { removeSaved, type SavedPlace } from "@/lib/saved";
import { KIND_ICONS, KIND_NAMES, feeTail, kindStyle, whereText } from "./PlaceCard";
import { SaveButton, useSaved } from "./SaveButton";
import { Bone } from "./Skeleton";
import styles from "./SavedList.module.css";

/*
 * 북마크 화면(목업 최종판 '북마크', '북마크 없음', '북마크 지우기 확인').
 *
 * 흐름: 이 기기에 저장해 둔 카드 값(lib/saved.ts)을 읽는다 → 오늘(서울 날짜)과 견주어 기간 한정·상시 운영·종료로 나눈다
 *       → 작은 줄 목록으로 그린다. 서버에는 묻지 않는다. 저장할 때의 값이라 바뀌었을 수 있고, 상세를 열면 새 값으로 고쳐진다.
 * 모양: 제목 옆 곳 수와 '모두 지우기', 나눠 보기 칩(전체·기간 한정·상시 운영·종료), 일주일 안에 끝나는 곳 알림 한 줄,
 *       구간마다 한 카드 안의 줄 목록, 아래에 '이 기기에만 저장' 안내. 종료된 곳은 흐리게 보이고 'N곳 지우기'가 있다.
 * 선택: 기간 한정은 끝나는 날이 빠른 순(날짜를 모르는 것은 뒤), 상시 운영은 이름순이다.
 *       책갈피를 눌러 한 곳을 빼면 줄이 바로 사라진다. 되돌리기는 SaveButton이 띄우는 알림에 있다.
 *       모두 지우기·종료된 곳 지우기는 되돌릴 수 없어서 같은 확인 창(<dialog>)으로 한 번 묻는다.
 *       곧 끝남 알림은 이 화면을 열었을 때만 보인다(푸시 알림은 없다).
 *       서버에서 그릴 때는 북마크를 모르므로 제목과 줄 모양 자리만 그린다.
 */

type Group = "all" | "dated" | "always" | "ended";

const GROUP_NAMES: Record<Exclude<Group, "all">, string> = {
  dated: "기간 한정",
  always: "상시 운영",
  ended: "종료",
};

/** 곧 끝남 알림을 띄우는 날 수(오늘 포함 일주일). */
const SOON_DAYS = 7;

function byEnd(a: SavedPlace, b: SavedPlace): number {
  const x = a.card.endDate ?? "9999-12-31";
  const y = b.card.endDate ?? "9999-12-31";
  return x === y ? byTitle(a, b) : x < y ? -1 : 1;
}

function byTitle(a: SavedPlace, b: SavedPlace): number {
  return (a.card.title ?? "").localeCompare(b.card.title ?? "", "ko");
}

export function SavedList() {
  const saved = useSaved();
  const [group, setGroup] = useState<Group>("all");
  const [confirm, setConfirm] = useState<"all" | "ended">("all");
  const dialog = useRef<HTMLDialogElement>(null);

  if (saved === null) {
    return (
      <>
        <header className={styles.head}>
          <h1 className={styles.title}>북마크</h1>
        </header>
        <div className={styles.list} aria-busy="true">
          <div className={styles.rows}>
            {[0, 1, 2].map((i) => (
              <div key={i} className={styles.row}>
                <Bone w={72} h={72} r={10} />
                <div className={styles.body} style={{ gap: 6 }}>
                  <Bone w={44} h={12} />
                  <Bone w="75%" h={16} />
                  <Bone w="55%" h={13} />
                </div>
              </div>
            ))}
          </div>
        </div>
      </>
    );
  }

  if (saved.length === 0) {
    return (
      <>
        <header className={styles.head}>
          <h1 className={styles.title}>북마크</h1>
        </header>
        <div className={styles.empty}>
          <span className={styles.emptyIcon}>
            <svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinejoin="round" aria-hidden="true">
              <path d="M6 4h12v17l-6-4-6 4z" />
            </svg>
          </span>
          <h2 className={styles.emptyTitle}>아직 북마크한 곳이 없어요</h2>
          <p className={styles.emptyText}>
            가고 싶은 곳에서 책갈피를 눌러 두면
            <br />
            여기에 모여요. 곧 끝나는 곳은 맨 위에 보여 드려요.
          </p>
          <div className={styles.emptyButtons}>
            <Link href="/search" className={styles.primaryButton}>
              검색하러 가기
            </Link>
            <Link href="/" className={styles.secondaryButton}>
              가볼 만한 곳 보기
            </Link>
          </div>
          <p className={styles.emptyNote}>북마크는 로그인 없이 이 기기에만 저장돼요.</p>
        </div>
      </>
    );
  }

  const today = seoulToday();
  const permanent = (item: SavedPlace) => item.card.kind === "MUSEUM" || item.card.kind === "CULTURAL_SITE";
  const ended = (item: SavedPlace) => !permanent(item) && item.card.endDate !== null && item.card.endDate < today;
  const groups: Record<Exclude<Group, "all">, SavedPlace[]> = {
    dated: saved.filter((item) => !permanent(item) && !ended(item)).sort(byEnd),
    always: saved.filter(permanent).sort(byTitle),
    ended: saved.filter(ended).sort(byEnd),
  };
  // 고른 칩의 구간이 비면(지운 뒤) 전체로 본다.
  const shown: Group = group !== "all" && groups[group].length === 0 ? "all" : group;
  const endingSoon = groups.dated.find(
    (item) => item.card.endDate !== null && item.card.startDate !== null && item.card.startDate <= today && daysBetween(today, item.card.endDate) < SOON_DAYS,
  );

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
          <h1 className={styles.title}>
            북마크 <span className={styles.count}>{saved.length.toLocaleString("ko-KR")}곳</span>
          </h1>
          <button type="button" className={styles.danger} onClick={() => ask("all")}>
            모두 지우기
          </button>
        </div>
        <div className={styles.chips} role="group" aria-label="북마크 나눠 보기">
          {(["all", "dated", "always", "ended"] as Group[])
            .filter((g) => g === "all" || groups[g].length > 0)
            .map((g) => (
              <button
                key={g}
                type="button"
                aria-pressed={shown === g}
                className={shown === g ? styles.chipOn : styles.chip}
                onClick={() => setGroup(g)}
              >
                {g === "all" ? "전체" : GROUP_NAMES[g]}
              </button>
            ))}
        </div>
      </header>

      <div className={styles.list}>
        {endingSoon?.card.endDate && (shown === "all" || shown === "dated") && (
          <p className={styles.alert}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3 2" />
            </svg>
            <span>
              <b>{endingSoon.card.title ?? "이름 미확인"}</b>,{" "}
              {endingSoon.card.endDate === today ? "오늘 끝나요." : `${daysBetween(today, endingSoon.card.endDate)}일 뒤 끝나요.`}
            </span>
          </p>
        )}

        {(["dated", "always", "ended"] as const)
          .filter((g) => (shown === "all" || shown === g) && groups[g].length > 0)
          .map((g) => (
            <section key={g} className={styles.section}>
              <div className={styles.sectionHead}>
                <h2 className={styles.sectionTitle}>{GROUP_NAMES[g]}</h2>
                {g === "ended" ? (
                  <button type="button" className={styles.danger} onClick={() => ask("ended")}>
                    {groups.ended.length}곳 지우기
                  </button>
                ) : (
                  <span className={styles.sectionCount}>{groups[g].length}곳</span>
                )}
              </div>
              <div className={g === "ended" ? `${styles.rows} ${styles.faded}` : styles.rows}>
                {groups[g].map((item) => (
                  <SavedRow key={item.card.id} item={item} today={today} ended={g === "ended"} />
                ))}
              </div>
            </section>
          ))}

        <p className={styles.footer}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 11v5M12 8h.01" />
          </svg>
          북마크는 로그인 없이 이 기기에만 저장돼요. 앱 데이터를 지우면 함께 사라져요.
        </p>
      </div>

      <dialog
        ref={dialog}
        className={styles.dialog}
        role="alertdialog"
        aria-labelledby="saved-confirm-title"
        onClick={(event) => event.target === event.currentTarget && dialog.current?.close()}
      >
        <div className={styles.dialogBody}>
          <h2 id="saved-confirm-title" className={styles.dialogTitle}>
            {confirm === "all" ? `북마크 ${confirmCount}곳을 모두 지울까요?` : `종료된 ${confirmCount}곳을 지울까요?`}
          </h2>
          <p className={styles.dialogText}>지운 북마크는 되돌릴 수 없어요. 다시 보려면 검색해서 북마크해 주세요.</p>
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

/** 작은 줄 하나(목업 최종판: 사진 칸 72px, 이름, 한 줄 설명, 북마크 버튼). */
function SavedRow({ item, today, ended }: { item: SavedPlace; today: string; ended: boolean }) {
  const { card } = item;
  const badge = ended ? null : remainingBadge(card.startDate, card.endDate, today);
  const where = whereText(card);
  const line =
    card.kind === "MUSEUM" || card.kind === "CULTURAL_SITE"
      ? `${where}${feeTail(card)}`
      : card.endDate
        ? `${shortDate(card.endDate)}까지 · ${where}`
        : `일정 미확인 · ${where}`;
  return (
    <div className={styles.row} style={kindStyle(card.kind)}>
      <div className={styles.thumb}>
        {card.imageUrl ? (
          // eslint-disable-next-line @next/next/no-img-element -- 사진을 저장·편집하지 않으려고 원천 주소를 그대로 쓴다
          <img src={card.imageUrl} alt="" loading="lazy" referrerPolicy="no-referrer" />
        ) : (
          <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d={KIND_ICONS[card.kind]} />
          </svg>
        )}
      </div>
      <div className={styles.body}>
        <div className={styles.tags}>
          <span className={styles.kind}>{KIND_NAMES[card.kind]}</span>
          {badge && <span className={styles.badge}>{badge}</span>}
          {ended && <span className={styles.ended}>종료</span>}
        </div>
        <Link href={`/places/${card.id}`} className={styles.name}>
          {card.title ?? "이름 미확인"}
        </Link>
        <p className={styles.line}>{line}</p>
      </div>
      <SaveButton card={card} />
    </div>
  );
}
