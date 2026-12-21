import type { Metadata } from "next";
import { BackButton } from "@/components/BackButton";
import { SOURCES } from "@/lib/sources";
import styles from "../more.module.css";

/*
 * 데이터 출처(목업 '데이터 출처'). 출처는 화면마다 보여 주지 않고 이곳 한곳에 모은다(2026-11-27 결정).
 *
 * 선택: 데이터셋, 제공기관, 쓰는 곳, 이용 조건, 원본 링크를 적는다(docs/data.md '이용 조건과 출처 표기').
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
        {SOURCES.map((source) => (
          <article key={source.name} className={styles.source}>
            <h2 className={styles.sourceName}>{source.name}</h2>
            <p className={styles.small}>제공 {source.by}</p>
            <p className={styles.line}>쓰는 곳: {source.use}</p>
            <p className={styles.line}>이용 조건: {source.terms}</p>
            <a href={source.url} target="_blank" rel="noopener noreferrer" className={styles.link}>
              공공데이터포털에서 원본 보기
            </a>
          </article>
        ))}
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
