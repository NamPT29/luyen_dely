import { Bone, CardListSkeleton } from "@/components/Skeleton";

export default function Loading() {
  return (
    <div aria-busy="true">
      <Bone className="mb-3 h-4 w-64" />
      <div className="card mb-6 space-y-3 p-6"><Bone className="h-3 w-16" /><Bone className="h-7 w-72" /><Bone className="h-3 w-96 max-w-full" /><Bone className="mt-4 h-2 w-full" /></div>
      <CardListSkeleton rows={4} />
    </div>
  );
}
