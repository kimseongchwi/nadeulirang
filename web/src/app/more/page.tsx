import Link from "next/link";
import { ThemePicker } from "@/components/Theme";
import packageJson from "../../../package.json";
import { SOURCES } from "@/lib/sources";
import { mailto } from "@/lib/contact";
import styles from "./more.module.css";

/*
 * 더보기(목업 최종판 '더보기'): 설정(화면 밝기·글자 크기), 안내(데이터 출처·개인정보 처리방침·오픈소스 라이선스), 앱(문의하기·버전).
 *
 * 선택: 화면 밝기는 이 기기에만 둔다(lib/theme.ts). 글자 크기는 따로 고르지 않고 기기 설정을 따른다(rem).
 *       문의하기는 메일 앱을 연다(lib/contact.ts). 문의 주소(CONTACT_EMAIL)가 비어 있으면 줄을 숨긴다.
 *       목업의 앱 공유하기·Google Play 평가는 아직 넣지 않았다. 공개 주소와 스토어 등록이 있어야 해서다(CLAUDE.md '지금 단계').
 *       버전은 web/package.json의 version이다.
 */

export default function MorePage() {
  const contact = mailto("[나들이랑] 문의");
  return (
    <main>
      <header className={styles.head}>
        <h1 className={styles.title}>더보기</h1>
      </header>
      <div className={styles.page}>
        <section className={styles.group}>
          <h2 className={styles.groupTitle}>설정</h2>
          <ul className={styles.menu}>
            <li className={styles.setting}>
              <span>화면 밝기</span>
              <ThemePicker />
              <p className={styles.small}>기기 설정은 휴대폰의 밝기 모드를 그대로 따라가요.</p>
            </li>
            <li className={styles.item}>
              <span>글자 크기</span>
              <span className={styles.value}>기기 설정을 따라요</span>
            </li>
          </ul>
        </section>

        <section className={styles.group}>
          <h2 className={styles.groupTitle}>안내</h2>
          <ul className={styles.menu}>
            <li>
              <MenuLink href="/more/sources" label="데이터 출처" value={`${SOURCES.length}곳`} />
            </li>
            <li>
              <MenuLink href="/more/privacy" label="개인정보 처리방침" />
            </li>
            <li>
              <MenuLink href="/more/licenses" label="오픈소스 라이선스" />
            </li>
          </ul>
        </section>

        <section className={styles.group}>
          <h2 className={styles.groupTitle}>앱</h2>
          <ul className={styles.menu}>
            {contact && (
              <li>
                <MenuLink href={contact} label="문의하기" external />
              </li>
            )}
            <li className={styles.item}>
              <span>버전</span>
              <span className={styles.value}>{packageJson.version}</span>
            </li>
          </ul>
        </section>
      </div>
    </main>
  );
}

// external: 앱 밖으로 나가는 주소(mailto 등). Link는 앱 안의 화면에만 쓴다.
function MenuLink({ href, label, value, external }: { href: string; label: string; value?: string; external?: boolean }) {
  const Tag = external ? "a" : Link;
  return (
    <Tag href={href} className={styles.item}>
      <span>{label}</span>
      <span className={styles.value}>
        {value}
        <svg
          width="18"
          height="18"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.75"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M9 5l7 7-7 7" />
        </svg>
      </span>
    </Tag>
  );
}
