import { Suspense } from "react";
import { PlaceView } from "../../places-ui";
import { Loading } from "../../ui";

/* 수집 공고 상세: 원천마다의 값을 나란히 본다. */
export default function PlacesDetailPage({ params, searchParams }: PageProps<"/admin/places/[id]">) {
  return <Suspense fallback={<Loading />}>{Promise.all([params, searchParams]).then(([{ id }, query]) => <PlaceView id={id} query={query} />)}</Suspense>;
}
