import { Suspense } from "react";
import { PlaceList } from "../places-ui";
import { Loading } from "../ui";

/* 종료 공고 목록. */
export default function EndedPage({ searchParams }: PageProps<"/admin/ended">) {
  return <Suspense fallback={<Loading />}>{searchParams.then((params) => <PlaceList params={params} ended />)}</Suspense>;
}
