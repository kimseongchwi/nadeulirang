import type { Metadata } from "next";
import { BackButton } from "@/components/BackButton";
import { CONTACT_EMAIL } from "@/lib/contact";
import styles from "../more.module.css";

/*
 * 개인정보 처리방침(목업 '개인정보 처리방침'). 초안이다.
 *
 * 모양: 다른 안내 화면처럼 한 칸에 담되 접지 않는다. 처방침은 누르지 않아도 모두 읽을 수 있어야 해서다.
 * 선택: 지금 정해진 것만 사실대로 적는다.
 *       - 고른 날짜·지역은 기기에 두지 않고 주소에만 둔다(2026-12-20 결정). 그래서 목업의 '고른 날짜와 지역'은 뺐다.
 *       - 위치는 약 100m로 뭉개 받고 저장·기록하지 않는다(2026-12-20 결정). 그 내용을 더했다.
 *       - 문의는 이메일로 받는다(2026-12-21 결정). 메일을 보내면 보낸 주소와 내용을 받게 되므로 그것을 적는다.
 *         주소(CONTACT_EMAIL)가 비어 있으면 주소 대신 '출시 전에 적어요'를 보인다(lib/contact.ts).
 *       광고 서비스(기획서 7장 9단계)와 문의 메일 보관 기간은 아직 정하지 않았다. 정한 뒤 출시 전에 이 화면을 고친다.
 */

export const metadata: Metadata = { title: "개인정보 처리방침 · 나들이랑" };

export default function PrivacyPage() {
  return (
    <main>
      <header className={styles.bar}>
        <BackButton fallback="/more" />
        <h1 className={styles.barTitle}>개인정보 처리방침</h1>
      </header>
      <div className={styles.sub}>
        <p className={styles.small}>초안이에요. 광고 서비스와 문의 메일 보관 기간을 정한 뒤 출시 전에 고쳐요.</p>
        <div className={styles.menu}>
          <section className={styles.clause}>
            <h2>회원 정보를 받지 않아요</h2>
            <p>로그인이 없어요. 앱에서 이름, 전화번호, 이메일을 받지 않아요.</p>
          </section>
          <section className={styles.clause}>
            <h2>이 기기에만 두는 것</h2>
            <p>북마크와 화면 설정은 이 기기에만 저장해요. 서버로 보내지 않고, 앱을 지우면 함께 사라져요.</p>
          </section>
          <section className={styles.clause}>
            <h2>위치</h2>
            <p>
              내 주변을 누를 때만 위치 권한을 물어요. 현재 위치는 약 100m 단위로 뭉개서 가까운 곳을 찾는 데만 쓰고,
              서버에 저장하거나 기록하지 않아요. 권한은 기기 설정에서 언제든 끌 수 있어요.
            </p>
          </section>
          <section className={styles.clause}>
            <h2>광고</h2>
            <p>광고 서비스를 정한 뒤, 그 서비스가 모으는 정보와 맞춤 광고를 끄는 방법을 여기에 적어요.</p>
          </section>
          <section className={styles.clause}>
            <h2>문의</h2>
            <p>
              문의는 이메일로 받아요{CONTACT_EMAIL ? `(${CONTACT_EMAIL})` : ""}.{" "}
              {!CONTACT_EMAIL && "주소는 출시 전에 여기에 적어요. "}
              메일을 보내시면 보낸 주소와 내용을 받게 되고, 답장하고 잘못된 정보를 고치는 데만 써요. 보관 기간은 출시 전에 정해
              여기에 적어요.
            </p>
          </section>
        </div>
      </div>
    </main>
  );
}
