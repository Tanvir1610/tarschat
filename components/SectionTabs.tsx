"use client";

import { Gift, MessageSquare, Users } from "lucide-react";
import { cn } from "@/lib/utils";

export type Section = "chats" | "communities" | "invite";

/** Top-level switch between direct/group chats and Tars Communities */
export function SectionTabs({
  section,
  onChange,
  inviteCount = 0,
}: {
  section: Section;
  onChange: (s: Section) => void;
  inviteCount?: number;
}) {
  const tabs = [
    { id: "chats" as const, label: "Chats", icon: MessageSquare },
    { id: "communities" as const, label: "Communities", icon: Users },
    { id: "invite" as const, label: "Invite", icon: Gift },
  ];
  return (
    <div className="pt-safe border-b border-line bg-surface px-3 pb-2.5 pt-3">
      <div role="tablist" aria-label="Sections" className="grid grid-cols-[1fr_1.45fr_1fr] gap-1 rounded-2xl bg-subtle p-1">
        {tabs.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            role="tab"
            aria-selected={section === id}
            onClick={() => onChange(id)}
            className={cn(
              "relative flex min-w-0 items-center justify-center gap-1.5 rounded-xl px-1 py-2 text-[13px] font-semibold transition",
              section === id ? "bg-elevated text-fg shadow-soft" : "text-muted hover:text-fg"
            )}
          >
            <Icon className={cn("h-4 w-4 shrink-0 max-[339px]:hidden", section === id && "text-accent")} />
            <span className="truncate">{label}</span>
            {id === "communities" && inviteCount > 0 && (
              <span className="flex h-4 min-w-[1rem] items-center justify-center rounded-full bg-danger px-1 text-[10px] font-bold text-white">
                {inviteCount}
              </span>
            )}
          </button>
        ))}
      </div>
    </div>
  );
}
