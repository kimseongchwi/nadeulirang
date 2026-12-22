import type { Metadata } from "next";
import { Legal } from "../Legal";
import { PRIVACY, PRIVACY_INTRO } from "./policy";

export const metadata: Metadata = { title: "개인정보 처리방침 · 나들이랑" };

export default function PrivacyPage() {
  return <Legal title="개인정보 처리방침" intro={PRIVACY_INTRO} clauses={PRIVACY} />;
}
