import type { Metadata } from "next";
import type { ReactNode } from "react";
import Link from "next/link";
import { Dri } from "@/components/Scene";
import { LocationConsentName } from "@/components/LocationConsent";
import { ThemeName } from "@/components/Theme";
import packageJson from "../../../package.json";
import { CONTACT_EMAIL, mailto } from "@/lib/contact";
import { Contact } from "@/components/Contact";
import { AccountGroup } from "./AccountGroup";
import { Icon } from "./Fold";
import { Updated } from "./Updated";
import styles from "./more.module.css";

/*
 * 더보기: 계정(로그인 또는 내 정보, 관리자는 관리자 페이지), 설정(화면 밝기·내 위치 사용), 도움(도움말·자주 묻는 질문·문의하기), 약관(이용약관·개인정보 처리방침·오픈소스 라이선스),
 *         앱 정보(데이터 출처와 업데이트 날짜·앱 버전).
 *
 * 선택: 이 화면은 어디로 갈지 고르는 목록만 둔다. 고르는 일과 읽는 일은 줄을 눌러 들어간 화면에서 한다(2026-12-22 사용자 요청).
 *       그래서 줄 모양이 모두 같다: 옅은 색 동그라미 아이콘, 이름, 지금 값, 꺾쇠. 위쪽에는 홈과 같은 풍경을 낮게 둔다(새 시안).
 *       글자 크기는 기기 설정을 따르며(rem) 고를 것이 없어 줄을 두지 않는다.
 *       문의하기는 문의 창을 연다(components/Contact.tsx). 문의 주소(CONTACT_EMAIL)가 비어 있으면 줄을 숨긴다.
 *       목업의 앱 공유하기·Google Play 평가는 아직 넣지 않았다. 공개 주소와 스토어 등록이 있어야 해서다(CLAUDE.md '지금 단계').
 *       버전은 web/package.json의 version이다.
 */

const ICONS = {
  theme: "M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4",
  location: "M12 21s7-6.2 7-11a7 7 0 1 0-14 0c0 4.8 7 11 7 11zM12 12.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z",
  help: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM9.5 9.5a2.5 2.5 0 1 1 3.6 2.2c-.7.4-1.1.9-1.1 1.8M12 16.5h.01",
  faq: "M20 11.5a7.5 7.5 0 0 1-11 6.6L4 19.5l1.4-4.7A7.5 7.5 0 1 1 20 11.5z",
  mail: "M4 6h16v12H4zM4 7l8 6 8-6",
  source: "M4 6c0-1.7 3.6-3 8-3s8 1.3 8 3-3.6 3-8 3-8-1.3-8-3zM4 6v12c0 1.7 3.6 3 8 3s8-1.3 8-3V6M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3",
  terms: "M6 3h8l4 4v14H6zM14 3v4h4M9 12h6M9 16h6",
  privacy: "M12 3l7 3v5c0 4.6-3 8.2-7 10-4-1.8-7-5.4-7-10V6zM9 12l2 2 4-4",
  license: "M9 8l-4 4 4 4M15 8l4 4-4 4",
  info: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 11v5M12 8h.01",
};

export const metadata: Metadata = { title: "더보기 · 나들이랑" };

export default function MorePage() {
  const contact = mailto("[나들이랑] 문의");
  return (
    <main>
      <header className={styles.hero}>
        <svg aria-hidden="true" viewBox="0 0 390 150" preserveAspectRatio="xMidYMax slice" className={styles.heroArt}>
          <rect width="390" height="150" style={{ fill: "var(--sky)" }} />
          <circle cx="330" cy="48" r="24" style={{ fill: "var(--sunny)" }} />
          <ellipse cx="250" cy="40" rx="26" ry="9" style={{ fill: "var(--cloud)" }} />
          <ellipse cx="120" cy="190" rx="240" ry="80" style={{ fill: "var(--hill-1)" }} />
          <ellipse cx="340" cy="196" rx="200" ry="76" style={{ fill: "var(--hill-2)" }} />
          <Dri x={296} y={112} s={0.13} />
        </svg>
        <h1 className={`${styles.title} title-font`}>더보기</h1>
      </header>
      <div className={styles.page}>
        <AccountGroup />
        <Group title="설정">
          <MenuRow href="/more/theme" icon={ICONS.theme} label="화면 밝기" value={<ThemeName />} />
          <MenuRow href="/more/location" icon={ICONS.location} label="내 위치 사용" value={<LocationConsentName />} />
        </Group>
        <Group title="도움">
          <MenuRow href="/more/help" icon={ICONS.help} label="도움말" />
          <MenuRow href="/more/faq" icon={ICONS.faq} label="자주 묻는 질문" />
          {contact && CONTACT_EMAIL && <MenuRow href={contact} icon={ICONS.mail} label="문의하기" contact={CONTACT_EMAIL} />}
        </Group>
        <Group title="약관">
          <MenuRow href="/more/terms" icon={ICONS.terms} label="이용약관" />
          <MenuRow href="/more/privacy" icon={ICONS.privacy} label="개인정보 처리방침" />
          <MenuRow href="/more/licenses" icon={ICONS.license} label="오픈소스 라이선스" />
        </Group>
        <Group title="앱 정보">
          <MenuRow href="/more/sources" icon={ICONS.source} label="데이터 출처" value={<Updated />} />
          <MenuRow icon={ICONS.info} label="앱 버전" value={packageJson.version} />
        </Group>
        <p className={styles.foot}>
          일정·요금·장소는 공공데이터로 보여 드려요.
          <br />
          가기 전에 공식 안내를 한 번 더 확인해 주세요.
        </p>
      </div>
    </main>
  );
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className={styles.group}>
      <h2 className={styles.groupTitle}>{title}</h2>
      <ul className={styles.menu}>{children}</ul>
    </section>
  );
}

type MenuRowProps = {
  /** 없으면 누를 수 없는 줄(앱 버전)이고 꺾쇠를 두지 않는다. */
  href?: string;
  icon: string;
  label: string;
  value?: ReactNode;
  /** 문의 주소. 있으면 이 줄은 화면으로 가지 않고 문의 창을 연다(href는 메일 앱을 여는 주소). */
  contact?: string;
};

function MenuRow({ href, icon, label, value, contact }: MenuRowProps) {
  const content = (
    <>
      <span className={styles.icon}>
        <Icon path={icon} />
      </span>
      <span className={styles.rowBody}>
        <span className={styles.label}>{label}</span>
        <span className={styles.value}>
          {value}
          {href && <Icon path="M9 5l7 7-7 7" size={18} />}
        </span>
      </span>
    </>
  );
  return (
    <li>
      {!href ? (
        <div className={styles.item}>{content}</div>
      ) : contact ? (
        <Contact email={contact} href={href} title="문의하기" hint="궁금한 점이나 불편한 점을 메일로 알려 주세요." className={styles.itemButton}>
          {content}
        </Contact>
      ) : (
        <Link href={href} className={styles.item}>
          {content}
        </Link>
      )}
    </li>
  );
}
