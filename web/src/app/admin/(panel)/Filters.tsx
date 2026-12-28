"use client";

import Form from "next/form";
import Link from "next/link";
import { link } from "./format";
import { Icon } from "./icons";
import styles from "./panel.module.css";

export type Select = { name: string; label: string; value: string; options: [string, string][] };

/* 목록 위의 검색칸과 셀렉트. 고르거나 Enter를 누르면 조건을 주소에 담아 다시 연다. 숨은 칸(hidden)은 지금 탭을 지킨다. */
export function Filters({ action, q, placeholder, selects, hidden }: { action: string; q: string; placeholder: string; selects: Select[]; hidden: Record<string, string> }) {
  return (
    <Form action={action} className={styles.filters} key={JSON.stringify([q, selects.map((select) => select.value), hidden])}>
      {Object.entries(hidden).map(([name, value]) => value && <input key={name} type="hidden" name={name} value={value} />)}
      <label className={styles.search}>
        <Icon name="search" size={16} />
        <input type="search" name="q" defaultValue={q} placeholder={placeholder} aria-label={placeholder}
          // 검색칸의 ×를 누르거나 다 지우면 바로 전체로 돌아간다.
          onInput={(event) => q && !event.currentTarget.value && event.currentTarget.form?.requestSubmit()} />
      </label>
      {selects.map(({ name, label, value, options }) => (
        <select key={name} name={name} defaultValue={value} aria-label={label} className={styles.select} data-on={value ? "" : undefined} onChange={(event) => event.currentTarget.form?.requestSubmit()}>
          {options.map(([code, text]) => (
            <option key={code} value={code}>{text}</option>
          ))}
        </select>
      ))}
      {(q || selects.some(({ value }) => value)) && <Link href={link(action, hidden)} className={styles.button}>초기화</Link>}
    </Form>
  );
}
