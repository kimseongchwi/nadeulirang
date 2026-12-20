/*
 * 화면 밝기 설정(더보기 > 화면: 기기 설정 따름·밝게·어둡게).
 *
 * 문제: 고른 값은 이 기기에만 둔다(서버로 보내지 않는다, 2026-12-11 결정). 그런데 서버가 그린 화면에는 그 값이 없어서,
 *       그냥 두면 기기 설정 색으로 먼저 그려졌다가 바뀌며 깜박인다.
 * 흐름: 고르면 localStorage와 <html data-theme>에 적는다 → 다음에 열 때는 <head>의 작은 스크립트(THEME_SCRIPT)가
 *       화면을 그리기 전에 localStorage를 읽어 data-theme을 붙인다 → CSS(globals.css)가 그 값으로 색을 고른다.
 * 선택: Next.js 16 안내('Preventing flash before hydration'의 Themes)를 따랐다. 쿠키에 두면 서버가 요청마다 읽어야 해서 쓰지 않는다.
 *       '기기 설정 따름'은 값을 지우는 것이다(data-theme 없음).
 */

export type Theme = "system" | "light" | "dark";

export const THEME_KEY = "theme";

/** <head>에서 그리기 전에 도는 스크립트. localStorage를 못 쓰는 브라우저에서는 아무 일도 하지 않는다. */
export const THEME_SCRIPT = `(function(){try{var t=localStorage.getItem("${THEME_KEY}");if(t==="light"||t==="dark")document.documentElement.setAttribute("data-theme",t)}catch(e){}})()`;

export function readTheme(): Theme {
  try {
    const value = localStorage.getItem(THEME_KEY);
    return value === "light" || value === "dark" ? value : "system";
  } catch {
    return "system";
  }
}

export function applyTheme(theme: Theme): void {
  const root = document.documentElement;
  if (theme === "system") root.removeAttribute("data-theme");
  else root.setAttribute("data-theme", theme);
}

export function saveTheme(theme: Theme): void {
  try {
    if (theme === "system") localStorage.removeItem(THEME_KEY);
    else localStorage.setItem(THEME_KEY, theme);
  } catch {
    // 저장하지 못해도 지금 화면에는 적용한다.
  }
  applyTheme(theme);
}
