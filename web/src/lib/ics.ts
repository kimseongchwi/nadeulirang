import { addDays } from "./dates";

/*
 * 일정 파일(.ics) 만들기. 상세의 '일정에 넣기'가 쓴다.
 *
 * 문제: 달력 앱마다 넣는 방법이 다르다. 외부 서비스 없이 어느 달력에나 넣을 수 있게, 달력의 공통 형식(iCalendar, RFC 5545)으로
 *       일정 하나를 만들어 기기에 넘긴다. 기기가 달력 앱으로 연다.
 * 선택: 행사 기간을 '하루 종일' 일정으로 넣는다(시각은 원천마다 문장이라 해석하지 않는다).
 *       RFC 5545에서 하루 종일 일정의 끝(DTEND)은 그날을 포함하지 않으므로 마지막 날 다음 날로 적는다.
 *       글자의 \ ; , 줄바꿈은 규칙대로 \로 감싸고, 한 줄이 75바이트를 넘으면 접는다(한글은 한 글자가 3바이트).
 */

export type CalendarEvent = {
  uid: string;
  title: string;
  /** 첫날과 마지막 날(yyyy-MM-dd, 마지막 날 포함). */
  start: string;
  end: string;
  location: string | null;
  url: string;
  note: string;
};

function escape(text: string): string {
  return text.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
}

/** 75바이트(UTF-8)마다 줄을 접는다. 이어지는 줄은 빈칸 하나로 시작한다. 글자 중간에서 자르지 않는다. */
export function fold(line: string): string {
  const encoder = new TextEncoder();
  const parts: string[] = [];
  let current = "";
  let bytes = 0;
  for (const char of line) {
    const size = encoder.encode(char).length;
    // 이어지는 줄은 앞의 빈칸 1바이트를 빼고 74바이트까지다.
    const limit = parts.length === 0 ? 75 : 74;
    if (bytes + size > limit) {
      parts.push(current);
      current = "";
      bytes = 0;
    }
    current += char;
    bytes += size;
  }
  parts.push(current);
  return parts.join("\r\n ");
}

function day(date: string): string {
  return date.replace(/-/g, "");
}

function stamp(now: Date): string {
  return now.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
}

export function buildIcs(event: CalendarEvent, now: Date = new Date()): string {
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//nadeulirang//KO",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "BEGIN:VEVENT",
    `UID:${event.uid}`,
    `DTSTAMP:${stamp(now)}`,
    `DTSTART;VALUE=DATE:${day(event.start)}`,
    `DTEND;VALUE=DATE:${day(addDays(event.end, 1))}`,
    `SUMMARY:${escape(event.title)}`,
    ...(event.location ? [`LOCATION:${escape(event.location)}`] : []),
    `URL:${event.url}`,
    `DESCRIPTION:${escape(event.note)}`,
    "END:VEVENT",
    "END:VCALENDAR",
  ];
  return lines.map(fold).join("\r\n") + "\r\n";
}
