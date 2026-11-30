import { Award, Crown, Sparkles, Users } from "lucide-react";
import { cn } from "@/lib/utils";

const STYLES: Record<string, { icon: typeof Award; cls: string }> = {
  connector: { icon: Users, cls: "bg-accent/15 text-accent" },
  ambassador: { icon: Sparkles, cls: "bg-violet/15 text-violet" },
  legend: { icon: Crown, cls: "bg-warn/15 text-warn" },
};

export function BadgeRow({ badges, className }: { badges: { badge: string; label: string }[]; className?: string }) {
  return (
    <ul className={cn("flex flex-wrap justify-center gap-1.5", className)} aria-label="Badges">
      {badges.map((b) => {
        const s = STYLES[b.badge] ?? { icon: Award, cls: "bg-subtle text-muted" };
        const Icon = s.icon;
        return (
          <li key={b.badge} className={cn("inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-bold uppercase tracking-wide", s.cls)}>
            <Icon className="h-3 w-3" /> {b.label}
          </li>
        );
      })}
    </ul>
  );
}
