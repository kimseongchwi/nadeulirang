import { cookies } from "next/headers";
import { Suspense } from "react";
import { callApi, SESSION_COOKIE } from "@/lib/admin";
import { Door } from "../Door";
import styles from "../admin.module.css";
import { CopyId } from "./CopyId";

/* 관리자가 아닌 계정으로 관리 화면에 들어오려 했을 때. 관리자가 사용자 목록에서 찾을 수 있게 본인의 번호를 보여 준다. */
export default function DeniedPage() {
  return (
    <Door title="관리자로 등록되지 않은 계정이에요" mood="puzzled">
      <Suspense>
        <MyId />
      </Suspense>
      <form action="/admin/login/start" method="post" className={styles.doorForm}>
        <input type="hidden" name="switch" value="1" />
        <button className={styles.wide}>다른 계정으로 로그인</button>
      </form>
    </Door>
  );
}

async function MyId() {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  const res = token ? await callApi("/me", {}, token) : null;
  if (!res?.ok) return null;
  const id = String(((await res.json()) as { kakaoId: number }).kakaoId);
  return (
    <>
      <p className={styles.doorText}>관리자에게 아래 번호를 알려 주고 권한을 받아 주세요.</p>
      <div className={styles.idBox}>
        <div>
          <div className={styles.idLabel}>내 카카오 회원번호</div>
          <div className={styles.idValue}>{id}</div>
        </div>
        <CopyId id={id} />
      </div>
    </>
  );
}
