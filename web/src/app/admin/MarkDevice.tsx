"use client";

import { useEffect } from "react";
import { markLoginDevice } from "@/lib/login-device";

/* 관리 화면이 열리면 로그인한 기기로 표시한다. 표시는 더보기가 로그인이 끝난 것을 알았을 때 지운다(more/useMe.ts). */
export function MarkDevice() {
  useEffect(() => markLoginDevice(true), []);
  return null;
}
