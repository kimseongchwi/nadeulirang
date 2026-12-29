/*
 * 내 위치(기획서 2장 '내 주변', 2026-12-16·2026-12-20 결정). 브라우저에서만 쓴다.
 *
 * 문제: 위치는 민감한 값이다. 권한은 '내 주변'을 처음 누를 때 묻고, 약 100m로 뭉개 거리 계산에만 쓰며, 저장하지 않는다.
 * 흐름: locate() → 동의한 적이 없으면 멈추고 'consent'로 알린다(화면이 동의 카드를 보인다) → 동의하면(agreeLocation) 브라우저의 navigator.geolocation이 위치를 준다(처음이면 브라우저가 허용을 묻는다)
 *       → 소수 셋째 자리(약 100m)로 뭉갠 "위도,경도"만 이 파일의 변수에 둔다 → 부품은 useLocation()으로 읽는다.
 * 선택: 기기(localStorage)에도, 주소에도 남기지 않는다. 창을 닫으면 사라지고, 새로 열면 다시 얻는다(이미 허용했으면 묻지 않는다).
 *       기기에 남기는 것은 위치가 아니라 동의한 날짜뿐이다("locationConsent"). 철회하면(withdrawLocation) 지우고 알고 있던 위치도 버린다.
 *       브라우저의 허용 창은 무엇에 쓰는지 알려 주지 않아, 그 앞에서 우리 동의를 따로 받는다(2026-12-29 결정).
 *       5분 안에 얻은 위치는 다시 쓴다. 우리나라 밖이면 서버가 받지 않으므로 'outside'로 알린다.
 */

export type Located =
  | { status: "idle" }
  /** 위치를 쓰는 데 아직 동의하지 않았다. */
  | { status: "consent" }
  | { status: "asking" }
  | { status: "ok"; near: string; at: number }
  /** 위치 권한을 막았다. */
  | { status: "denied" }
  /** 위치를 찾지 못했다(시간 초과·신호 없음). 다시 해 볼 수 있다. */
  | { status: "unavailable" }
  /** 우리나라 밖이다. */
  | { status: "outside" }
  /** 이 브라우저에는 위치 기능이 없다. */
  | { status: "unsupported" };

const IDLE: Located = { status: "idle" };
const FRESH_MS = 5 * 60 * 1000;

let current: Located = IDLE;
const listeners = new Set<() => void>();

function set(next: Located) {
  current = next;
  listeners.forEach((listener) => listener());
}

export function subscribeLocation(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function readLocation(): Located {
  return current;
}

export function serverLocation(): Located {
  return IDLE;
}

const CONSENT_KEY = "locationConsent";
/** 기기에 적지 못하는 브라우저에서는 이 창에서만 기억한다. */
let agreedHere = false;

export function hasLocationConsent(): boolean {
  try {
    return agreedHere || localStorage.getItem(CONSENT_KEY) !== null;
  } catch {
    return agreedHere;
  }
}

/** 동의하고 바로 위치를 얻는다(이때 브라우저가 허용을 묻는다). */
export function agreeLocation(): void {
  agreedHere = true;
  try {
    localStorage.setItem(CONSENT_KEY, new Date().toISOString());
  } catch {
    // 적지 못해도 이 창에서는 쓸 수 있다.
  }
  locate(true);
}

/** 동의를 철회한다. 다음에 내 주변을 보면 다시 묻는다. */
export function withdrawLocation(): void {
  agreedHere = false;
  try {
    localStorage.removeItem(CONSENT_KEY);
  } catch {
    // 적힌 것이 없다.
  }
  set({ status: "consent" });
}

/** 위치를 얻는다. 동의한 적이 없으면 얻지 않는다. 얻는 중이거나 5분 안에 얻은 것이 있으면 다시 묻지 않는다(force면 다시 묻는다). */
export function locate(force = false): void {
  if (current.status === "asking") return;
  if (!hasLocationConsent()) {
    if (current.status !== "consent") set({ status: "consent" });
    return;
  }
  if (!force && current.status === "ok" && Date.now() - current.at < FRESH_MS) return;
  if (typeof navigator === "undefined" || !("geolocation" in navigator)) {
    set({ status: "unsupported" });
    return;
  }
  set({ status: "asking" });
  navigator.geolocation.getCurrentPosition(
    ({ coords }) => {
      // 기다리는 사이 동의를 철회했으면 받은 위치를 쓰지 않는다.
      if (!hasLocationConsent()) return;
      const { latitude, longitude } = coords;
      if (latitude < 33 || latitude > 39 || longitude < 124 || longitude > 132) {
        set({ status: "outside" });
        return;
      }
      set({ status: "ok", near: `${latitude.toFixed(3)},${longitude.toFixed(3)}`, at: Date.now() });
    },
    (error) => hasLocationConsent() && set({ status: error.code === error.PERMISSION_DENIED ? "denied" : "unavailable" }),
    // 정밀한 위치는 필요 없다(약 100m로 뭉갠다). 5분 안에 브라우저가 알던 위치면 그것을 쓴다.
    { enableHighAccuracy: false, timeout: 15000, maximumAge: FRESH_MS },
  );
}
