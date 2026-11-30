"use client";

import { useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import { AtSign, ChevronRight, Gift, UserSearch } from "lucide-react";
import { cn } from "@/lib/utils";

export type GrowthRoute = "invite" | "myid" | "find";

export function GrowthSidebar({ route, onOpen }: { route: GrowthRoute; onOpen: (r: GrowthRoute) => void }) {
  const me = useQuery(api.profiles.getMyProfile, {});
  const dash = useQuery(api.referrals.getDashboard, {});
  const joined = dash?.status === "ok" ? dash.counts.registered : 0;

  const items: { id: GrowthRoute; icon: React.ReactNode; title: string; text: string; tone: string }[] = [
    { id: "invite", icon: <Gift className="h-5 w-5" />, title: "Invite friends", text: joined ? `${joined} friend${joined > 1 ? "s" : ""} joined` : "Share your link & earn rewards", tone: "bg-brand text-white" },
    { id: "myid", icon: <AtSign className="h-5 w-5" />, title: "My Tars ID", text: me?.username ? `@${me.username}` : "Claim your handle", tone: "bg-accent/15 text-accent" },
    { id: "find", icon: <UserSearch className="h-5 w-5" />, title: "Find people", text: "Search by Tars ID", tone: "bg-violet/15 text-violet" },
  ];

  return (
    <div className="flex min-h-0 flex-1 flex-col bg-surface">
      <div className="px-4 pb-3 pt-3">
        <h1 className="text-lg font-bold tracking-tight text-fg">Grow your network</h1>
        <p className="mt-0.5 text-xs text-muted">Your identity, your invitations, your people.</p>
      </div>
      <ul className="space-y-2 px-3 pb-3">
        {items.map((it) => (
          <li key={it.id}>
            <button
              onClick={() => onOpen(it.id)}
              aria-current={route === it.id ? "page" : undefined}
              className={cn("flex w-full items-center gap-3.5 rounded-2xl border p-3.5 text-left transition active:scale-[0.99]", route === it.id ? "border-accent/40 bg-accent/10" : "border-line bg-elevated hover:border-accent/30")}
            >
              <span className={cn("flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl", it.tone)}>{it.icon}</span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-semibold text-fg">{it.title}</span>
                <span className="block truncate text-xs text-muted">{it.text}</span>
              </span>
              <ChevronRight className="h-4 w-4 shrink-0 text-muted" />
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
