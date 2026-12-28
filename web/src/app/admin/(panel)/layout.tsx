import { Suspense } from "react";
import { Dri } from "@/components/Scene";
import { RememberFrom } from "./Back";
import { Icon } from "./icons";
import { Nav } from "./Nav";
import styles from "./panel.module.css";

/*
 * 로그인한 뒤의 틀: PC는 왼쪽 메뉴, 휴대폰은 아래 탭(관리자 목업).
 * 로그인 확인은 여기서 하지 않는다. 화면마다 데이터를 받을 때 Spring이 확인하고, 아니면 readAdmin이 로그인 화면으로 보낸다.
 */
export default function PanelLayout({ children }: LayoutProps<"/admin">) {
  return (
    <div className={styles.shell}>
      <nav className={styles.side} aria-label="관리자 메뉴">
        <div className={`${styles.brand} title-font`}>
          <svg width="26" height="30" viewBox="0 0 84 96" aria-hidden="true">
            <Dri x={42} y={52} s={0.26} />
          </svg>
          나들이랑 관리자
        </div>
        <Suspense>
          <RememberFrom />
          <Nav place="side" />
        </Suspense>
        {/* <Link>가 아니라 <a>다. 까닭은 more/AdminGroup.tsx에 있다. */}
        {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
        <a href="/" className={`${styles.sideLink} ${styles.sideOut}`}>
          <Icon name="app" />
          앱 메인
        </a>
        <form action="/admin/logout" method="post">
          <button className={styles.sideLink}>
            <Icon name="out" />
            로그아웃
          </button>
        </form>
      </nav>
      <main className={styles.main}>{children}</main>
      <nav className={styles.bottom} aria-label="관리자 메뉴">
        <Suspense>
          <Nav place="bottom" />
        </Suspense>
      </nav>
    </div>
  );
}
