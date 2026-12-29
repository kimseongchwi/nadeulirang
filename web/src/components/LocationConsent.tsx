"use client";

import Link from "next/link";
import { useSyncExternalStore } from "react";
import { agreeLocation, hasLocationConsent, subscribeLocation, withdrawLocation } from "@/lib/location";
import styles from "./LocationConsent.module.css";
import { CONSENT, statusButton, statusButtonPlain } from "./StatusCard";

/*
 * 위치 동의의 지금 상태. 더보기 줄의 값(LocationConsentName)과 '내 위치 사용' 화면의 내용(LocationConsent)이다.
 *
 * 선택: 동의는 이 기기에만 두므로(lib/location.ts) 서버에서 그릴 때는 '동의 안 함'으로 그리고 브라우저에서 바꾼다.
 */

function useConsent(): boolean {
  return useSyncExternalStore(subscribeLocation, hasLocationConsent, () => false);
}

export function LocationConsentName() {
  return useConsent() ? "동의함" : "동의 안 함";
}

/** 동의 화면과 이 화면이 함께 쓰는 작은 글. 약 100m로 줄여 보내는 것과 만 14세 미만 제한은 처리방침에 적혀 있어 여기서는 되풀이하지 않는다(2026-12-29 사용자 결정). */
export function ConsentNote() {
  return (
    <p className={styles.note}>
      <Link href="/more/privacy">개인정보 처리방침</Link>
    </p>
  );
}

export function LocationConsent() {
  const agreed = useConsent();
  return (
    <div className={styles.box}>
      <p className={styles.state} role="status">
        {agreed ? "내 위치 사용에 동의했어요" : "내 위치 사용에 동의하지 않았어요"}
      </p>
      <p>{CONSENT.text}</p>
      {agreed ? (
        <button type="button" className={statusButtonPlain} onClick={withdrawLocation}>
          동의 철회하기
        </button>
      ) : (
        <button type="button" className={statusButton} onClick={agreeLocation}>
          동의하기
        </button>
      )}
      {!agreed && <ConsentNote />}
    </div>
  );
}
