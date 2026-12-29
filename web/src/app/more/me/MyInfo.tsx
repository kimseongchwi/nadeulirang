"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { markLoginDevice } from "@/lib/login-device";
import { detachSaved, forgetSynced } from "@/lib/saved";
import { syncSaved } from "@/lib/saved-sync";
import more from "../more.module.css";
import { useMe } from "../useMe";
import styles from "./me.module.css";

const DATE = new Intl.DateTimeFormat("ko-KR", { timeZone: "Asia/Seoul", year: "numeric", month: "long", day: "numeric" });

/*
 * 로그인한 사람의 정보, 로그아웃, 회원 탈퇴.
 * 관리자는 탈퇴할 수 없어 버튼을 보이지 않는다(Spring도 막는다).
 * 로그아웃은 보내지 않은 북마크를 먼저 계정에 보내고, 이 기기에서는 지운다. 같은 기기를 다른 사람이 쓸 수 있어서다. 계정에는 남는다.
 * 탈퇴는 되돌릴 수 없어 확인 창에서 한 번 묻는다. 끝나면 화면을 새로 열어 숨겨 둔 화면에 앞의 정보가 남지 않게 한다.
 */
export function MyInfo() {
  const me = useMe(true);
  const dialog = useRef<HTMLDialogElement>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");

  if (me === undefined) return <p className={more.lead} role="status">불러오는 중이에요.</p>;
  if (me === "error") return <p className={more.lead} role="alert">내 정보를 불러오지 못했어요. 잠시 뒤 다시 열어 주세요.</p>;
  if (me === null) return (
    <p className={more.lead}>로그인되어 있지 않아요. <Link href="/more/login" className={more.tailLink}>로그인하기</Link></p>
  );

  async function logout(form: HTMLFormElement) {
    setBusy(true);
    if ((await syncSaved()) === "ok") forgetSynced();
    markLoginDevice(false);
    form.submit();
  }

  async function withdraw() {
    setBusy(true);
    setProblem("");
    const status = await fetch("/admin/withdraw", { method: "POST" }).then((res) => res.status, () => 0);
    if (status === 204 || status === 401) {
      detachSaved();
      markLoginDevice(false);
      location.replace("/more");
      return;
    }
    setBusy(false);
    setProblem(status === 409 ? "관리자는 탈퇴할 수 없어요." : "탈퇴하지 못했어요. 잠시 뒤 다시 시도해 주세요.");
  }

  return (
    <>
      <dl className={`${more.menu} ${styles.info}`}>
        <div><dt>로그인 방법</dt><dd>카카오</dd></div>
        {me.admin && <div><dt>권한</dt><dd>관리자</dd></div>}
        <div><dt>가입일</dt><dd>{DATE.format(new Date(me.createdAt))}</dd></div>
        <div><dt>북마크</dt><dd>로그인한 모든 기기에 연동</dd></div>
        <div><dt>최근 로그인</dt><dd>{DATE.format(new Date(me.lastLoginAt))}</dd></div>
      </dl>
      <form
        action="/admin/logout?from=app"
        method="post"
        onSubmit={(event) => {
          event.preventDefault();
          logout(event.currentTarget);
        }}
      >
        <button className={styles.logout} disabled={busy}>로그아웃</button>
      </form>
      <p className={styles.why}>로그아웃하면 이 기기에서는 북마크가 보이지 않아요. 계정에는 남아 있어서 다시 로그인하면 돌아와요.</p>
      {!me.admin && (
        <button type="button" className={styles.withdraw} onClick={() => dialog.current?.showModal()}>
          회원 탈퇴
        </button>
      )}
      <dialog
        ref={dialog}
        className={styles.dialog}
        role="alertdialog"
        aria-labelledby="withdraw-title"
        onClick={(event) => event.target === event.currentTarget && dialog.current?.close()}
      >
        <div className={styles.dialogBody}>
          <h2 id="withdraw-title" className="title-font">정말 탈퇴할까요?</h2>
          <p>회원 정보와 계정에 저장된 북마크, 로그인 기록이 바로 지워지고 되돌릴 수 없어요. 이 기기의 북마크는 그대로 남아요.</p>
          {problem && <p role="alert" className={styles.problem}>{problem}</p>}
          <div className={styles.dialogButtons}>
            <button type="button" className={styles.cancel} onClick={() => dialog.current?.close()} autoFocus>취소</button>
            <button type="button" className={styles.confirm} onClick={withdraw} disabled={busy}>탈퇴하기</button>
          </div>
        </div>
      </dialog>
    </>
  );
}
