import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { BackButton } from "@/components/BackButton";
import { Dri } from "@/components/Scene";
import more from "../more.module.css";
import styles from "../me/me.module.css";

/*
 * 앱의 로그인(더보기 > 계정). 시안에는 없는 화면이다.
 * 로그인을 시작하고 돌아오는 주소는 관리자와 같은 /admin/login 아래를 쓴다(카카오에 등록한 주소가 하나이고 쿠키의 범위도 /admin이다).
 * 링크가 아니라 폼이다. 링크는 미리 불러오다가 로그인을 시작해 버릴 수 있다.
 */

export const metadata: Metadata = { title: "로그인 · 나들이랑" };

/* 로그인하지 못하고 돌아왔을 때의 안내(주소의 error 값). 그 밖의 값은 마지막 문장이다. */
const ERRORS: Record<string, string> = {
  cancel: "로그인을 취소했어요.",
  expired: "로그인 시간이 지났어요. 다시 로그인해 주세요.",
};

export default function LoginPage({ searchParams }: PageProps<"/more/login">) {
  return (
    <main>
      <header className={more.bar}>
        <BackButton fallback="/more" />
        <h1 className={more.barTitle}>로그인</h1>
      </header>
      <div className={more.sub}>
        <div className={styles.intro}>
          <svg width="84" height="96" viewBox="0 0 84 96" aria-hidden="true">
            <Dri x={42} y={52} s={0.26} />
          </svg>
          <h2 className={`${styles.pitch} title-font`}>어디서든 내 북마크 그대로</h2>
          <p>로그인하면 휴대폰에서도 PC에서도 같은 북마크를 볼 수 있어요. 지금 이 기기에 담아 둔 북마크도 함께 합쳐져요.</p>
        </div>
        <Suspense>{searchParams.then(({ error }) => error && <p role="alert" className={styles.alert}>{ERRORS[String(error)] ?? "지금은 로그인하지 못했어요. 잠시 뒤 다시 시도해 주세요."}</p>)}</Suspense>
        <form action="/admin/login/start" method="post" className={styles.loginForm}>
          <input type="hidden" name="from" value="app" />
          <button className={styles.kakao}>카카오 로그인</button>
          <button name="switch" value="1" className={styles.withdraw}>다른 카카오 계정으로 로그인</button>
        </form>
        <p className={styles.why}>로그인하지 않아도 북마크할 수 있어요. 그때는 지금 쓰는 브라우저에만 저장돼요.</p>
        <p className={styles.why}>
          로그인하면 <Link href="/more/terms">이용약관</Link>에 동의하는 것으로 봐요. 카카오에서는 회원번호만 받고, 처리 방법은{" "}
          <Link href="/more/privacy">개인정보 처리방침</Link>에 있어요. 만 14세 이상만 로그인할 수 있어요.
        </p>
      </div>
    </main>
  );
}
