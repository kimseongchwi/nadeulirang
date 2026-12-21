"use client";

import styles from "./NaverDirections.module.css";

/*
 * 상세 아래 막대의 '네이버 지도로 길찾기'(목업 최종판, 2026-12-21 결정: 지도 고르기 없이 네이버 지도 하나로 연다).
 *
 * 흐름: 누르면 네이버 지도 앱의 길찾기(자동차)를 연다. 목적지는 이곳의 이름과 좌표만 넘기고, 내 위치는 넘기지 않는다.
 *       - Android: intent:// 주소. 앱이 없으면 Play 스토어의 네이버 지도로 간다(브라우저가 한다).
 *       - iOS: nmap:// 주소를 열고, 잠시 뒤에도 이 화면이 그대로면(앱이 없으면) App Store의 네이버 지도로 간다.
 * 선택: 형식은 네이버 공식 안내(Ncloud 가이드 '지도 앱 연동 URL Scheme', 2026-12-21 확인)만 쓴다.
 *       appname은 앱을 부른 곳을 알리는 값이고 웹에서는 이 사이트 주소를 넣는다. Play 출시 때 앱 식별자로 바꿀지 정한다.
 *       PC처럼 앱을 열 수 없는 기기에서는 이 버튼을 그리지 않는다(부르는 쪽이 정한다).
 */

type Props = { platform: "android" | "ios"; name: string; latitude: number; longitude: number };

const PLAY_PACKAGE = "com.nhn.android.nmap";
const APP_STORE = "https://apps.apple.com/kr/app/id311867728";

function routeQuery(name: string, latitude: number, longitude: number): string {
  const params = new URLSearchParams({
    dlat: String(latitude),
    dlng: String(longitude),
    dname: name,
    appname: window.location.origin,
  });
  return `route/car?${params}`;
}

export function NaverDirections({ platform, name, latitude, longitude }: Props) {
  function open() {
    const query = routeQuery(name, latitude, longitude);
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
    <button type="button" className={styles.button} onClick={open} aria-label="네이버 지도 앱에서 길찾기 열기">
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M12 21s7-6.2 7-11a7 7 0 1 0-14 0c0 4.8 7 11 7 11zM12 12.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z" />
      </svg>
      네이버 지도로 길찾기
    </button>
  );
}
