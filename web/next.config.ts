import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  // 공개 서버에 올릴 묶음을 만들 때만(scripts/deploy.ps1) 실행에 필요한 파일을 .next/standalone에 모은다.
  output: process.env.NEXT_STANDALONE ? "standalone" : undefined,
  cacheComponents: true,
  partialPrefetching: true,
  // 서비스 워커와 끊김 화면은 브라우저 캐시에 두지 않는다. 고친 것이 바로 퍼지게 한다(Next.js 16 안내 'Progressive Web Apps').
  async headers() {
    return [
      { source: "/sw.js", headers: [{ key: "Cache-Control", value: "no-cache, no-store, must-revalidate" }] },
      { source: "/offline.html", headers: [{ key: "Cache-Control", value: "no-cache" }] },
    ];
  },
};

export default nextConfig;
