"use client";

import { useRef, type ReactNode } from "react";
import { SheetHead } from "./SheetHead";
import sheet from "./Sheet.module.css";
import styles from "./Directions.module.css";

/*
 * 상세 아래 막대의 길찾기 버튼과 지도 고르기 창(2026-12-24 결정: 네이버 지도 하나로만 열던 것을 여러 지도 앱으로 넓혔다).
 *
 * 문제: 버튼이 네이버 지도만 열어, 카카오맵·구글 지도·티맵을 쓰는 사람은 주소를 복사해 옮겨야 했다.
 * 흐름: 버튼을 누르면 아래에서 창이 올라온다 → 이름이 적힌 칸에서 네이버 지도·카카오맵·구글 지도를 고른다(Android는 '다른 앱'도 있다)
 *       → 고른 지도가 이곳을 목적지로 연다. 목적지는 이곳의 이름과 좌표(또는 주소)만 넘기고, 내 위치는 넘기지 않는다.
 *       좌표가 없거나 주소가 출처마다 다른 곳은 어디로 갈지 우리가 고르지 않고, 지도에서 주소나 이름으로 찾은 화면을 연다.
 * 선택: 주소 형식은 지도마다의 공식 안내만 쓴다.
 *       - 네이버 지도: Ncloud 가이드 '지도 앱 연동 URL Scheme'(2026-12-21 확인). nmap://route/car, nmap://search.
 *         Android는 intent:// 주소라 앱이 없으면 Play 스토어로 가고, iOS는 잠시 뒤에도 이 화면이 그대로면 App Store로 간다.
 *         웹 길찾기 주소는 공식 안내가 없어 PC에서는 네이버 지도 웹에서 찾기만 연다(이 주소도 공식 형식은 아니라 바뀌면 여기만 고친다).
 *       - 카카오맵: Kakao 지도 Web API 가이드의 /link/to/이름,위도,경도 와 /link/search/검색어(2026-12-24 확인).
 *         기기에 따라 PC 지도나 모바일 웹 지도로 간다고 안내한다. 앱이 열리는지는 안내에 없다.
 *       - 구글 지도: Maps URLs의 dir/?api=1&destination=위도,경도 와 search/?api=1&query=검색어(2026-12-24 확인).
 *         앱이 깔려 있으면 앱이, 없으면 브라우저가 열린다고 안내한다.
 *       - 다른 지도 앱(Android): geo:0,0?q=위도,경도(이름). 휴대폰이 깔린 지도 앱 가운데 고르게 한다(티맵 등).
 *         길찾기가 아니라 그 위치를 보여 주는 화면으로 열린다.
 *       지도 회사의 로고·아이콘·색은 쓰지 않고 이름만 글자로 적는다. 구글은 글자·버튼 링크('Open with Google Maps')는 자유롭고
 *       제품 아이콘은 먼저 물어야 한다고 안내하고, 네이버는 로고를 남의 서비스 아이콘으로 쓰지 말라고 안내한다(2026-12-24 확인).
 */

/** 이 버튼을 누르는 기기. web은 지도 앱을 열 수 없는 PC다. */
export type Platform = "android" | "ios" | "web";

type Props = {
  platform: Platform;
  name: string;
  /** 믿을 수 있는 좌표. 없거나 주소가 출처마다 다르면 null이고, 그때는 query로 찾는다. */
  place: { latitude: number; longitude: number } | null;
  /** 지도에서 찾을 말(주소, 없으면 이름). */
  query: string;
};

const NAVER_PACKAGE = "com.nhn.android.nmap";
const NAVER_APP_STORE = "https://apps.apple.com/kr/app/id311867728";
const NAVER_WEB_SEARCH = "https://map.naver.com/p/search/";

/** nmap:// 뒤에 붙는 주소. 빈칸은 안내의 예시처럼 %20으로 쓴다(URLSearchParams는 +로 쓴다). */
function naverAction(name: string, place: Props["place"], query: string): string {
  const params: Record<string, string> = place
    ? { dlat: String(place.latitude), dlng: String(place.longitude), dname: name }
    : { query };
  // appname은 앱을 부른 곳을 알리는 값이다. 웹에서는 이 사이트 주소를 넣는다.
  params.appname = window.location.origin;
  const text = Object.entries(params).map(([key, value]) => `${key}=${encodeURIComponent(value)}`);
  return `${place ? "route/car" : "search"}?${text.join("&")}`;
}

