/*
 * 서비스 워커: 인터넷이 끊긴 채 화면을 새로 열 때 브라우저의 끊김 화면 대신 우리 끊김 화면(offline.html)을 보인다.
 *
 * 흐름: 설치할 때 offline.html과 그 안의 아이콘만 기기에 담아 둔다 → 화면을 여는 요청(navigate)은 늘 먼저 인터넷으로 받는다
 *       → 받지 못했을 때만 담아 둔 offline.html을 돌려준다.
 * 선택: 화면·데이터는 담아 두지 않는다. 일정·요금은 늘 새 값을 보여야 하고(오래된 값을 사실처럼 보이지 않게),
 *       공공데이터를 기기에 따로 쌓아 두지 않으려는 것이다. 화면 안에서 넘어갈 때의 끊김은 지금처럼 화면이 상태 카드로 알린다.
 *       담아 두는 것을 바꾸면 CACHE 이름의 숫자를 올린다. 새 워커가 켜질 때 옛 이름의 것을 지운다.
 */
const CACHE = "nadeulirang-offline-1";
const OFFLINE_URL = "/offline.html";

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll([OFFLINE_URL]))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  if (event.request.mode !== "navigate") return;
  event.respondWith(
    fetch(event.request).catch(() =>
      caches.match(OFFLINE_URL).then((response) => response || Response.error()),
    ),
  );
});
