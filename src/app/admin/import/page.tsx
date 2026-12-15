import { pageAdmin } from "@/lib/pages";
import { ImportForm } from "@/components/admin/ImportForm";

export default async function Page() { await pageAdmin(); return <ImportForm />; }