function kakaoLink(name: string, place: Props["place"], query: string): string {
  return place
    ? `https://map.kakao.com/link/to/${encodeURIComponent(name)},${place.latitude},${place.longitude}`
    : `https://map.kakao.com/link/search/${encodeURIComponent(query)}`;
}

function googleLink(place: Props["place"], query: string): string {
  return place
    ? `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(`${place.latitude},${place.longitude}`)}`
    : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
}

function geoLink(name: string, place: Props["place"], query: string): string {
  return place
    ? `geo:0,0?q=${place.latitude},${place.longitude}(${encodeURIComponent(name)})`
    : `geo:0,0?q=${encodeURIComponent(query)}`;
}

/** 고를 수 있는 지도. 'other'는 Android에서 휴대폰이 깔린 지도 앱 가운데 고르게 하는 것이다. */
type AppId = "naver" | "kakao" | "google" | "other";

/** 칸에 적는 이름. */
const APPS: Record<AppId, string> = { naver: "네이버 지도", kakao: "카카오맵", google: "구글 지도", other: "다른 앱" };

const PIN = (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M12 21s7-6.2 7-11a7 7 0 1 0-14 0c0 4.8 7 11 7 11zM12 12.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z" />
  </svg>
);

function openNaver(platform: Platform, action: string) {
  if (platform === "android") {
    window.location.href = `intent://${action}#Intent;scheme=nmap;action=android.intent.action.VIEW;category=android.intent.category.BROWSABLE;package=${NAVER_PACKAGE};end`;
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
    if (!left) window.location.href = NAVER_APP_STORE;
  }, 1500);
  window.location.href = `nmap://${action}`;
}

/** 지도 하나를 여는 자리. 링크로 열 수 있으면 링크, 네이버 지도 앱만 버튼이다(앱이 없을 때 스토어로 보내려고). */
function Opener({
  app,
  platform,
  name,
  place,
  query,
  className,
  onPick,
  children,
}: Props & { app: AppId; className: string; onPick?: () => void; children: ReactNode }) {
  if (app === "naver" && platform !== "web") {
    return (
      <button
        type="button"
        className={className}
        onClick={() => {
          onPick?.();
          openNaver(platform, naverAction(name, place, query));
        }}
      >
        {children}
      </button>
    );
  }
  const href =
    app === "naver"
      ? // PC는 네이버 지도 앱을 열 수 없고 웹 길찾기 주소도 공식 안내가 없어, 네이버 지도 웹에서 이곳을 찾은 화면을 연다.
        NAVER_WEB_SEARCH + encodeURIComponent(query)
      : app === "kakao"
        ? kakaoLink(name, place, query)
        : app === "google"
          ? googleLink(place, query)
          : geoLink(name, place, query);
  // geo: 주소는 휴대폰이 앱 고르기를 띄운다. 나머지는 새 탭으로 연다.
  const outside = app === "other" ? {} : { target: "_blank", rel: "noopener noreferrer" };
  return (
    <a href={href} className={className} onClick={onPick} {...outside}>
      {children}
    </a>
  );
}

export function Directions(props: Props) {
  const { platform, place } = props;
  const dialog = useRef<HTMLDialogElement>(null);
  const route = place !== null;
  const close = () => dialog.current?.close();

  const choices: AppId[] = platform === "android" ? ["naver", "kakao", "google", "other"] : ["naver", "kakao", "google"];
  return (
    <>
      <button type="button" className={styles.button} onClick={() => dialog.current?.showModal()}>
        {PIN}
        {route ? "길찾기" : "지도에서 찾기"}
      </button>
      <dialog
        ref={dialog}
        className={sheet.sheet}
        aria-label="지도 고르기"
        // 창 바깥(어두운 곳)을 누르면 닫는다.
        onClick={(event) => event.target === event.currentTarget && close()}
      >
        <div className={sheet.sheetBody}>
          <SheetHead title="어느 지도로 열까요?" />
          <div className={styles.apps} data-count={choices.length}>
            {choices.map((app) => (
              <Opener
                key={app}
                {...props}
                app={app}
                className={styles.app} onPick={close}
              >
                {APPS[app]}
              </Opener>
            ))}
          </div>
        </div>
      </dialog>
    </>
  );
}
