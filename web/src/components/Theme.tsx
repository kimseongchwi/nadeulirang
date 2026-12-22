"use client";

import { useLayoutEffect, useSyncExternalStore } from "react";
import { THEME_SCRIPT, applyTheme, readTheme, saveTheme, type Theme } from "@/lib/theme";
import styles from "./Theme.module.css";

/*
 * 화면 밝기 고르기('더보기 > 화면 밝기'의 세 줄), 더보기 줄에 보이는 지금 값(ThemeName), 고른 값을 다시 붙이는 일.
 *
 * 흐름: 고른 값은 localStorage에 있다(lib/theme.ts). 버튼은 그 값을 읽어 켜진 것을 보이고, 누르면 고쳐 쓴다.
 * 선택: 서버는 localStorage를 모르므로 서버에서 그릴 때는 '기기 설정'으로 그리고, 브라우저에서 실제 값으로 바꾼다
 *       (useSyncExternalStore의 서버 값). 그래야 서버와 브라우저의 첫 그림이 같아 오류가 나지 않는다.
 *       다른 창에서 바꾼 값도 storage 사건으로 따라간다.
 */

const OPTIONS: { value: Theme; label: string; note?: string }[] = [
  { value: "system", label: "기기 설정", note: "휴대폰의 밝기 모드를 그대로 따라가요." },
  { value: "light", label: "밝게" },
  { value: "dark", label: "어둡게" },
];

const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  window.addEventListener("storage", listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", listener);
  };
}

function useTheme(): Theme {
  return useSyncExternalStore(subscribe, readTheme, () => "system" as Theme);
}

/** 더보기 줄 오른쪽의 지금 값("기기 설정"). */
export function ThemeName() {
  const theme = useTheme();
  return OPTIONS.find((option) => option.value === theme)?.label;
}

export function ThemePicker() {
  const theme = useTheme();

  function pick(value: Theme) {
    saveTheme(value);
    listeners.forEach((listener) => listener());
  }

  return (
    <div className={styles.options} role="radiogroup" aria-label="화면 밝기">
      {OPTIONS.map((option) => (
        <button
          key={option.value}
          type="button"
          role="radio"
          aria-checked={theme === option.value}
          className={styles.option}
          onClick={() => pick(option.value)}
        >
          <span className={styles.text}>
            <span className={styles.name}>{option.label}</span>
            {option.note && <span className={styles.note}>{option.note}</span>}
          </span>
          {theme === option.value && (
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M5 12.5l4.5 4.5L19 7.5" />
            </svg>
          )}
        </button>
      ))}
    </div>
  );
}

/**
 * <head>에 넣는, 고른 밝기를 그리기 전에 붙이는 스크립트(lib/theme.ts의 THEME_SCRIPT).
 * React는 화면을 그리다 <script>를 만나면 '브라우저에서는 실행되지 않는다'고 경고한다. 서버에서 처음 받은 HTML에서만
 * 실행되면 되므로, 브라우저에서 그릴 때는 type을 text/plain으로 바꿔 실행하지 않는 글로 둔다(Next.js 16 안내의 InlineScript).
 */
export function ThemeScript() {
  return (
    <script
      type={typeof window === "undefined" ? "text/javascript" : "text/plain"}
      suppressHydrationWarning
      dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }}
    />
  );
}

/**
 * 개발 서버에서만 필요한 보정. React가 개발 중에 화면을 한 번 더 붙일 때 <html>의 속성을 JSX에 있는 것만 남기고 지워서,
 * <head>의 스크립트가 붙인 data-theme이 사라진다. 그리기 전에 다시 붙인다. 배포한 화면에서는 아무것도 바뀌지 않는다.
 */
export function ThemeSync() {
  useLayoutEffect(() => applyTheme(readTheme()), []);
  return null;
}
