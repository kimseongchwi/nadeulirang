"use client";

import { useSyncExternalStore } from "react";
import { readLocation, serverLocation, subscribeLocation } from "@/lib/location";
import { distanceText } from "./PlaceCard";

/*
 * 상세 제목 아래의 ' · 여기서 84km'(목업 최종판 상세, 기획서 2장 '거리 표시').
 *
 * 흐름: 이미 얻어 둔 내 위치(lib/location.ts, 약 100m로 뭉갠 값)가 있으면 이 곳의 좌표와의 거리를 브라우저에서 잰다.
 * 선택: 상세를 연다고 위치 권한을 묻지 않는다(권한은 '내 주변'을 처음 누를 때만 묻는다, 2026-12-16 결정).
 *       위치가 없으면 아무것도 그리지 않는다. 위치는 서버로 보내지 않는다(상세는 서버가 그리므로 브라우저에서만 잰다).
 *       계산은 서버 목록과 같은 대권 거리(지구 반지름 6,371km)이고, 같은 100m 단위로 반올림해 카드와 값이 어긋나지 않게 한다.
 */

const EARTH_METERS = 6_371_000;

function meters(from: string, latitude: number, longitude: number): number {
  const [lat, lng] = from.split(",").map(Number);
  const rad = Math.PI / 180;
  const a =
    Math.sin(((latitude - lat) * rad) / 2) ** 2 +
    Math.cos(lat * rad) * Math.cos(latitude * rad) * Math.sin(((longitude - lng) * rad) / 2) ** 2;
  return 2 * EARTH_METERS * Math.asin(Math.sqrt(a));
}

export function DistanceFromMe({ latitude, longitude }: { latitude: number; longitude: number }) {
  const location = useSyncExternalStore(subscribeLocation, readLocation, serverLocation);
  if (location.status !== "ok") return null;
  const rounded = Math.round(meters(location.near, latitude, longitude) / 100) * 100;
  return <> · 여기서 {distanceText(rounded)}</>;
}
