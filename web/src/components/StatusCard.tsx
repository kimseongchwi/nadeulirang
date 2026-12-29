import type { ReactNode } from "react";
import { Spot } from "./Scene";
import styles from "./StatusCard.module.css";

/*
 * 상태 카드(새 시안 '상태 모음'): 가운데에 들이 그림(상황마다 표정과 작은 그림이 다르다), 제목, 설명, 아래로 쌓는 버튼.
 * 목록·상세 자리에 그대로 들어간다. 카드 바탕 없이 화면 바탕 위에 둔다.
 *
 * 선택: 서버 화면과 브라우저 부품 어디서나 쓰도록 상태(훅)를 두지 않는다. 버튼은 부르는 쪽이 넣는다
 *       (서버가 그린 화면은 RetryButton, 브라우저에서 받다 실패한 것은 그 부품의 다시 받기).
 *       문장은 OFFLINE·FAILED에 모아 둬서 화면마다 같은 말을 쓴다.
 */

/** 상태마다의 그림(Scene.tsx의 Spot). */
const SPOTS = { offline: "offline", error: "fail", location: "location", consent: "consent", missing: "missing" } as const;

const WARN_ICON = "M12 4l9 16H3zM12 10v4M12 17h.01";

/** 인터넷이 끊겼을 때와 서버에서 받지 못했을 때의 문장. */
export const OFFLINE = { icon: "offline", title: "인터넷에 연결되지 않았어요", text: "연결을 확인한 뒤 다시 시도해 주세요." } as const;
export const FAILED = { icon: "error", title: "정보를 불러오지 못했어요", text: "잠시 뒤 다시 시도해 주세요." } as const;

/** 없는 곳(지워졌거나 잘못된 주소). */
export const MISSING = { icon: "missing", title: "찾는 곳이 없어요", text: "주소가 바뀌었거나 더는 안내하지 않는 곳이에요." } as const;

/** 위치를 쓰기 전에 받는 동의(내 주변을 처음 볼 때, 더보기 > 내 위치 사용). 하는 일이 바뀌면 처리방침 제2조도 고친다. */
export const CONSENT = {
  icon: "consent",
  title: "내 위치를 써도 될까요?",
  text: "가까운 곳을 찾고 거리를 보여 드리는 데만 써요. 위치는 약 100m 단위로 줄여 서버로 보내고, 저장하지 않아요. 동의하지 않아도 지역을 골라서 볼 수 있어요.",
} as const;

/** 내 주변을 볼 수 없을 때(목업 '위치 권한 없음'과, 위치를 찾지 못했거나 우리나라 밖일 때). */
export const LOCATION = {
  denied: {
    icon: "location",
    title: "위치를 쓸 수 없어요",
    text: "내 주변을 보려면 위치를 허용해 주세요. 주소창 옆 아이콘을 눌러 사이트 권한에서 켤 수 있어요. 휴대폰은 기기의 위치도 켜져 있어야 해요. 지역을 골라서 볼 수도 있어요.",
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

type Props = { icon: keyof typeof SPOTS; title: string; text: string; children?: ReactNode };

export function StatusCard({ icon, title, text, children }: Props) {
  return (
    <div className={styles.card} role="status">
      <Spot kind={SPOTS[icon]} />
      <h2 className={`${styles.title} title-font`}>{title}</h2>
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
        <path d={WARN_ICON} />
      </svg>
      <p>{children}</p>
    </div>
  );
}
