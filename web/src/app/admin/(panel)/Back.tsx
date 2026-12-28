"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect } from "react";
import { Icon } from "./icons";
import styles from "./panel.module.css";

const KEY = "admin-from";
/** 어디서 왔는지 기억해야 하는 상세(공고·사용자). */
const DETAIL = /^\/admin\/(places|ended|users)\/\d+$/;

/* 공고나 사용자 상세를 열기 직전의 화면을 기억한다. 검색 조건과 쪽수가 있는 목록으로 그대로 돌아가려는 것이다. */
export function RememberFrom() {
  const pathname = usePathname();
  const query = useSearchParams().toString();
  useEffect(() => {
    if (!DETAIL.test(pathname)) sessionStorage.setItem(KEY, query ? `${pathname}?${query}` : pathname);
  }, [pathname, query]);
  return null;
}

export function Back({ href }: { href: string }) {
  const router = useRouter();
  return (
    <Link
      href={href}
      className={styles.back}
      aria-label="뒤로"
      onClick={(event) => {
        const from = DETAIL.test(location.pathname) && sessionStorage.getItem(KEY);
        // 새 탭으로 열려는 누르기는 그대로 둔다.
        if (!from || event.ctrlKey || event.metaKey || event.shiftKey) return;
        event.preventDefault();
        router.push(from);
      }}
    >
      <Icon name="back" size={20} />
    </Link>
  );
}
