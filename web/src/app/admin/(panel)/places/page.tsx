import { Suspense } from "react";
import { PlaceList } from "../places-ui";
import { Loading } from "../ui";

/* 수집 공고 목록. */
export default function PlacesPage({ searchParams }: PageProps<"/admin/places">) {
  return <Suspense fallback={<Loading />}>{searchParams.then((params) => <PlaceList params={params} />)}</Suspense>;
}
