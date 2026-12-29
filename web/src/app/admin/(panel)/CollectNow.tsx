"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { duration, n, SOURCES, time, type Source } from "./format";
import styles from "./panel.module.css";
import { Bar, Chip } from "./ui";

type Plan = { source: Source; listCalls: number; detailItems: number; detailCalls: number; left: number };
type Outcome = "WAITING" | "RUNNING" | "DONE" | "STOPPED" | "LIMIT" | "ERROR";
type Step = { source: Source; expected: number; calls: number; failed: number; outcome: Outcome };
export type Now = { running: boolean; stopping: boolean; startedAt: string | null; endedAt: string | null; steps: Step[]; plans: Plan[] };

const OUTCOMES: Record<Outcome, [string, "good" | "bad" | "check" | undefined]> = {
  WAITING: ["대기", undefined],
  RUNNING: ["수집 중", "check"],
  DONE: ["완료", "good"],
  STOPPED: ["중지됨", undefined],
  LIMIT: ["한도 초과", "bad"],
  ERROR: ["오류", "bad"],
};

const PROBLEMS: Record<number, string> = {
  409: "다른 수집이 진행 중이에요. 완료된 뒤 다시 시작해 주세요.",
  429: "남은 호출 수가 부족해 시작할 수 없어요.",
};

/** 지금 진행. 로그인이 끝났으면 "out", 답을 받지 못했으면 null이다. */
async function read(): Promise<Now | "out" | null> {
  const res = await fetch("/admin/collect/now").catch(() => null);
  return res?.status === 401 ? "out" : res?.ok ? ((await res.json()) as Now) : null;
}

/** 목록을 끝까지 받을 만큼 호출이 남았는가(Spring의 Plan.enough와 같다). */
const enough = (plan: Plan) => plan.left > 0 && plan.left >= plan.listCalls;

/*
 * 수집 시작 카드. 수집은 서버에서 돌아서 이 화면을 닫아도 이어진다. 도는 동안 2초마다 진행을 묻고, 아래 표는 20초마다와 끝났을 때 새로 받는다.
 */
export function CollectNow({ first }: { first: Now }) {
  const router = useRouter();
  const [now, setNow] = useState(first);
  const [source, setSource] = useState<Source | "">("");
  const [details, setDetails] = useState(true);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");

  useEffect(() => {
    if (!now.running) return;
    // 답을 받지 못해도(서버를 다시 켜는 중 등) 다음에 다시 묻는다.
    let gone = false;
    let asked = 0;
    const timer = setInterval(async () => {
      const next = await read();
      if (gone || !next) return;
      if (next === "out") return router.push("/admin/login");
      setNow(next);
      asked += 1;
      if (!next.running || asked % 10 === 0) router.refresh();
    }, 2000);
    return () => {
      gone = true;
      clearInterval(timer);
    };
  }, [now.running, router]);

  async function send(body: object) {
    setBusy(true);
    setProblem("");
    const res = await fetch("/admin/collect/now", { method: "POST", body: JSON.stringify(body) }).catch(() => null);
    if (res?.status === 401) return router.push("/admin/login");
    if (!res?.ok) setProblem(PROBLEMS[res?.status ?? 0] ?? "처리하지 못했어요. 잠시 뒤 다시 시도해 주세요.");
    const next = await read();
    if (next && next !== "out") setNow(next);
    setBusy(false);
  }

  const chosen = now.plans.filter((plan) => !source || plan.source === source);
  const ready = chosen.filter(enough);
  const short = chosen.filter((plan) => !enough(plan));
  const calls = ready.reduce((sum, plan) => sum + plan.listCalls + (details ? plan.detailCalls : 0), 0);
  const items = ready.reduce((sum, plan) => sum + plan.detailItems, 0);

  return (
    <section className={styles.card}>
      <div className={styles.cardHead}>
        <h2>{now.running ? "수집 중" : "수집 시작"}</h2>
        {now.running && now.startedAt && <span className={styles.note}>{time(now.startedAt)} 시작</span>}
      </div>
      <div className={styles.collectNow}>
        {now.running ? (
          <div className={styles.collectRow}>
            <button type="button" className={styles.button} disabled={busy || now.stopping} onClick={() => send({ stop: true })}>
              {now.stopping ? "중지하는 중" : "수집 중지"}
            </button>
            <span className={styles.note}>화면을 닫아도 수집은 계속돼요.</span>
          </div>
        ) : (
          <>
            <div className={styles.collectRow}>
              <select className={styles.select} aria-label="수집할 출처" value={source} onChange={(event) => setSource(event.target.value as Source | "")}>
                <option value="">전체 출처</option>
                {now.plans.map((plan) => <option key={plan.source} value={plan.source}>{SOURCES[plan.source].name}</option>)}
              </select>
              {items > 0 && (
                <label className={styles.collectCheck}>
                  <input type="checkbox" checked={details} onChange={(event) => setDetails(event.target.checked)} />
                  상세 정보 {n(items)}건 포함
                </label>
              )}
              <button type="button" className={`${styles.button} ${styles.primary}`} disabled={busy || ready.length === 0} onClick={() => send({ sources: ready.map((plan) => plan.source), details })}>
                {busy ? "시작 중" : "수집 시작"}
              </button>
              {/* 원천을 1초 간격으로 부른다. */}
              {calls > 0 && <span className={styles.note}>예상 호출 {n(calls)}회 · 약 {Math.max(1, Math.ceil(calls / 56))}분</span>}
            </div>
            {short.length > 0 && <p className={styles.note}>{short.map((plan) => `${SOURCES[plan.source].name}(${n(plan.left)}회 남음)`).join(", ")}: 남은 호출 수가 부족해 {ready.length ? "이번 수집에서 제외돼요." : "지금은 수집할 수 없어요."}</p>}
          </>
        )}
        {problem && <p role="alert" className={styles.collectProblem}>{problem}</p>}
        {now.steps.length > 0 && (
          <ul className={styles.collectSteps} aria-label={now.running ? "진행" : "마지막 수집 결과"}>
            {!now.running && now.startedAt && now.endedAt && <li className={styles.note}>마지막 수집 {time(now.startedAt)} · {duration(now.startedAt, now.endedAt)}</li>}
            {now.steps.map((step) => {
              const [label, tone] = OUTCOMES[step.outcome];
              return (
                <li key={step.source}>
                  <b>{SOURCES[step.source].name}</b>
                  <span>
                    {n(step.calls)}회{step.outcome === "RUNNING" && step.expected > 0 && ` / 약 ${n(step.expected)}회`}
                    {step.outcome === "RUNNING" && step.expected > 0 && <Bar value={step.calls} max={step.expected} plain />}
                  </span>
                  <Chip tone={tone}>{label}</Chip>
                  {step.failed > 0 && <Chip tone="bad">실패 {n(step.failed)}</Chip>}
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </section>
  );
}
