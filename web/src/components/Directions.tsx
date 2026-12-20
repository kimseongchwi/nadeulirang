"use client";

import { useRef, useSyncExternalStore } from "react";
import sheet from "./Sheet.module.css";
import styles from "./Directions.module.css";

/*
 * 상세의 길찾기(목업 상세 2종의 맨 위 큰 버튼, 2026-12-11 결정 '주소를 지도 앱에 넘김, 앱 안 지도 없음').
 *
 * 문제: 앱 안에 지도를 두지 않는다. 대신 쓰는 사람이 늘 쓰는 지도로 이 곳까지의 길을 넘겨 준다.
 * 흐름: 길찾기를 누르면 시트가 열린다 → 지도를 고른다 → 그 지도의 길찾기 주소로 간다(목적지는 이 곳의 이름과 좌표).
 * 선택: 지도마다 공식 문서에 있는 주소만 쓴다(2026-12-20 확인).
 *       - 카카오맵: https://map.kakao.com/link/to/이름,위도,경도 (apis.map.kakao.com/web/guide 의 '지도 URL')
 *       - 구글 지도: https://www.google.com/maps/dir/?api=1&destination=위도,경도 (Google Maps URLs. Android에 앱이 있으면 앱으로 열린다)
 *       - 기기 지도 앱: geo:0,0?q=위도,경도(이름) (Android 공통 인텐트). Android에서만 보인다. PC·iPhone에서는 열리지 않아서다.
 *       네이버 지도는 공식 문서를 찾지 못해 넣지 않았다.
 *       목적지만 넘기고 내 위치는 넘기지 않는다. 출발지는 지도가 스스로 정한다.
 *       좌표가 없거나 주소가 출처마다 다르면 부르는 쪽(상세)이 이 버튼을 그리지 않는다.
 */

type Props = { name: string; latitude: number; longitude: number; address: string | null };

/** 이 기기가 Android인가. 서버에서 그릴 때는 모른다(false). */
function useAndroid(): boolean {
  return useSyncExternalStore(
    () => () => {},
    () => /Android/i.test(navigator.userAgent),
    () => false,
  );
}

export function Directions({ name, latitude, longitude, address }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const android = useAndroid();
  // 카카오맵 주소는 쉼표로 이름과 좌표를 나누므로, 이름 안의 쉼표는 띄어쓰기로 바꾼다.
  const label = name.replace(/[,()]/g, " ").trim() || "목적지";
  const at = `${latitude},${longitude}`;
  const maps = [
    { name: "카카오맵", href: `https://map.kakao.com/link/to/${encodeURIComponent(label)},${at}` },
    { name: "구글 지도", href: `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(at)}` },
  ];

  return (
    <>
      <button type="button" className={styles.button} onClick={() => dialog.current?.showModal()}>
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M12 21s7-6.2 7-11a7 7 0 1 0-14 0c0 4.8 7 11 7 11zM12 12.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z" />
        </svg>
        길찾기
      </button>
      <dialog
        ref={dialog}
        className={sheet.sheet}
        aria-label="길찾기"
        onClick={(event) => event.target === event.currentTarget && dialog.current?.close()}
      >
        <div className={sheet.sheetBody}>
          <div className={sheet.handle} aria-hidden="true" />
          <div className={sheet.sheetHead}>
            <h2 className={sheet.sheetTitle}>어느 지도로 갈까요?</h2>
          </div>
          <p className={sheet.hint}>
            {name}
            {address && ` · ${address}`}
          </p>
          <div className={styles.list}>
            {maps.map((map) => (
              <a key={map.name} href={map.href} target="_blank" rel="noopener noreferrer" className={styles.map}>
                {map.name}
                <span aria-hidden="true">›</span>
              </a>
            ))}
            {android && (
              <a href={`geo:0,0?q=${at}(${encodeURIComponent(label)})`} className={styles.map}>
                다른 지도 앱
                <span aria-hidden="true">›</span>
              </a>
            )}
          </div>
          <p className={sheet.hint}>지도의 위치가 실제와 다를 수 있어요. 가기 전에 주소를 함께 확인해 주세요.</p>
          <button type="button" className={styles.cancel} onClick={() => dialog.current?.close()}>
            닫기
          </button>
        </div>
      </dialog>
    </>
  );
}
