import type { Metadata } from "next";
import Link from "next/link";
import { BackButton } from "@/components/BackButton";
import { CONTACT_EMAIL } from "@/lib/contact";
import { Icon } from "../Fold";
import styles from "../more.module.css";

/*
 * 도움말(더보기 > 도움). 화면마다 할 수 있는 일을 짧게 적는다. '왜 그런가'는 자주 묻는 질문에 둔다.
 * 선택: 접지 않고 모두 펼쳐 보인다(2026-12-23 사용자 결정). 주제마다 한두 줄뿐이라 하나씩 눌러 펼치게 하면 번거롭기만 했다.
 *       자주 묻는 질문은 수가 많고 답이 길어 그대로 접는다.
 * 기능이 바뀌면 이 글도 함께 고친다.
 */

export const metadata: Metadata = { title: "도움말 · 나들이랑" };

const TOPICS: { title: string; icon: string; lines: string[] }[] = [
  {
    title: "하단 메뉴",
    icon: "M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z",
    lines: [
      "홈: 오늘 갈 만한 곳을 골라 보여 드려요.",
      "검색: 이름이나 동네 이름, 조건으로 찾아요.",
      "북마크: 담아 둔 곳이 모여 있어요.",
      "더보기: 설정과 도움말, 앱 정보가 있어요.",
    ],
  },
  {
    title: "날짜와 지역 바꾸기",
    icon: "M6 5h12a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2zM4 10h16M8 3v4M16 3v4",
    lines: ["홈은 오늘, 전국으로 열려요.", "위쪽의 날짜와 지역을 누르면 이번 주말이나 가고 싶은 지역으로 바꿀 수 있어요."],
  },
  {
    title: "조건으로 찾기",
    icon: "M11 4a7 7 0 1 1 0 14 7 7 0 0 1 0-14zM16.5 16.5L21 21",
    lines: [
      "검색에서 이름을 적거나 종류·지역·날짜를 골라 보세요.",
      "‘무료만’을 누르면 무료로 확인된 곳만 보여요. 정렬은 결과 수 옆에서 바꿔요.",
    ],
  },
  {
    title: "내 주변 보기",
    icon: "M12 5a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM12 2v3M12 19v3M2 12h3M19 12h3M12 11a1 1 0 1 0 0 2 1 1 0 0 0 0-2z",
    lines: ["지역에서 ‘내 주변’을 고르면 30km 안에 있는 곳을 찾아 드려요.", "처음 볼 때 위치를 써도 되는지 물어봐요. 동의는 더보기의 ‘내 위치 사용’에서 언제든 철회할 수 있어요."],
  },
  {
    title: "북마크하기",
    icon: "M6 4h12v17l-6-4-6 4z",
    lines: ["책갈피를 누르면 북마크에 모여요.", "더보기에서 로그인하면 휴대폰과 PC 어디서나 같은 북마크를 볼 수 있어요. 로그인하지 않으면 지금 쓰는 브라우저에만 저장돼요.", "끝나는 날이 일주일 안으로 남으면 ‘마감 임박’으로 맨 위에 올리고 홈에서도 한 줄로 알려 드려요. 푸시 알림은 보내지 않아요.", "책갈피를 한 번 더 누르면 북마크가 해제돼요. 5초 안에는 ‘되돌리기’로 되돌릴 수 있어요."],
  },
  {
    title: "길찾기",
    icon: "M12 21s7-6.2 7-11a7 7 0 1 0-14 0c0 4.8 7 11 7 11zM12 12.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z",
    lines: ["상세 화면 아래 버튼을 누르면 네이버 지도·카카오맵·구글 지도 가운데 골라 길찾기를 열 수 있어요.", "주소 아래의 ‘주소 복사’를 누르면 주소를 복사해요."],
  },
  {
    title: "공유하기",
    icon: "M12 15V4M8 8l4-4 4 4M5 13v6h14v-6",
    lines: ["상세 화면 위쪽의 공유 버튼으로 가고 싶은 곳을 친구에게 보낼 수 있어요."],
  },
  {
    title: "화면 밝기",
    icon: "M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4",
    lines: ["더보기의 화면 밝기에서 밝게, 어둡게, 기기 설정 중에 고를 수 있어요."],
  },
  ...(CONTACT_EMAIL
    ? [
        {
          title: "문의",
          icon: "M4 6h16v12H4zM4 7l8 6 8-6",
          lines: ["더보기의 문의하기를 누르면 문의 주소가 나와요. 메일 앱을 열거나 주소를 복사해 보내 주세요.", "틀린 정보는 상세 화면의 ‘정보가 달라요’로 알려 주세요."],
        },
      ]
    : []),
];

export default function HelpPage() {
  return (
    <main>
      <header className={styles.bar}>
        <BackButton fallback="/more" />
        <h1 className={styles.barTitle}>도움말</h1>
      </header>
      <div className={styles.sub}>
        <p className={styles.lead}>나들이랑에서 할 수 있는 일을 모았어요.</p>
        <ul className={styles.menu}>
          {TOPICS.map((topic) => (
            <li key={topic.title} className={styles.topic}>
              <span className={styles.icon}>
                <Icon path={topic.icon} />
              </span>
              <div className={styles.topicBody}>
                <h2 className={styles.topicTitle}>{topic.title}</h2>
                {topic.lines.map((line) => (
                  <p key={line}>{line}</p>
                ))}
              </div>
            </li>
          ))}
        </ul>
        <p className={styles.tail}>
          왜 그런지 궁금한 것은 <Link href="/more/faq">자주 묻는 질문</Link>에 있어요.
        </p>
      </div>
    </main>
  );
}
