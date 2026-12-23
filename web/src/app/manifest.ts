import type { MetadataRoute } from "next";

/*
 * 웹 앱 매니페스트(설치형 웹앱). 브라우저는 이 파일을 보고 '홈 화면에 추가'·'앱 설치'를 내놓고,
 * 설치하면 주소창 없이(standalone) 이 이름과 아이콘으로 연다. Android 껍데기(TWA)도 이 값을 쓴다.
 *
 * 선택: Next.js 16 안내(Progressive Web Apps, 파일 규칙 manifest)대로 app/manifest.ts로 둔다(/manifest.webmanifest).
 *       아이콘은 목업 최종판의 앱 아이콘 그림(사용자 확인 2026-12-16)을 PNG로 옮긴 것이다(public/icons).
 *       maskable은 기기가 동그라미·둥근 네모로 잘라도 캐릭터가 남도록 그림을 넓게 본 것이다.
 *       색은 밝은 화면의 바탕색(--bg) 하나다. 매니페스트는 밝기마다 색을 나눌 수 없다.
 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "나들이랑",
    short_name: "나들이랑",
    description: "축제·행사·전시·박물관·문화관광지를 공공데이터로 찾고, 가기 전에 일정·요금을 확인해요.",
    lang: "ko",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#fffdf8",
    theme_color: "#fffdf8",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
