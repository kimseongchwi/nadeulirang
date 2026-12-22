"use client";

import styles from "./NaverDirections.module.css";

/*
 * 상세 아래 막대의 '네이버 지도로 길찾기'(목업 최종판, 2026-12-21 결정: 지도 고르기 없이 네이버 지도 하나로 연다).
 *
 * 흐름: 누르면 네이버 지도 앱의 길찾기(자동차)를 연다. 목적지는 이곳의 이름과 좌표만 넘기고, 내 위치는 넘기지 않는다.
 *       좌표가 없거나 주소가 출처마다 다른 곳은 어디로 갈지 우리가 고르지 않고, 네이버 지도에서 찾은 화면을 연다(nmap://search).
 *       - Android: intent:// 주소. 앱이 없으면 Play 스토어의 네이버 지도로 간다(브라우저가 한다).
 *       - iOS: nmap:// 주소를 열고, 잠시 뒤에도 이 화면이 그대로면(앱이 없으면) App Store의 네이버 지도로 간다.
 * 선택: 형식은 네이버 공식 안내(Ncloud 가이드 '지도 앱 연동 URL Scheme', 2026-12-21 확인)만 쓴다.
 *       appname은 앱을 부른 곳을 알리는 값이고 웹에서는 이 사이트 주소를 넣는다. Play 출시 때 앱 식별자로 바꿀지 정한다.
 *       PC처럼 앱을 열 수 없는 기기에서는 이 버튼을 그리지 않는다(부르는 쪽이 정한다).
 */

/** 길찾기의 목적지 좌표. 좌표를 믿을 수 없으면 네이버 지도에서 찾을 말(이름이나 주소). */
type Target = { latitude: number; longitude: number } | { query: string };

type Props = { platform: "android" | "ios"; name: string; target: Target };

const PLAY_PACKAGE = "com.nhn.android.nmap";
const APP_STORE = "https://apps.apple.com/kr/app/id311867728";

/** nmap:// 뒤에 붙는 주소. 빈칸은 안내의 예시처럼 %20으로 쓴다(URLSearchParams는 +로 쓴다). */
function action(name: string, target: Target): string {
  const params: Record<string, string> =
    "query" in target
      ? { query: target.query }
      : { dlat: String(target.latitude), dlng: String(target.longitude), dname: name };
  params.appname = window.location.origin;
  const text = Object.entries(params).map(([key, value]) => `${key}=${encodeURIComponent(value)}`);
  return `${"query" in target ? "search" : "route/car"}?${text.join("&")}`;
}

export function NaverDirections({ platform, name, target }: Props) {
  const search = "query" in target;
  function open() {
    const query = action(name, target);
    if (platform === "android") {
      window.location.href = `intent://${query}#Intent;scheme=nmap;action=android.intent.action.VIEW;category=android.intent.category.BROWSABLE;package=${PLAY_PACKAGE};end`;
      return;
    }
    // iOS: 앱이 열리면 이 화면이 가려진다(visibilitychange). 1.5초 뒤에도 보이면 앱이 없는 것으로 본다.
    let left = false;
    const hide = () => {
      if (document.visibilityState === "hidden") left = true;
    };
    document.addEventListener("visibilitychange", hide);
    setTimeout(() => {
      document.removeEventListener("visibilitychange", hide);
      if (!left) window.location.href = APP_STORE;
    }, 1500);
    window.location.href = `nmap://${query}`;
  }

  return (
    <button type="button" className={styles.button} onClick={open} aria-label={search ? "네이버 지도 앱에서 이곳 찾기" : "네이버 지도 앱에서 길찾기 열기"}>
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M12 21s7-6.2 7-11a7 7 0 1 0-14 0c0 4.8 7 11 7 11zM12 12.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z" />
      </svg>
      {search ? "네이버 지도에서 찾기" : "네이버 지도로 길찾기"}
    </button>
  );
}
