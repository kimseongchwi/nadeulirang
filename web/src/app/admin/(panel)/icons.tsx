import type { ReactNode } from "react";

/* 관리자 화면의 선 아이콘(목업의 그림 그대로). */
const PATHS = {
  home: <path d="M4 19V11M10 19V5M16 19v-6M21 19H3" />,
  list: (
    <>
      <path d="M12 21s7-6.2 7-11.5A7 7 0 0 0 5 9.5C5 14.8 12 21 12 21z" />
      <circle cx="12" cy="9.5" r="2.5" />
    </>
  ),
  old: <path d="M4 8h16v12H4zM3 4h18v4H3zM10 12h4" />,
  sync: <path d="M20 11a8 8 0 0 0-14.5-4L3 9.5M3 4v5.5h5.5M4 13a8 8 0 0 0 14.5 4l2.5-2.5M21 20v-5.5h-5.5" />,
  me: (
    <>
      <circle cx="12" cy="8" r="4" />
      <path d="M4 21c1-4.5 4-6 8-6s7 1.5 8 6" />
    </>
  ),
  go: <path d="M9 6l6 6-6 6" />,
  back: <path d="M15 6l-6 6 6 6" />,
  search: (
    <>
      <circle cx="11" cy="11" r="7" />
      <path d="M21 21l-4.3-4.3" />
    </>
  ),
  open: <path d="M14 4h6v6M20 4l-9 9M18 14v6H4V6h6" />,
  app: <path d="M4 11l8-7 8 7v9h-5v-6H9v6H4z" />,
  out: <path d="M10 4H4v16h6M15 8l4 4-4 4M19 12H9" />,
} satisfies Record<string, ReactNode>;

export type IconName = keyof typeof PATHS;

export function Icon({ name, size = 18 }: { name: IconName; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ flex: "none" }}>
      {PATHS[name]}
    </svg>
  );
}
