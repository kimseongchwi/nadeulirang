import type { Metadata } from "next";
import { IBM_Plex_Sans_KR } from "next/font/google";
import { TabBar } from "@/components/TabBar";
import "./globals.css";

// 디자인 시스템의 글자: IBM Plex Sans KR 한 가지를 굵기로 나눠 쓴다.
const sans = IBM_Plex_Sans_KR({
  weight: ["400", "600", "700"],
  subsets: ["latin"],
  variable: "--font-sans",
  display: "swap",
});

export const metadata: Metadata = {
  title: "나들이랑",
  description:
    "축제·행사·전시·박물관·문화관광지를 공공데이터로 찾고, 가기 전에 일정·요금을 확인해요.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="ko" className={sans.variable}>
      <body>
        {/* 화면은 휴대폰 너비의 한 단이다. 넓은 화면에서는 가운데에 둔다. 하단 탭은 모든 화면에 붙는다. */}
        <div className="app">{children}</div>
        <TabBar />
      </body>
    </html>
  );
}
