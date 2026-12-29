"use client";

import Link from "next/link";
import { Icon } from "./Fold";
import styles from "./more.module.css";
import { useMe } from "./useMe";

/*
 * 더보기 맨 위의 '계정' 묶음: 로그인하지 않았으면 '로그인', 했으면 '내 정보'와 관리자에게만 '관리자 페이지'.
 * 아직 모르는 동안에는 이름을 비운 줄로 자리만 잡아 아래 묶음이 밀리지 않게 한다.
 * 관리자 페이지는 <Link>가 아니라 <a>다. 화면을 새로 열어야 앱과 관리 화면의 틀(너비)이 섞이지 않는다(Next.js는 떠난 화면을 숨겨만 둔다).
 */
export function AccountGroup() {
  const me = useMe();
  return (
    <section className={styles.group}>
      <h2 className={styles.groupTitle}>계정</h2>
      <ul className={styles.menu}>
        <li>
          <Link href={me === null ? "/more/login" : "/more/me"} className={styles.item}>
            <Row icon="M12 4a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM4 20c.8-3.6 4-5.5 8-5.5s7.2 1.9 8 5.5" label={me === undefined ? "" : me === null ? "로그인" : "내 정보"} value={me === null ? "북마크 연동" : ""} />
          </Link>
        </li>
        {me && me !== "error" && me.admin && (
          <li>
            <a href="/admin" className={styles.item}>
              <Row icon="M4 19V11M10 19V5M16 19v-6M21 19H3" label="관리자 페이지" />
            </a>
          </li>
        )}
      </ul>
    </section>
  );
}

function Row({ icon, label, value = "" }: { icon: string; label: string; value?: string }) {
  return (
    <>
      <span className={styles.icon}>
        <Icon path={icon} />
      </span>
      <span className={styles.rowBody}>
        <span className={styles.label}>{label}</span>
        <span className={styles.value}>
          {value}
          <Icon path="M9 5l7 7-7 7" size={18} />
        </span>
      </span>
    </>
  );
}
