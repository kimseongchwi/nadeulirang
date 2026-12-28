"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Icon, type IconName } from "./icons";
import styles from "./panel.module.css";

const MENU: { href: string; name: string; icon: IconName }[] = [
  { href: "/admin", name: "대시보드", icon: "home" },
  { href: "/admin/places", name: "수집 공고", icon: "list" },
  { href: "/admin/ended", name: "종료 공고", icon: "old" },
  { href: "/admin/collect", name: "수집 관리", icon: "sync" },
  { href: "/admin/users", name: "사용자", icon: "me" },
];

/* 메뉴. PC는 왼쪽 줄, 휴대폰은 아래 탭이다. 상세에서도 그 목록의 메뉴가 켜져 있다. */
export function Nav({ place }: { place: "side" | "bottom" }) {
  const pathname = usePathname();
  return MENU.map(({ href, name, icon }) => {
    const on = href === "/admin" ? pathname === href : pathname.startsWith(href);
    return (
      <Link key={href} href={href} className={place === "side" ? styles.sideLink : styles.bottomLink} aria-current={on ? "page" : undefined}>
        {place === "side" ? <Icon name={icon} /> : <span><Icon name={icon} /></span>}
        {name}
      </Link>
    );
  });
}
