import type { Metadata, Viewport } from "next";
import { Jua, Noto_Sans_KR } from "next/font/google";
import { SavedSync } from "@/components/SavedSync";
import { ServiceWorker } from "@/components/ServiceWorker";
import { DragScroll } from "@/components/DragScroll";
import { TabBar } from "@/components/TabBar";
import { ThemeScript, ThemeSync } from "@/components/Theme";
import { Toaster } from "@/components/Toast";
import "./globals.css";

// 글자 두 가지: 본문은 Noto Sans KR, 화면 제목·곳 이름·큰 버튼은 둥근 Jua(굵기 하나).
const sans = Noto_Sans_KR({
  weight: ["400", "500", "700"],
  subsets: ["latin"],
  variable: "--font-sans",
  display: "swap",
});

const title = Jua({
  weight: "400",
  subsets: ["latin"],
  variable: "--font-title",
  display: "swap",
});

export const metadata: Metadata = {
  title: "나들이랑",
  description:
    "축제·행사·전시·박물관·문화관광지를 공공데이터로 찾고, 가기 전에 일정·요금을 확인해요.",
};

// 휴대폰 위쪽 띠(상태 표시줄) 색. 기기 밝기에 따라 바탕색(--bg)에 맞춘다.
export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#fffdf8" },
    { media: "(prefers-color-scheme: dark)", color: "#131a20" },
  ],
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    // suppressHydrationWarning: 아래 스크립트가 React보다 먼저 <html>에 data-theme을 붙이므로 그 차이는 경고하지 않게 한다.
    <html lang="ko" className={`${sans.variable} ${title.variable}`} suppressHydrationWarning>
      <head>
        {/* 고른 화면 밝기를 그리기 전에 붙인다(lib/theme.ts). */}
        <ThemeScript />
      </head>
      <body>
        {/* 화면은 휴대폰 너비의 한 단이다. 넓은 화면에서는 가운데에 둔다. 하단 탭은 모든 화면에 붙는다. */}
        <div className="app">{children}</div>
        <TabBar />
        <Toaster />
        <ThemeSync />
        <SavedSync />
        <ServiceWorker />
        <DragScroll />
      </body>
    </html>
  );
}
