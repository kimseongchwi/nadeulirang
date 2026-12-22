import type { ReactNode } from "react";
import styles from "./more.module.css";

/*
 * 누르면 펼쳐지는 한 줄(도움말, 자주 묻는 질문, 데이터 출처, 오픈소스 라이선스). 더보기의 줄과 같은 모양이고 꺾쇠만 아래를 본다.
 * 여러 줄을 styles.menu 한 칸에 담아 쓴다.
 *
 * 선택: 접고 펼치기는 브라우저의 <details>로 한다(자바스크립트 없음, 접힌 글도 '페이지에서 찾기'로 찾을 수 있다).
 */
type FoldProps = {
  title: string;
  /** 있으면 이름 앞에 아이콘 칸을 둔다. */
  icon?: string;
  /** 이름 아래의 작은 글(제공기관, 버전). 접혀 있어도 보인다. */
  note?: ReactNode;
  children: ReactNode;
};

export function Fold({ title, icon, note, children }: FoldProps) {
  return (
    <details className={styles.fold}>
      <summary className={styles.item}>
        {icon && (
          <span className={styles.icon}>
            <Icon path={icon} />
          </span>
        )}
        <span className={styles.rowBody}>
          <span className={styles.label}>
            {title}
            {note && <span className={styles.note}>{note}</span>}
          </span>
          <span className={styles.chevron}>
            <Icon path="M6 9l6 6 6-6" />
          </span>
        </span>
      </summary>
      <div className={icon ? `${styles.foldBody} ${styles.foldIndent}` : styles.foldBody}>{children}</div>
    </details>
  );
}

export function Icon({ path, size = 20 }: { path: string; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={path} />
    </svg>
  );
}
