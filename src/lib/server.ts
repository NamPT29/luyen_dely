import { getDb } from "@/db";
import { makeCtx } from "@/services/context";

export const ctx = () => makeCtx(getDb());
export type Params<T extends Record<string, string>> = { params: Promise<T> };
