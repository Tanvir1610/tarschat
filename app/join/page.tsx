import type { Metadata } from "next";
import { fetchQuery } from "convex/nextjs";
import { api } from "@/convex/_generated/api";
import { JoinLanding } from "@/components/growth/JoinLanding";

type Props = { searchParams: Promise<{ ref?: string | string[] }> };

const pick = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v)?.slice(0, 40) ?? null;

export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  const code = pick((await searchParams).ref);
  try {
    if (code) {
      const p = await fetchQuery(api.referrals.previewCode, { code });
      if (p.valid) {
        const who = p.name ?? `@${p.username}`;
        return { title: `${who} invited you to TarsChat`, description: "Join TarsChat — real-time chats, communities and your own Tars ID.", openGraph: { title: `${who} invited you to TarsChat` } };
      }
    }
  } catch {
    /* generic fallback below */
  }
  return { title: "Join TarsChat", description: "Real-time chats, communities and your own Tars ID." };
}

export default async function JoinPage({ searchParams }: Props) {
  return <JoinLanding code={pick((await searchParams).ref)} />;
}
