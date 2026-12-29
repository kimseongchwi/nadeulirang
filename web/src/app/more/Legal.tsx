import { BackButton } from "@/components/BackButton";
import styles from "./more.module.css";

/*
 * 이용약관과 개인정보 처리방침이 함께 쓰는 문서 모양: 시행일, 번호가 붙은 조항(제1조…), 문단·목록·표.
 *
 * 선택: 두 글은 접지 않는다. 누르지 않아도 모두 읽을 수 있어야 해서다.
 *       다른 화면은 해요체지만 이 두 글은 실제 약관·처리방침처럼 '~합니다'로 쓴다(2026-12-22 결정).
 *       조항은 글 옆의 데이터(terms.ts, policy.ts)로 두어 문장만 고치면 되게 한다.
 */

/** 문단(글자), 번호 목록(배열), 표. */
type Block = string | string[] | { head: string[]; rows: string[][] };

export type Clause = { title: string; body: Block[] };

/** 두 글의 시행일. 내용을 바꾸면 이 날짜도 바꾸고, 약관과 처리방침에 적은 대로 미리 알린다. */
const EFFECTIVE = "2026년 12월 29일";

/** 아직 정하지 않은 값. 출시 전에 모두 없어야 한다(이 이름으로 찾는다). */
export const UNDECIDED = "[출시 전에 정함]";

type LegalProps = { title: string; intro: string; clauses: Clause[] };

export function Legal({ title, intro, clauses }: LegalProps) {
  return (
    <main>
      <header className={styles.bar}>
        <BackButton fallback="/more" />
        <h1 className={styles.barTitle}>{title}</h1>
      </header>
      <div className={styles.sub}>
        <p className={styles.small}>시행일 {EFFECTIVE}</p>
        <article className={`${styles.menu} ${styles.legal}`}>
          <p>{intro}</p>
          {clauses.map((clause, i) => (
            <section key={clause.title}>
              <h2>
                제{i + 1}조 ({clause.title})
              </h2>
              {clause.body.map((block, j) => (
                <Body key={j} block={block} />
              ))}
            </section>
          ))}
        </article>
      </div>
    </main>
  );
}

function Body({ block }: { block: Block }) {
  if (typeof block === "string") return <p>{block}</p>;
  if (Array.isArray(block)) {
    return (
      <ol>
        {block.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ol>
    );
  }
  return (
    <table>
      <thead>
        <tr>
          {block.head.map((cell) => (
            <th key={cell} scope="col">
              {cell}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {block.rows.map((row) => (
          <tr key={row[0]}>
            {row.map((cell, i) => (
              <td key={i}>{cell}</td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
