"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense } from "react";
import styles from "./TabBar.module.css";

/*
 * 하단 탭 네 칸(홈·검색·북마크·더보기). 모든 화면 아래에 붙어 있다.
 *
 * 선택: 지금 어느 탭인지는 주소로 안다. 주소는 브라우저에서 바뀌므로 이 부품만 클라이언트 컴포넌트다.
 *       상세(/places/…)는 어느 탭에도 속하지 않아 아무 칸도 켜지지 않는다.
 *       /places/[id]처럼 요청이 와야 주소가 정해지는 화면에서는 주소 읽기가 미리 만들기를 막으므로 <Suspense>로 감싼다.
 *       그동안에는 아무 칸도 켜지지 않은 탭을 먼저 보여 준다(탭이 늦게 나타나 화면이 밀리지 않는다).
 */
const TABS = [
  { href: "/", label: "홈", icon: "M3 11l9-7 9 7v9H4z" },
  { href: "/search", label: "검색", icon: "M11 4a7 7 0 1 1 0 14 7 7 0 0 1 0-14zM16.5 16.5L21 21" },
  { href: "/saved", label: "북마크", icon: "M6 3h12v18l-6-4-6 4z" },
  { href: "/more", label: "더보기", icon: "M4 6h16M4 12h16M4 18h16" },
];

export function TabBar() {
  return (
    <Suspense fallback={<Tabs pathname={null} />}>
      <CurrentTabs />
    </Suspense>
  );
}

function CurrentTabs() {
  const pathname = usePathname();
  // 관리자 화면(/admin)은 앱의 탭을 쓰지 않는다.
  if (pathname === "/admin" || pathname.startsWith("/admin/")) return null;
  return <Tabs pathname={pathname} />;
}

function Tabs({ pathname }: { pathname: string | null }) {
  return (
    <nav aria-label="하단 탭" className={styles.bar}>
      {TABS.map((tab) => {
        const current =
          pathname !== null && (tab.href === "/" ? pathname === "/" : pathname.startsWith(tab.href));
        return (
          <Link
            key={tab.href}
            href={tab.href}
            className={current ? styles.current : styles.tab}
            aria-current={current ? "page" : undefined}
          >
            <span className={styles.icon}>
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d={tab.icon} />
              </svg>
            </span>
            {tab.label}
          </Link>
        );
      })}
    </nav>
  );
}
