import type { Metadata } from "next";
import { SavedList } from "@/components/SavedList";

/*
 * 북마크(목업 최종판 '북마크', '북마크 없음', '북마크 지우기 확인').
 * 북마크는 이 기기에 저장해 둔 값으로 그려서(로그인했으면 계정과 맞춘 값) 제목의 곳 수까지 모두 브라우저에서 그린다(SavedList).
 */

export const metadata: Metadata = { title: "북마크 · 나들이랑" };

export default function SavedPage() {
  return (
    <main>
      <SavedList />
    </main>
  );
}
