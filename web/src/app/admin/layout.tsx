import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "나들이랑 관리자",
  robots: { index: false, follow: false },
};

/*
 * 관리자 화면(/admin)의 바탕. 앱에서는 이리로 오는 링크를 두지 않는다.
 * data-admin: 앱의 480px 한 단과 하단 탭 자리를 풀어 넓게 쓴다(globals.css). 하단 탭은 TabBar가 주소를 보고 숨는다.
 * data-no-drag-scroll: 표의 글자를 마우스로 긁어 복사할 수 있게, 화면을 잡아 끄는 동작(DragScroll)을 끈다.
 */
export default function AdminLayout({ children }: LayoutProps<"/admin">) {
  return (
    <div data-admin data-no-drag-scroll>
      {children}
    </div>
  );
}
