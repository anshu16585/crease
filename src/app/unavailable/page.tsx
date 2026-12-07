import type { Metadata } from "next";
import { Unavailable } from "@/components/unavailable";
import { safeNextPath } from "@/lib/next-path";

export const metadata: Metadata = { title: "Unavailable · Crease" };

export default async function UnavailablePage({ searchParams }: PageProps<"/unavailable">) {
  const { next } = await searchParams;
  return <Unavailable retryHref={safeNextPath(typeof next === "string" ? next : null)} />;
}
