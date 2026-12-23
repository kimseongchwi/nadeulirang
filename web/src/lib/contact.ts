/*
 * 문의(더보기 '문의하기', 상세 '정보가 달라요', 개인정보 처리방침 '문의').
 *
 * 선택: 문의는 이메일로 받는다(2026-12-21 사용자 선택). 누르면 문의 창(components/Contact.tsx)이 뜨고 거기서 메일 앱을 열거나(mailto)
 *       주소를 복사한다(2026-12-23, 메일 앱이 없는 기기에서 눌러도 아무 일이 없던 것을 고침). 서버·외부 서비스에
 *       아무것도 보내지 않으므로 따로 모으는 개인정보가 없다.
 *       주소는 web/.env의 CONTACT_EMAIL 하나에 둔다(Git에 올리지 않음). 비어 있으면
 *       문의 줄과 버튼을 숨긴다. 서버에서만 읽으며, 빌드할 때의 값이 정적 화면(더보기 등)에 들어간다.
 */
export const CONTACT_EMAIL: string | null = process.env.CONTACT_EMAIL?.trim() || null;

/** 메일 앱을 여는 주소. 제목·본문은 RFC 6068대로 글자마다 인코딩한다(띄어쓰기는 %20, 줄바꿈은 %0D%0A). */
export function mailto(subject: string, body?: string): string | null {
  if (!CONTACT_EMAIL) return null;
  const params = [`subject=${encodeURIComponent(subject)}`];
  if (body) params.push(`body=${encodeURIComponent(body.replaceAll("\n", "\r\n"))}`);
  return `mailto:${CONTACT_EMAIL}?${params.join("&")}`;
}
