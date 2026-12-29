import type { Card } from "./api";
import { readLoginDevice } from "./login-device";
import { applySynced, pendingChanges, savedExpired, type SyncedItem } from "./saved";

/*
 * 로그인한 사람의 북마크를 계정과 맞춘다. 로그인하지 않았으면 아무것도 보내지 않는다.
 *
 * 문제: 북마크는 기기(localStorage)에 있다. 로그인하면 어느 기기에서든 같은 북마크여야 하고, 신호가 약해 보내지 못해도 누른 것이 사라지면 안 된다.
 * 흐름: 누르면 기기에 먼저 저장하고 '아직 보내지 않은 변경'에 적는다(lib/saved.ts) → 변경만 서버로 보낸다 → 계정의 북마크 전체를 받아 기기의 것과 바꾼다.
 *       처음 로그인한 기기는 그때까지 담은 것을 모두 더함으로 보내 계정에 합친다.
 * 선택: 화면은 지금처럼 기기의 값만 보고 그린다. 그래서 누르면 바로 바뀌고, 보내지 못한 것은 다음에 화면을 열 때 다시 보낸다.
 *       한 번에 하나만 보낸다. 보내는 동안 또 바뀌면 끝난 뒤 한 번 더 보낸다.
 */

export type SyncResult = "ok" | "out" | "error";

let running: Promise<SyncResult> | null = null;

/** 맞춘다. 로그인이 끝났으면 "out", 보내지 못했으면 "error"다. */
export function syncSaved(): Promise<SyncResult> {
  running ??= loop().finally(() => {
    running = null;
  });
  return running;
}

async function loop(): Promise<SyncResult> {
  for (;;) {
    const sent = pendingChanges();
    let answer: { account: number; items: { savedAt: string; card: Card }[] };
    try {
      const res = await fetch("/admin/bookmarks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ owner: sent.owner, changes: Object.entries(sent.changes).map(([id, savedAt]) => ({ id: Number(id), savedAt })) }),
        signal: AbortSignal.timeout(15_000),
      });
      if (res.status === 401) {
        savedExpired();
        return "out";
      }
      if (!res.ok) return "error";
      answer = await res.json();
    } catch {
      return "error";
    }
    const items: SyncedItem[] = answer.items;
    if (!applySynced(sent, answer.account, items)) return "ok";
  }
}

/** 로그인한 적이 있는 기기에서만 맞춘다. */
export function syncIfLoggedIn(): void {
  if (readLoginDevice()) void syncSaved();
}
