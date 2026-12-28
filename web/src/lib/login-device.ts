/*
 * 이 기기에서 로그인한 적이 있는지(localStorage 'login').
 *
 * 문제: 로그인 쿠키는 범위가 /admin이고 스크립트가 읽지 못해, 앱 화면은 로그인되어 있는지 알 수 없다.
 * 흐름: 이 표시가 있는 기기만 더보기에서 서버에 내 정보를 묻는다(/admin/me) → 로그인되어 있으면 '내 정보', 아니면 '로그인' 줄이 보인다.
 * 선택: 표시만으로 로그인했다고 보지 않는다. 로그인이 끝났을 수 있다. 로그인한 적이 없는 사람은 표시가 없어 묻는 요청도 보내지 않는다.
 */
const KEY = "login";

export function readLoginDevice(): boolean {
  try {
    return localStorage.getItem(KEY) === "1";
  } catch {
    return false;
  }
}

export function markLoginDevice(on: boolean) {
  try {
    if (on) localStorage.setItem(KEY, "1");
    else localStorage.removeItem(KEY);
  } catch {
    // 저장 공간을 못 쓰면 더보기에 '로그인' 줄이 보일 뿐이다.
  }
}
