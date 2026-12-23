"use client";

import { useRef, type ReactNode } from "react";
import { SheetHead } from "./SheetHead";
import { showToast } from "./Toast";
import sheet from "./Sheet.module.css";
import styles from "./Contact.module.css";

/*
 * 문의 창(더보기 '문의하기', 상세 '정보가 달라요', 자주 묻는 질문 아래).
 *
 * 문제: 전에는 누르면 곧바로 메일 앱을 여는 링크(mailto)였다. 메일 앱이 연결되지 않은 기기(PC 등)에서는 눌러도 아무 일이 없었고,
 *       웹에서는 메일 앱이 열렸는지 알 길이 없어 실패했을 때만 안내를 띄울 수도 없다.
 * 흐름: 누르면 아래에서 창이 올라온다 → 문의 주소를 글자로 보이고 → '메일 앱 열기'(mailto)나 '주소 복사'를 고른다.
 *       주소를 복사하면 창을 닫고 알림을 띄운다(알림은 창 뒤에 있어 창이 열려 있으면 가려진다).
 * 선택: 서버·외부 서비스로 보내는 것은 여전히 없다(lib/contact.ts). 창은 다른 시트처럼 <dialog>이고 위쪽을 끌어 닫는다.
 *       주소와 mailto 주소는 서버가 만들어 넘긴다(.env는 서버에서만 읽는다).
 */

type Props = {
  /** 문의 주소(화면에 보이고 복사된다). */
  email: string;
  /** 메일 앱을 여는 주소(lib/contact.ts의 mailto). */
  href: string;
  /** 창 제목. */
  title: string;
  /** 제목 아래 한 줄 안내. */
  hint: string;
  /** 누르는 자리의 모양(쓰는 화면의 클래스). */
  className?: string;
  children: ReactNode;
};

export function Contact({ email, href, title, hint, className, children }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);

  async function copy() {
    let done = true;
    try {
      await navigator.clipboard.writeText(email);
    } catch {
      done = false;
    }
    dialog.current?.close();
    showToast(done ? "문의 주소를 복사했어요" : "주소를 복사하지 못했어요");
  }

  return (
    <>
      <button type="button" className={`${styles.trigger} ${className ?? ""}`} onClick={() => dialog.current?.showModal()}>
        {children}
      </button>
      <dialog
        ref={dialog}
        className={sheet.sheet}
        aria-label={title}
        // 창 바깥(어두운 곳)을 누르면 닫는다.
        onClick={(event) => event.target === event.currentTarget && dialog.current?.close()}
      >
        <div className={sheet.sheetBody}>
          <SheetHead title={title} />
          <p className={styles.hint}>{hint}</p>
          <p className={styles.email}>{email}</p>
          <div className={styles.buttons}>
            <a href={href} className={styles.primary} onClick={() => dialog.current?.close()}>
              메일 앱 열기
            </a>
            <button type="button" className={styles.secondary} onClick={copy}>
              주소 복사
            </button>
          </div>
          <p className={styles.note}>메일 앱이 열리지 않으면 주소를 복사해 쓰시는 메일에서 보내 주세요.</p>
        </div>
      </dialog>
    </>
  );
}
