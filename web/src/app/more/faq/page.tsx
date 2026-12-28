import type { Metadata } from "next";
import { BackButton } from "@/components/BackButton";
import { CONTACT_EMAIL, mailto } from "@/lib/contact";
import { Contact } from "@/components/Contact";
import { Fold } from "../Fold";
import styles from "../more.module.css";

/*
 * 자주 묻는 질문(더보기 > 도움). 아직 받은 문의가 없어, 화면을 보다가 궁금해할 만한 것을 골라 적었다.
 * 답은 docs/data.md의 규칙과 지금 동작에 맞는 것만 적는다.
 */

export const metadata: Metadata = { title: "자주 묻는 질문 · 나들이랑" };

const QUESTIONS: { q: string; a: string }[] = [
  {
    q: "요금이나 운영시간을 왜 모르나요?",
    a: "받은 공공데이터에 값이 없거나, 값만 보고는 확실히 알 수 없는 곳이에요. 비어 있다고 무료로 적지 않아요. 가기 전에 전화나 공식 홈페이지로 확인해 주세요.",
  },
  {
    q: "‘출처마다 다름’은 무슨 뜻인가요?",
    a: "같은 곳인데 공공데이터마다 주소나 요금, 일정이 다르게 적혀 있다는 뜻이에요. 어느 쪽이 맞는지 저희가 정하지 않고, 값마다 그 정보를 낸 곳의 이름을 달아 모두 보여 드려요. 적힌 모양만 다르고 같은 내용이면 한 번만 보여 드려요.",
  },
  {
    q: "정보가 실제와 달라요.",
    a: `공공데이터를 받아 두었다가 보여 드려서 바뀐 내용이 늦게 반영될 수 있어요. 언제 받은 정보인지는 상세 화면의 ‘마지막 확인’에 있어요.${
      CONTACT_EMAIL ? " 틀린 내용은 상세 화면의 ‘정보가 달라요’로 알려 주세요." : ""
    }`,
  },
  {
    q: "사진 대신 그림이 나오는 곳은 뭔가요?",
    a: "누구나 쓸 수 있게 허락된 사진(공공누리 제1유형)만 보여 드려요. 그런 사진이 없으면 종류를 나타내는 그림으로 대신해요. 그림은 꾸밈이고 실제 모습이 아니에요.",
  },
  {
    q: "‘마감 임박’은 언제 붙나요?",
    a: "이미 시작했고 끝나는 날이 일주일 안으로 남았을 때 붙어요. 끝나는 날이 오늘이면 ‘오늘 마감’이라고 적어요. 한 해 내내 이어지는 전시·공연은 끝나는 날이 가까워도 붙이지 않아요. 끝나는 날이 임시로 적힌 경우가 많아서예요.",
  },
  { q: "회원 가입을 해야 하나요?", a: "아니요. 로그인 없이 모든 기능을 쓸 수 있어요. 원하면 더보기에서 카카오로 로그인할 수 있고, 내 정보에서 언제든 탈퇴할 수 있어요." },
  {
    q: "휴대폰을 바꾸면 북마크가 옮겨지나요?",
    a: "아니요. 북마크는 로그인해도 지금 쓰는 기기에만 저장돼요. 앱이나 브라우저의 데이터를 지우면 북마크도 함께 지워져요.",
  },
  { q: "지운 북마크를 되살릴 수 있나요?", a: "한 곳을 해제했다면 5초 동안 뜨는 ‘되돌리기’를 눌러 주세요. 여러 곳을 한 번에 지운 것은 되돌릴 수 없어서 지우기 전에 먼저 물어봐요." },
  {
    q: "내 위치가 저장되나요?",
    a: "아니요. ‘내 주변’을 고를 때만 약 100m 단위로 뭉갠 위치로 가까운 곳을 찾고, 서버에 저장하지 않아요.",
  },
  {
    q: "길찾기는 어느 지도로 열리나요?",
    a: "상세 화면 아래의 길찾기를 누르면 네이버 지도·카카오맵·구글 지도 가운데 고를 수 있어요. Android에서는 ‘다른 앱’을 고르면 휴대폰에 깔린 지도 앱(티맵 등)으로도 열 수 있어요. 지도에는 이곳의 이름과 위치만 넘기고 내 위치는 넘기지 않아요.",
  },
  {
    q: "‘길찾기’ 대신 ‘지도에서 찾기’라고 나와요.",
    a: "정확한 위치를 모르거나 주소가 출처마다 다른 곳이에요. 잘못된 곳으로 안내하지 않도록 지도에서 주소나 이름으로 검색해 드려요.",
  },
  { q: "인터넷이 없어도 되나요?", a: "아니요. 일정과 요금을 새로 받아 보여 드려야 해서 인터넷이 필요해요." },
  { q: "글씨를 더 크게 볼 수 있나요?", a: "네. 휴대폰 설정에서 글자 크기를 키우면 나들이랑도 함께 커져요." },
];

export default function FaqPage() {
  const contact = mailto("[나들이랑] 문의");
  return (
    <main>
      <header className={styles.bar}>
        <BackButton fallback="/more" />
        <h1 className={styles.barTitle}>자주 묻는 질문</h1>
      </header>
      <div className={styles.sub}>
        <div className={styles.menu}>
          {QUESTIONS.map((item) => (
            <Fold key={item.q} title={item.q}>
              <p>{item.a}</p>
            </Fold>
          ))}
        </div>
        {contact && CONTACT_EMAIL && (
          <div className={styles.tail}>
            찾는 답이 없으면{" "}
            <Contact email={CONTACT_EMAIL} href={contact} title="문의하기" hint="궁금한 점이나 불편한 점을 메일로 알려 주세요." className={styles.tailLink}>
              문의하기
            </Contact>
            로 알려 주세요.
          </div>
        )}
      </div>
    </main>
  );
}
