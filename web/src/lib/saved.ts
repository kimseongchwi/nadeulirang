import type { Card } from "./api";

/*
 * 저장한 곳(기획서 2장, 목업 '저장'). 브라우저에서만 쓴다.
 *
 * 문제: 로그인 없이 이 기기에만 두고 서버로 보내지 않는다(2026-12-11 결정). 그런데 저장 화면을 그리려면 이름·날짜 같은 카드 값이 있어야 한다.
 *       번호만 두고 서버에 물으면 어떤 곳을 저장했는지가 서버로 간다.
 * 흐름: 저장할 때 그때의 카드 값을 함께 localStorage("saved")에 둔다 → 저장 화면은 서버에 묻지 않고 그 값으로 그린다
 *       → 상세를 열면 새로 받은 카드 값으로 저장해 둔 값을 고친다(refreshSaved).
 * 선택: 거리(distanceMeters)는 그때의 위치에서 잰 값이라 저장하지 않는다. 오래됨(stale)도 저장할 때의 판단이라 저장 화면에서는 쓰지 않는다.
 *       읽은 글자가 같으면 같은 배열을 돌려준다(useSyncExternalStore가 같은 값이면 다시 그리지 않는다).
 */

export type SavedPlace = { card: Card; savedAt: string };

const KEY = "saved";

let cachedRaw: string | null | undefined;
let cachedList: SavedPlace[] = [];
const listeners = new Set<() => void>();

function valid(item: unknown): item is SavedPlace {
  const card = (item as SavedPlace | null)?.card;
  return typeof card?.id === "number" && typeof card.kind === "string" && typeof (item as SavedPlace).savedAt === "string";
}

/** 저장한 곳 전체(저장한 순서). localStorage를 못 쓰거나 값이 망가졌으면 빈 목록이다. */
export function readSaved(): SavedPlace[] {
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(KEY);
  } catch {
    raw = null;
  }
  if (raw === cachedRaw) return cachedList;
  cachedRaw = raw;
  try {
    const parsed: unknown = JSON.parse(raw ?? "[]");
    cachedList = Array.isArray(parsed) ? parsed.filter(valid) : [];
  } catch {
    cachedList = [];
  }
  return cachedList;
}

function write(list: SavedPlace[]) {
  try {
    localStorage.setItem(KEY, JSON.stringify(list));
  } catch {
    // 저장 공간이 없거나 막혀 있다. 화면은 바뀌지 않는다.
  }
  listeners.forEach((listener) => listener());
}

export function subscribeSaved(listener: () => void) {
  listeners.add(listener);
  // 다른 창(탭)에서 바꾼 것도 따라간다.
  window.addEventListener("storage", listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", listener);
  };
}

/** 저장할 카드 값. 그때의 위치로 잰 거리와 오래됨 판단은 빼고 둔다. */
function snapshot(card: Card): Card {
  return { ...card, distanceMeters: null, stale: false };
}

/** 저장하거나 뺀다. 뺐으면 그 일을 되돌리는 함수를, 저장했으면 null을 돌려준다. */
export function toggleSaved(card: Card): (() => void) | null {
  const list = readSaved();
  const index = list.findIndex((item) => item.card.id === card.id);
  if (index < 0) {
    write([...list, { card: snapshot(card), savedAt: new Date().toISOString() }]);
    return null;
  }
  const removed = list[index];
  write(list.filter((item) => item !== removed));
  return () => {
    // 저장한 때와 순서까지 그대로 둔다. 그사이 다시 저장했으면 아무것도 하지 않는다.
    const now = readSaved();
    if (now.some((item) => item.card.id === card.id)) return;
    write([...now.slice(0, index), removed, ...now.slice(index)]);
  };
}

/** 상세에서 새로 받은 값으로 저장해 둔 값을 고친다. 저장하지 않은 곳이거나 값이 같으면 아무것도 하지 않는다. */
export function refreshSaved(card: Card): void {
  const list = readSaved();
  const fresh = snapshot(card);
  const index = list.findIndex((item) => item.card.id === card.id);
  if (index < 0 || JSON.stringify(list[index].card) === JSON.stringify(fresh)) return;
  write(list.map((item, i) => (i === index ? { ...item, card: fresh } : item)));
}

/** 끝난 행사를 한 번에 지운다(목업의 '끝난 것 지우기'). */
export function removeSaved(ids: number[]): void {
  write(readSaved().filter((item) => !ids.includes(item.card.id)));
}
