import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { Metadata } from "next";
import { BackButton } from "@/components/BackButton";
import { Fold } from "../Fold";
import styles from "../more.module.css";

/*
 * 오픈소스 라이선스(목업 최종판 '더보기'의 줄. 눌렀을 때의 화면은 목업에 없어 '데이터 출처'와 같은 모양으로 만들었다).
 *
 * 문제: 화면과 함께 휴대폰에 내려가는 오픈소스(라이브러리·글꼴)는 저작권 문구와 라이선스 원문을 함께 보여야 한다
 *       (MIT: 'copyright notice and this permission notice shall be included', OFL 1.1 조건 2).
 * 흐름: 빌드할 때 이 화면을 미리 그리면서 node_modules에 설치된 라이선스 파일을 그대로 읽는다 → 이름·버전·라이선스와 원문을 보여 준다.
 * 선택: 원문을 손으로 옮겨 적지 않아 버전을 올려도 설치된 원문과 어긋나지 않는다. 글꼴 원문은 node_modules에 없어
 *       옆 파일로 둔다. 글꼴 둘(Jua, Noto Sans KR)은 모두 SIL OFL 1.1이고 본문은 같으며 저작권 줄만 다르다.
 *       저작권 줄은 Google Fonts 저장소의 OFL.txt(https://github.com/google/fonts 의 ofl/jua, ofl/notosanskr, 2026-12-23 확인)에서 옮겼다.
 *       목록은 화면과 함께 내려가는 것만이다. Spring 서버·DB·개발 도구는 우리 서버에서만 돌고 나눠 주지 않는다.
 *       scheduler는 React DOM이 쓰는 것이라 함께 내려간다.
 */

export const metadata: Metadata = { title: "오픈소스 라이선스 · 나들이랑" };

type Notice = { name: string; version?: string; license: string; url: string; text: string };

function fromPackage(name: string, url: string, file: string): Notice {
  const dir = join(process.cwd(), "node_modules", name);
  const pkg = JSON.parse(readFileSync(join(dir, "package.json"), "utf8")) as { version: string; license: string };
  return { name, version: pkg.version, license: pkg.license, url, text: readFileSync(join(dir, file), "utf8").trim() };
}

function font(name: string, url: string, file: string): Notice {
  return { name, license: "SIL Open Font License 1.1", url, text: readFileSync(join(process.cwd(), "src/app/more/licenses", file), "utf8").trim() };
}

function notices(): Notice[] {
  return [
    fromPackage("next", "https://github.com/vercel/next.js", "license.md"),
    fromPackage("react", "https://github.com/facebook/react", "LICENSE"),
    fromPackage("react-dom", "https://github.com/facebook/react", "LICENSE"),
    fromPackage("scheduler", "https://github.com/facebook/react", "LICENSE"),
    font("Jua (글꼴)", "https://github.com/google/fonts/tree/main/ofl/jua", "Jua-OFL.txt"),
    font("Noto Sans KR (글꼴)", "https://github.com/google/fonts/tree/main/ofl/notosanskr", "NotoSansKR-OFL.txt"),
  ];
}

export default function LicensesPage() {
  return (
    <main>
      <header className={styles.bar}>
        <BackButton fallback="/more" />
        <h1 className={styles.barTitle}>오픈소스 라이선스</h1>
      </header>
      <div className={styles.sub}>
        <p className={styles.lead}>나들이랑은 아래 오픈소스를 써서 만들었어요. 고마운 마음을 담아 라이선스를 함께 적어요.</p>
        <div className={styles.menu}>
          {notices().map((notice) => (
            <Fold key={notice.name} title={notice.name} note={[notice.version, notice.license].filter(Boolean).join(" · ")}>
              <a href={notice.url} target="_blank" rel="noopener noreferrer" className={styles.link}>
                프로젝트 보기
              </a>
              <pre className={styles.licenseText}>{notice.text}</pre>
            </Fold>
          ))}
        </div>
      </div>
    </main>
  );
}
