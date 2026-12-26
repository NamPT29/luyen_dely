import { redirect } from "next/navigation";

export default async function Page({ params }: { params: Promise<{ grade: string }> }) {
  redirect(`/lop/${(await params).grade}/chuyen-de`);
}
