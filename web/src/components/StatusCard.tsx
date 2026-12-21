import type { ReactNode } from "react";
import styles from "./StatusCard.module.css";

/*
 * 상태 카드(목업 최종판 '상태 모음'): 가운데 맞춘 둥근 아이콘, 제목, 설명, 아래로 쌓는 버튼. 목록·상세 자리에 그대로 들어간다.
 * 받지 못함(서버 문제)만 아이콘을 경고 색으로 그리고, 나머지는 주 색이다.
 *
 * 선택: 서버 화면과 브라우저 부품 어디서나 쓰도록 상태(훅)를 두지 않는다. 버튼은 부르는 쪽이 넣는다
 *       (서버가 그린 화면은 RetryButton, 브라우저에서 받다 실패한 것은 그 부품의 다시 받기).
 *       문장은 OFFLINE·FAILED에 모아 둬서 화면마다 같은 말을 쓴다.
 */

const ICONS = {
  offline: "M3 9a14 14 0 0 1 18 0M6.5 12.5a9 9 0 0 1 11 0M10 16a4 4 0 0 1 4 0M12 19.5h.01M4 4l16 16",
  error: "M12 4l9 16H3zM12 10v4M12 17h.01",
  location: "M12 21s7-6.2 7-11a7 7 0 1 0-14 0c0 4.8 7 11 7 11zM12 12.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z",
  missing: "M11 4a7 7 0 1 1 0 14 7 7 0 0 1 0-14zM16.5 16.5L21 21M8.5 8.5l5 5M13.5 8.5l-5 5",
};

/** 인터넷이 끊겼을 때와 서버에서 받지 못했을 때의 문장. */
export const OFFLINE = { icon: "offline", title: "인터넷에 연결되지 않았어요", text: "연결을 확인한 뒤 다시 시도해 주세요." } as const;
export const FAILED = { icon: "error", title: "정보를 불러오지 못했어요", text: "잠시 뒤 다시 시도해 주세요." } as const;

/** 없는 곳(지워졌거나 잘못된 주소). */
export const MISSING = { icon: "missing", title: "찾는 곳이 없어요", text: "주소가 바뀌었거나 더는 안내하지 않는 곳이에요." } as const;

/** 내 주변을 볼 수 없을 때(목업 '위치 권한 없음'과, 위치를 찾지 못했거나 우리나라 밖일 때). */
export const LOCATION = {
  denied: {
    icon: "location",
    title: "위치를 쓸 수 없어요",
    text: "내 주변을 보려면 기기 설정에서 위치를 허용해 주세요. 지역을 골라서 볼 수도 있어요.",
  },
  unsupported: {
    icon: "location",
    title: "위치를 쓸 수 없어요",
    text: "이 브라우저에서는 위치를 쓸 수 없어요. 지역을 골라서 볼 수 있어요.",
  },
  outside: {
    icon: "location",
    title: "우리나라 밖에 있어요",
    text: "내 주변은 우리나라 안에서만 볼 수 있어요. 지역을 골라서 볼 수 있어요.",
  },
  unavailable: {
    icon: "location",
    title: "위치를 찾지 못했어요",
    text: "잠시 뒤 다시 시도해 주세요. 지역을 골라서 볼 수도 있어요.",
  },
} as const;

type Props = { icon: keyof typeof ICONS; title: string; text: string; children?: ReactNode };

export function StatusCard({ icon, title, text, children }: Props) {
  return (
    <div className={styles.card} role="status">
      <span className={icon === "error" ? styles.iconWarn : styles.icon}>
        <svg
          width="28"
          height="28"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.75"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d={ICONS[icon]} />
        </svg>
      </span>
      <h2 className={styles.title}>{title}</h2>
      <p className={styles.text}>{text}</p>
      {children && <div className={styles.actions}>{children}</div>}
    </div>
  );
}

/** 상태 카드의 버튼 모양. 버튼·링크 어디에나 className으로 쓴다. 둘째 버튼은 statusButtonPlain(테두리만). */
export const statusButton = styles.button;
export const statusButtonPlain = styles.plain;

/** 행사 정보가 늦어질 때 목록과 상세 위쪽에 두는 안내(목업 '갱신 지연'). */
export function StaleNotice({ children }: { children: ReactNode }) {
  return (
    <div className={styles.stale} role="note">
      <svg
        width="20"
        height="20"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d={ICONS.error} />
      </svg>
      <p>{children}</p>
    </div>
  );
}
