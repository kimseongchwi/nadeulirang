import Link from "next/link";
import type { ReactNode } from "react";
import { MarkDevice } from "../MarkDevice";
import { Back } from "./Back";
import styles from "./panel.module.css";

/* 관리자 화면이 함께 쓰는 조각: 제목 줄, 카드, 표(PC)와 줄 목록(휴대폰), 꼬리표, 탭, 쪽 넘기기. */

export type Tone = "bad" | "blue" | "good" | "check";

export function Chip({ tone, children }: { tone?: Tone; children: ReactNode }) {
  return <span className={styles.chip} data-tone={tone}>{children}</span>;
}

export const Sub = ({ children }: { children: ReactNode }) => <span className={styles.sub}>{children}</span>;

export function Title({ back, chip, actions, children }: { back?: string; chip?: ReactNode; actions?: ReactNode; children: ReactNode }) {
  return (
    <div className={styles.titleRow}>
      {/* 제목은 데이터를 받은 뒤에만 나온다. 곧 관리자로 확인됐다는 뜻이다. */}
      <MarkDevice />
      <div className={styles.titleLeft}>
        {back && (
          <Back href={back} />
        )}
        <h1 className={`${styles.title} title-font`}>{children}</h1>
        {chip}
      </div>
      {actions && <div className={styles.actions}>{actions}</div>}
    </div>
  );
}

export function Card({ title, right, children }: { title?: string; right?: ReactNode; children: ReactNode }) {
  return (
    <section className={styles.card}>
      {title && (
        <div className={styles.cardHead}>
          <h2>{title}</h2>
          {right}
        </div>
      )}
      {children}
    </section>
  );
}

export function Info({ items }: { items: [string, ReactNode][] }) {
  return (
    <div className={styles.info}>
      {items.map(([name, value]) => (
        <span key={name}>
          <Sub>{name}</Sub>
          <b>{value}</b>
        </span>
      ))}
    </div>
  );
}

export type Row = {
  key: string | number;
  cells: ReactNode[];
  /** 휴대폰에서 보일 한 줄. */
  line: { left?: ReactNode; title: ReactNode; sub?: ReactNode; right?: ReactNode; href?: string };
};

/** 표. 줄 안의 링크 하나가 줄 전체를 덮어(CSS), 줄 어디를 눌러도 열린다. 열은 [이름, 너비 %]이고, head는 줄의 이름이 되는 칸의 차례다. 휴대폰에서는 줄마다 line을 보인다. */
export function Table({ columns, rows, head = 0, empty }: { columns: [ReactNode, number][]; rows: Row[]; head?: number; empty: string }) {
  if (rows.length === 0) return <p className={styles.empty}>{empty}</p>;
  return (
    <>
      <table className={`${styles.table} ${styles.hasLines}`}>
        <thead>
          <tr>
            {columns.map(([name, width], i) => (
              <th key={i} scope="col" style={{ width: `${width}%` }}>
                {name}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.key}>
              {row.cells.map((cell, i) => (i === head ? <th key={i} scope="row">{cell}</th> : <td key={i}>{cell}</td>))}
            </tr>
          ))}
        </tbody>
      </table>
      <div className={styles.lines}>
        {rows.map(({ key, line }) => {
          const body = (
            <>
              <div className={styles.lineText}>
                <div className={styles.lineTitle}>{line.title}</div>
                {line.sub && <div className={styles.lineSub}>{line.sub}</div>}
              </div>
              {line.right}
            </>
          );
          // 왼쪽에 체크박스가 있으면 링크 밖에 두어, 고르다가 상세로 넘어가지 않게 한다.
          if (line.left && line.href) {
            return (
              <div key={key} className={styles.line}>
                {line.left}
                <Link href={line.href} className={styles.lineLink}>{body}</Link>
              </div>
            );
          }
          return line.href ? (
            <Link key={key} href={line.href} className={styles.line}>{body}</Link>
          ) : (
            <div key={key} className={styles.line}>{body}</div>
          );
        })}
      </div>
    </>
  );
}

export function Tabs({ items }: { items: { name: string; count: number; href: string; on: boolean }[] }) {
  return (
    <div className={styles.tabs}>
      {items.map(({ name, count, href, on }) => (
        <Link key={name} href={href} className={styles.tab} aria-current={on ? "true" : undefined}>
          {name} {count.toLocaleString("ko-KR")}
        </Link>
      ))}
    </div>
  );
}

export function Pager({ page, size, total, href }: { page: number; size: number; total: number; href: (page: number) => string }) {
  const first = (page - 1) * size + 1;
  const last = Math.min(page * size, total);
  const n = (value: number) => value.toLocaleString("ko-KR");
  return (
    <div className={styles.pager}>
      <span>{first > last ? `0 / ${n(total)}` : `${n(first)}–${n(last)} / ${n(total)}`}</span>
      {total > size && (
        <div className={styles.actions}>
          {page > 1 ? <Link className={styles.button} href={href(page - 1)}>이전</Link> : <span className={styles.button} aria-disabled="true">이전</span>}
          {last < total ? <Link className={styles.button} href={href(page + 1)}>다음</Link> : <span className={styles.button} aria-disabled="true">다음</span>}
        </div>
      )}
    </div>
  );
}

/** plain이면 가득 차도 경고 색을 쓰지 않는다(진행 막대). */
export function Bar({ value, max, plain }: { value: number; max: number; plain?: boolean }) {
  const percent = Math.min(100, (value / max) * 100);
  return (
    <span className={styles.bar} aria-hidden="true">
      <span style={{ width: `${percent}%` }} data-high={(!plain && percent > 80) || undefined} />
    </span>
  );
}

/** 불러오는 중 자리: 제목과 표 한 장 모양. */
export const Loading = () => (
  <div role="status" aria-label="불러오는 중" className={styles.loading}>
    <span />
    <div>{Array.from({ length: 10 }, (_, i) => <span key={i} />)}</div>
  </div>
);

export const Failed = () => <p role="alert">불러오지 못했어요. 삭제된 항목이거나 서버에 연결되지 않았어요. 잠시 뒤 다시 시도해 주세요.</p>;
