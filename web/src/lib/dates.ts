/*
 * 화면에서 쓰는 날짜 계산. 날짜는 모두 "yyyy-MM-dd" 글자로 다루고, 기준은 서울 날짜다.
 *
 * 문제: 서버가 어느 시간대에 있든 '오늘'은 서울의 오늘이어야 한다. Date 객체를 그대로 쓰면 서버 시간대에 따라 하루가 어긋난다.
 * 선택: 날짜만 필요하므로 시각을 버리고, 계산은 UTC 자정에 맞춘 Date로 한다(시간대가 끼어들지 않는다).
 */

const WEEKDAYS = ["일", "월", "화", "수", "목", "금", "토"];

/** 지금 서울의 날짜. */
export function seoulToday(now: Date = new Date()): string {
  // en-CA는 yyyy-MM-dd 모양으로 적는다.
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul" }).format(now);
}

function toUtc(date: string): Date {
  return new Date(`${date}T00:00:00Z`);
}

function fromUtc(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export function addDays(date: string, days: number): string {
  const d = toUtc(date);
  d.setUTCDate(d.getUTCDate() + days);
  return fromUtc(d);
}

/** 0(일)~6(토) */
export function weekday(date: string): number {
  return toUtc(date).getUTCDay();
}

/** b가 a보다 며칠 뒤인가. */
export function daysBetween(a: string, b: string): number {
  return Math.round((toUtc(b).getTime() - toUtc(a).getTime()) / 86_400_000);
}

/** 달력에 있는 날짜인가(2월 30일 같은 값은 아니다). */
export function isDate(text: string | undefined): text is string {
  return (
    text !== undefined &&
    /^\d{4}-\d{2}-\d{2}$/.test(text) &&
    !Number.isNaN(toUtc(text).getTime()) &&
    fromUtc(toUtc(text)) === text
  );
}

/**
 * 이번 주말: 다가오는 토요일과 일요일.
 * 오늘이 토요일이면 오늘과 내일, 일요일이면 오늘 하루다(지나간 토요일은 넣지 않는다).
 */
export function thisWeekend(today: string): { from: string; to: string } {
  const day = weekday(today);
  if (day === 0) return { from: today, to: today };
  const saturday = addDays(today, 6 - day);
  return { from: saturday, to: addDays(saturday, 1) };
}

/** 이번 달: 오늘부터 이 달 마지막 날까지. */
export function thisMonth(today: string): { from: string; to: string } {
  const [year, month] = today.split("-").map(Number);
  // 다음 달 0일 = 이 달 마지막 날.
  const last = new Date(Date.UTC(year, month, 0));
  return { from: today, to: fromUtc(last) };
}

/** "12.16 (수)" */
export function shortDate(date: string): string {
  const [, month, day] = date.split("-");
  return `${Number(month)}.${Number(day)} (${WEEKDAYS[weekday(date)]})`;
}

/** "12월 22일 화요일". 홈 위쪽에 적는다. */
export function longDate(date: string): string {
  const [, month, day] = date.split("-");
  return `${Number(month)}월 ${Number(day)}일 ${WEEKDAYS[weekday(date)]}요일`;
}

/** "12.10 (목) ~ 12.16 (수)". 하루면 한 번만 적는다. */
export function dateRange(from: string, to: string): string {
  return from === to ? shortDate(from) : `${shortDate(from)} ~ ${shortDate(to)}`;
}

/**
 * 남은 기간 꼬리표(기획서 2장): '오늘 마감', '3일 남음', '토요일부터', '9일 뒤 시작'.
 * 한 달 넘게 남은 것에는 붙이지 않는다(노란 꼬리표는 조금만 쓴다).
 */
/**
 * 한 해 내내(1.1~12.31, 364일) 또는 그보다 길게 이어지는 일정인가. 원천이 상설 전시의 끝을 연말(12.31)로 적어 두는 일이 많아(2020년에 시작한 전시도 있다),
 * 이런 곳에는 '8일 남음'·'마감 임박'을 달지 않는다. 날짜는 원천 값 그대로 보인다(2026-12-23 결정).
 */
export function isLongRun(start: string | null, end: string | null): boolean {
  return start !== null && end !== null && daysBetween(start, end) >= 364;
}

export function remainingBadge(
  start: string | null,
  end: string | null,
  today: string,
): string | null {
  if (!start || !end) return null;
  if (start > today) {
    const until = daysBetween(today, start);
    // 한 주 안이면 요일로 적는다(목업 최종판 '토요일부터').
    if (until === 1) return "내일부터";
    if (until <= 6) return `${WEEKDAYS[weekday(start)]}요일부터`;
    return `${until}일 뒤 시작`;
  }
  const left = daysBetween(today, end);
  if (left < 0 || isLongRun(start, end)) return null;
  if (left === 0) return "오늘 마감";
  return left <= 30 ? `${left}일 남음` : null;
}

/** "2026.12.12 (토)". 상세에서 해까지 적는다. */
export function fullDate(date: string): string {
  const [year, month, day] = date.split("-");
  return `${year}.${Number(month)}.${Number(day)} (${WEEKDAYS[weekday(date)]})`;
}

/** "12.22". 받은 시각(ISO 시각)의 서울 날짜. 올해가 아니면 "2026.12.22"로 적는다. */
export function updatedDate(iso: string, today: string): string {
  const [year, month, day] = seoulToday(new Date(iso)).split("-");
  const date = `${Number(month)}.${Number(day)}`;
  return today.startsWith(year) ? date : `${year}.${date}`;
}

/** "12.13 (일) 09:00". 받은 시각(ISO 시각)을 서울 시각으로 적는다. */
export function checkedTime(iso: string): string {
  const at = new Date(iso);
  const time = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Seoul",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(at);
  return `${shortDate(seoulToday(at))} ${time}`;
}
