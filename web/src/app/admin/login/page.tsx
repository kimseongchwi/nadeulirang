import { Suspense } from "react";
import { Door } from "../Door";
import styles from "../admin.module.css";

/* 로그인하지 못하고 돌아왔을 때의 안내. 주소의 error 값마다 한 문장이다. */
const ERRORS: Record<string, string> = {
  setup: "카카오 로그인 설정이 없어요. 서버 설정을 확인해 주세요.",
  server: "서버에 연결하지 못했어요. 잠시 뒤 다시 시도해 주세요.",
  kakao: "카카오 인증에 실패했어요. 다시 로그인해 주세요.",
  expired: "로그인 시간이 지났어요. 다시 로그인해 주세요.",
  cancel: "로그인을 취소했어요.",
};

export default function LoginPage({ searchParams }: PageProps<"/admin/login">) {
  return (
    <Door title="나들이랑 관리자">
      <p className={styles.doorText}>관리자 계정으로 로그인해 주세요.</p>
      <Suspense>
        <Problem searchParams={searchParams} />
      </Suspense>
      {/* 링크가 아니라 폼이다. 링크는 미리 불러오다가 로그인을 시작해 버릴 수 있다. */}
      <form action="/admin/login/start" method="post" className={styles.doorForm}>
        <button className={styles.kakao}>카카오 로그인</button>
      </form>
    </Door>
  );
}

async function Problem({ searchParams }: { searchParams: PageProps<"/admin/login">["searchParams"] }) {
  const { error } = await searchParams;
  const text = typeof error === "string" && Object.hasOwn(ERRORS, error) ? ERRORS[error] : null;
  return text && <p className={styles.problem} role="alert">{text}</p>;
}
