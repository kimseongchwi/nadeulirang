import type { Metadata } from "next";
import { Legal } from "../Legal";
import { TERMS, TERMS_INTRO } from "./terms";

export const metadata: Metadata = { title: "이용약관 · 나들이랑" };

export default function TermsPage() {
  return <Legal title="이용약관" intro={TERMS_INTRO} clauses={TERMS} />;
}
