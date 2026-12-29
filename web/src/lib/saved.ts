import type { Card } from "./api";
import { markLoginDevice, readLoginDevice } from "./login-device";

/*
 * 저장한 곳(기획서 2장, 목업 '저장'). 브라우저에서만 쓴다.
 *
 * 문제: 로그인하지 않으면 이 기기에만 두고 서버로 보내지 않는다. 그런데 저장 화면을 그리려면 이름·날짜 같은 카드 값이 있어야 한다.
 *       번호만 두고 서버에 물으면 어떤 곳을 저장했는지가 서버로 간다.
 * 흐름: 저장할 때 그때의 카드 값을 함께 localStorage("saved")에 둔다 → 저장 화면은 서버에 묻지 않고 그 값으로 그린다
 *       → 상세를 열면 새로 받은 카드 값으로 저장해 둔 값을 고친다(refreshSaved).
 * 선택: 거리(distanceMeters)는 그때의 위치에서 잰 값이라 저장하지 않는다. 오래됨(stale)도 저장할 때의 판단이라 저장 화면에서는 쓰지 않는다.
 *       로그인한 기기는 계정과 맞춘다(lib/saved-sync.ts, 2026-12-29 결정). 여기서는 어느 계정과 맞췄는지와 아직 보내지 않은 변경만
 *       localStorage("savedSync")에 적는다. 이 값이 없으면 로그인하지 않고 담은 북마크다.
 *       읽은 글자가 같으면 같은 배열을 돌려준다(useSyncExternalStore가 같은 값이면 다시 그리지 않는다).
 */

export type SavedPlace = { card: Card; savedAt: string };

const KEY = "saved";
const SYNC_KEY = "savedSync";

/** 바뀐 곳. 번호마다 담은 시각이고, 뺐으면 null이다. */
type Changes = Record<string, string | null>;
type Sync = { account: number; pending: Changes };

/** 계정과 맞출 때 보내는 것. owner가 null이면 로그인하지 않고 담은 것이다. */
export type Sent = { owner: number | null; changes: Changes };
export type SyncedItem = { savedAt: string; card: Card };

let cachedRaw: string | null | undefined;
let cachedList: SavedPlace[] = [];
const listeners = new Set<() => void>();
/** 이 화면에서 사용자가 북마크를 바꿨을 때만 부른다. 맞추면서 바뀐 것은 부르지 않는다. */
const changeListeners = new Set<() => void>();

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

function readSync(): Sync | null {
  try {
    const sync = JSON.parse(localStorage.getItem(SYNC_KEY) ?? "null") as Sync | null;
    return typeof sync?.account === "number" && typeof sync.pending === "object" && sync.pending ? sync : null;
  } catch {
    return null;
  }
}

function writeSync(sync: Sync | null) {
  try {
    if (sync) localStorage.setItem(SYNC_KEY, JSON.stringify(sync));
    else localStorage.removeItem(SYNC_KEY);
  } catch {
    // 저장 공간을 못 쓰면 북마크도 저장되지 않는다.
  }
}

/** 사용자가 바꾼 것을 저장한다. 계정과 맞추던 기기면 보낼 변경으로도 적는다. */
function change(list: SavedPlace[], changes: Changes) {
  const sync = readSync();
  if (sync) writeSync({ ...sync, pending: { ...sync.pending, ...changes } });
  write(list);
  changeListeners.forEach((listener) => listener());
}

export function subscribeChanges(listener: () => void) {
  changeListeners.add(listener);
  return () => {
    changeListeners.delete(listener);
  };
}

/** 이 기기의 북마크: 로그인하지 않음, 계정과 맞추는 중, 로그인이 끝나 맞추지 못함. */
export type SavedState = "guest" | "synced" | "expired";

export function readSavedState(): SavedState {
  return !readSync() ? "guest" : readLoginDevice() ? "synced" : "expired";
}

/** 계정에 보낼 변경. 로그인하지 않고 담은 북마크면 모두 더함이다. */
export function pendingChanges(): Sent {
  const sync = readSync();
  if (sync) return { owner: sync.account, changes: sync.pending };
  return { owner: null, changes: Object.fromEntries(readSaved().map((item) => [item.card.id, item.savedAt])) };
}

/**
 * 계정에서 받은 북마크로 바꾼다. 보내는 동안 이 기기에서 또 바꾼 것은 그 위에 얹고 남겨 둔다.
 * @returns 더 보낼 변경이 남았는가
 */
export function applySynced(sent: Sent, account: number, items: SyncedItem[]): boolean {
  // 보내는 동안 로그아웃해서 비웠으면 다시 채우지 않는다.
  if (sent.owner !== null && !readSync()) return false;
  // 다른 계정으로 로그인했으면 앞 계정의 변경은 버린다.
  const keep = sent.owner === null || sent.owner === account;
  const now = pendingChanges().changes;
  const left: Changes = {};
  if (keep) {
    for (const [id, savedAt] of Object.entries(now)) if (sent.changes[id] !== savedAt) left[id] = savedAt;
    // 로그인하지 않고 담은 목록에는 '뺌'이 적혀 있지 않다. 보냈는데 지금 없으면 그사이 뺀 것이다.
    if (sent.owner === null && !readSync()) for (const id of Object.keys(sent.changes)) if (!(id in now)) left[id] = null;
  }
  const here = readSaved();
  const list = items.filter((item) => !(item.card.id in left)).map((item) => ({ card: snapshot(item.card), savedAt: item.savedAt }));
  list.push(...here.filter((item) => typeof left[item.card.id] === "string"));
  writeSync({ account, pending: left });
  write(list);
  return Object.keys(left).length > 0;
}

/** 로그아웃: 보내지 못한 것이 없으면 이 기기에서 지운다(계정에는 남는다). 남았으면 다시 로그인할 때 보내려고 그대로 둔다. */
export function forgetSynced(): void {
  const sync = readSync();
  if (!sync || Object.keys(sync.pending).length > 0) return;
  writeSync(null);
  write([]);
}

/** 로그인이 끝난 것을 알았다. 북마크는 그대로 두고 화면의 안내만 다시 그린다. */
export function savedExpired(): void {
  markLoginDevice(false);
  listeners.forEach((listener) => listener());
}

/** 탈퇴: 계정의 북마크는 지워졌다. 이 기기의 것은 로그인하지 않고 담은 북마크로 남긴다. */
export function detachSaved(): void {
  writeSync(null);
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
    const savedAt = new Date().toISOString();
    change([...list, { card: snapshot(card), savedAt }], { [card.id]: savedAt });
    return null;
  }
  const removed = list[index];
  change(list.filter((item) => item !== removed), { [card.id]: null });
  return () => {
    // 저장한 때와 순서까지 그대로 둔다. 그사이 다시 저장했으면 아무것도 하지 않는다.
    const now = readSaved();
    if (now.some((item) => item.card.id === card.id)) return;
    change([...now.slice(0, index), removed, ...now.slice(index)], { [card.id]: removed.savedAt });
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
  change(
    readSaved().filter((item) => !ids.includes(item.card.id)),
    Object.fromEntries(ids.map((id) => [id, null])),
  );
}
