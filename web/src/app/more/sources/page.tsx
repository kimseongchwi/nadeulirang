import type { Metadata } from "next";
import { BackButton } from "@/components/BackButton";
import { SOURCES } from "@/lib/sources";
import { Fold } from "../Fold";
import { Updated } from "../Updated";
import styles from "../more.module.css";

/*
 * 데이터 출처(목업 '데이터 출처'). 출처는 화면마다 보여 주지 않고 이곳 한곳에 모은다(2026-11-27 결정).
 *
 * 선택: 데이터셋과 제공기관은 접혀 있어도 보이고, 누르면 쓰는 곳·이용 조건·원본 링크가 펼쳐진다.
 *       업데이트 날짜는 그 데이터를 마지막으로 받은 날이다(Updated). 곳마다 받은 날은 상세의 '마지막 확인'에 있다.
 *       데이터셋, 제공기관, 쓰는 곳, 이용 조건, 원본 링크를 적는다(docs/data.md '이용 조건과 출처 표기').
 *       표준데이터 2종은 지방자치단체 등이 각자 올린 것을 모은 것이라 항목마다 제공기관이 다르다
 *       (2026-12-20 로컬 DB: 박물관 214개 기관, 축제 24개 기관). 그래서 기관 하나를 적지 않는다.
 */

export const metadata: Metadata = { title: "데이터 출처 · 나들이랑" };

export default function SourcesPage() {
  return (
    <main>
      <header className={styles.bar}>
        <BackButton fallback="/more" />
        <h1 className={styles.barTitle}>데이터 출처</h1>
      </header>
      <div className={styles.sub}>
        <p className={styles.lead}>
          나들이랑의 정보는 아래 공공데이터에서 받아요. 받은 값의 뜻을 바꾸지 않고, 원천에 없는 값은 미확인으로 보여 드려요.
        </p>
        <div className={styles.menu}>
          {SOURCES.map((source) => (
            <Fold key={source.name} title={source.name} note={<>{source.by}<Updated source={source.id} before=" · " /></>}>
              <p>쓰는 곳: {source.use}</p>
              <p>이용 조건: {source.terms}</p>
              <a href={source.url} target="_blank" rel="noopener noreferrer" className={styles.link}>
                공공데이터포털에서 원본 보기
              </a>
            </Fold>
          ))}
        </div>
        <p className={styles.small}>
          업데이트 날짜는 그 데이터를 마지막으로 받은 날이에요. 곳마다 언제 받았는지는 상세 화면의 ‘마지막 확인’에 있어요.
        </p>
        <p className={styles.small}>
          사진은 한국관광공사 TourAPI의 공공누리 제1유형 사진만 쓰고, 편집하지 않아요.{" "}
          <a href="https://www.kogl.or.kr/info/licenseType1.do" target="_blank" rel="noopener noreferrer">
            공공누리 제1유형 안내
          </a>
        </p>
      </div>
    </main>
  );
}
