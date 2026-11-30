"use client";

import { useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import { ArrowLeft, AtSign, Award, CheckCircle2, Clock, Gift, Lock, Sparkles, Trophy, UserCheck, UserPlus, Users } from "lucide-react";
import { Avatar } from "../Avatar";
import { EmptyState, Skeleton } from "../ui";
import { QRCode, QRDownloadButton } from "./QRCode";
import { ShareActions } from "./ShareActions";
import { inviteUrl, type Dashboard } from "@/lib/tarsid";
import type { Doc } from "@/convex/_generated/dataModel";
import { cn } from "@/lib/utils";

type Milestone = Dashboard["milestones"][number];

function rewardText(r: Milestone["reward"]) {
  return r.kind === "badge" ? `“${r.label}” profile badge` : `+${r.amount} community slot${r.amount > 1 ? "s" : ""}`;
}

export function ReferralDashboard({ onBack, onClaim }: { onBack: () => void; onClaim: () => void }) {
  const data = useQuery(api.referrals.getDashboard, {});

  return (
    <div className="chat-wash h-full overflow-y-auto overscroll-contain scrollbar-thin">
      <div className="pt-safe mx-auto w-full max-w-4xl px-4 pb-14 sm:px-8">
        <button onClick={onBack} className="icon-btn -ml-2 mt-2 md:hidden" aria-label="Back"><ArrowLeft className="h-5 w-5" /></button>
        {data === undefined ? (
          <div className="space-y-4 pt-8" aria-busy="true" aria-label="Loading dashboard">
            <Skeleton className="h-64 w-full rounded-3xl" />
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-28 rounded-2xl" />)}</div>
            <Skeleton className="h-56 w-full rounded-3xl" />
          </div>
        ) : data.status === "needs_username" ? (
          <EmptyState className="min-h-[70vh]" icon={<AtSign className="h-6 w-6" />} title="Claim your Tars ID first" description="Your invite link is built from your Tars ID. Pick one to start inviting friends and earning rewards." action={<button onClick={onClaim} className="btn-primary">Choose my Tars ID</button>} />
        ) : !data.enabled ? (
          <EmptyState className="min-h-[70vh]" icon={<Gift className="h-6 w-6" />} title="Invitations are paused" description="The referral programme is switched off right now. Check back soon." />
        ) : (
          <Loaded d={data} />
        )}
      </div>
    </div>
  );
}

function Loaded({ d }: { d: Dashboard }) {
  const link = inviteUrl(d.code);
  const unlocked = d.milestones.filter((m) => m.unlocked).length;
  const max = Math.max(1, ...d.series.map((s) => s.count));

  return (
    <>
      {/* ───── Hero ───── */}
      <section className="mt-3 overflow-hidden rounded-3xl border border-line bg-elevated shadow-soft sm:mt-10">
        <div className="bg-brand relative px-6 pb-14 pt-7 text-white sm:px-8">
          <div className="absolute inset-0 bg-[radial-gradient(circle_at_85%_-10%,rgba(255,255,255,0.35),transparent_55%)]" aria-hidden />
          <div className="relative flex items-start justify-between gap-4">
            <div className="min-w-0">
              <p className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-2.5 py-1 text-xs font-semibold"><Gift className="h-3.5 w-3.5" /> Invite friends</p>
              <h1 className="mt-3 text-2xl font-bold leading-tight tracking-tight sm:text-3xl">Bring your people.<br />Unlock rewards.</h1>
              <p className="mt-2 max-w-md text-sm text-white/85">Friends who join with your link and get active count towards milestones — no limits, no codes to remember.</p>
            </div>
            {d.next && (
              <div className="hidden shrink-0 sm:block">
                <Ring progress={d.next.progress} label={`${d.counts.qualified}/${d.next.count}`} sub="next reward" invert />
              </div>
            )}
          </div>
        </div>
        <div className="-mt-8 grid gap-6 px-6 pb-6 sm:px-8 md:grid-cols-[1fr_auto]">
          <div className="relative flex min-w-0 flex-col rounded-2xl border border-line bg-surface p-4 shadow-soft">
            <p className="mb-2.5 text-xs font-semibold uppercase tracking-wider text-muted">Your invite link</p>
            <ShareActions url={link} title="Join me on TarsChat" text={`I'm on TarsChat as @${d.code} — join me!`} />
            <p className="mt-auto pt-4 text-xs leading-relaxed text-muted">Everyone who signs up through this link or QR code is credited to you — you can see exactly who joined below.</p>
          </div>
          <div className="relative flex flex-col items-center gap-2.5 rounded-2xl border border-line bg-surface p-4 shadow-soft">
            <QRCode value={link} size={132} label={`Invitation QR code for ${link}`} />
            <QRDownloadButton value={link} filename={`tars-invite-${d.code}.png`} />
          </div>
        </div>
      </section>

      {/* ───── Stats ───── */}
      <section className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-4" aria-label="Referral statistics">
        <Stat icon={<UserPlus className="h-5 w-5" />} tone="accent" label="Registered" value={d.counts.registered} hint="joined with your link" />
        <Stat icon={<UserCheck className="h-5 w-5" />} tone="success" label="Active friends" value={d.counts.qualified} hint="count towards rewards" />
        <Stat icon={<Clock className="h-5 w-5" />} tone="warn" label="Getting started" value={d.counts.pending} hint="not active yet" />
        <Stat icon={<Trophy className="h-5 w-5" />} tone="violet" label="Rewards" value={`${unlocked}/${d.milestones.length}`} hint={d.extraCommunities ? `+${d.extraCommunities} community slot${d.extraCommunities > 1 ? "s" : ""}` : "milestones unlocked"} />
      </section>

      {/* ───── Next milestone + chart ───── */}
      <section className="mt-5 grid gap-5 lg:grid-cols-5">
        <div className="rounded-3xl border border-line bg-elevated p-6 shadow-soft lg:col-span-2">
          <h2 className="text-sm font-semibold text-fg">{d.next ? "Next reward" : "All rewards unlocked 🎉"}</h2>
          {d.next ? (
            <div className="mt-4 flex items-center gap-5">
              <Ring progress={d.next.progress} label={`${d.counts.qualified}/${d.next.count}`} />
              <div className="min-w-0">
                <p className="font-semibold text-fg">{d.next.title}</p>
                <p className="mt-0.5 text-sm text-muted">{rewardText(d.next.reward)}</p>
                <p className="mt-2 text-xs text-muted">{d.next.count - d.counts.qualified} more active friend{d.next.count - d.counts.qualified === 1 ? "" : "s"} to go</p>
              </div>
            </div>
          ) : <p className="mt-3 text-sm text-muted">You&apos;ve unlocked every milestone. Thank you for growing TarsChat!</p>}
        </div>
        <div className="rounded-3xl border border-line bg-elevated p-6 shadow-soft lg:col-span-3">
          <div className="flex items-baseline justify-between"><h2 className="text-sm font-semibold text-fg">Registrations · last 30 days</h2><span className="text-xs tabular-nums text-muted">{d.series.reduce((a, s) => a + s.count, 0)} total</span></div>
          <div className="mt-4 flex h-28 items-end gap-[3px]" role="img" aria-label="Daily registrations over the last 30 days">
            {d.series.map((s) => (
              <div key={s.date} className="group relative flex h-full flex-1 items-end" title={`${s.date}: ${s.count}`}>
                <div className={cn("w-full rounded-t-[3px] transition-all", s.count ? "bg-brand" : "bg-subtle")} style={{ height: s.count ? `${Math.max(12, (s.count / max) * 100)}%` : "4px" }} />
              </div>
            ))}
          </div>
          <div className="mt-2 flex justify-between text-[10px] text-muted"><span>{d.series[0].date.slice(5)}</span><span>today</span></div>
        </div>
      </section>

      {/* ───── Milestones ───── */}
      <section className="mt-5 rounded-3xl border border-line bg-elevated p-6 shadow-soft">
        <h2 className="mb-4 flex items-center gap-2 text-sm font-semibold text-fg"><Award className="h-4 w-4 text-accent" /> Milestones</h2>
        <ol className="space-y-3">
          {d.milestones.map((m) => (
            <li key={m.id} className={cn("flex items-center gap-4 rounded-2xl border p-4 transition", m.unlocked ? "border-success/40 bg-success/5" : "border-line")}>
              <span className={cn("flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl", m.unlocked ? "bg-success text-white dark:text-bg" : "bg-subtle text-muted")}>
                {m.unlocked ? <CheckCircle2 className="h-5 w-5" /> : <Lock className="h-4 w-4" />}
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center justify-between gap-x-3">
                  <p className="font-semibold text-fg">{m.title} <span className="font-normal text-muted">· {m.count} friend{m.count > 1 ? "s" : ""}</span></p>
                  <span className="inline-flex items-center gap-1 rounded-full bg-accent/12 px-2.5 py-0.5 text-[11px] font-semibold text-accent"><Sparkles className="h-3 w-3" />{rewardText(m.reward)}</span>
                </div>
                <p className="mt-0.5 text-xs text-muted">{m.description}</p>
                <div className="mt-2.5 h-1.5 overflow-hidden rounded-full bg-subtle" role="progressbar" aria-label={`${m.title} progress`} aria-valuemin={0} aria-valuemax={m.count} aria-valuenow={Math.min(d.counts.qualified, m.count)}>
                  <div className={cn("h-full rounded-full transition-all", m.unlocked ? "bg-success" : "bg-brand")} style={{ width: `${m.progress * 100}%` }} />
                </div>
              </div>
            </li>
          ))}
        </ol>
      </section>

      {/* ───── Recent friends + rules ───── */}
      <section className="mt-5 grid gap-5 lg:grid-cols-5">
        <div className="rounded-3xl border border-line bg-elevated p-6 shadow-soft lg:col-span-3">
          <h2 className="mb-3 flex items-center gap-2 text-sm font-semibold text-fg"><Users className="h-4 w-4 text-accent" /> Friends who joined</h2>
          {d.recent.length === 0 ? (
            <p className="rounded-2xl bg-subtle px-4 py-8 text-center text-sm text-muted">No one yet — share your link above and your first friend will show up here.</p>
          ) : (
            <ul className="space-y-1">
              {d.recent.map((r, i) => (
                <li key={i} className="flex items-center gap-3 rounded-xl px-2 py-2 hover:bg-subtle">
                  <Avatar user={{ name: r.name, imageUrl: r.imageUrl ?? undefined } as unknown as Doc<"users">} size="sm" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-fg">{r.name}</p>
                    <p className="truncate text-xs text-muted">{r.username ? `@${r.username} · ` : ""}joined {new Date(r.joinedAt).toLocaleDateString()}</p>
                  </div>
                  <span className={cn("rounded-full px-2.5 py-1 text-[11px] font-semibold", r.status === "qualified" ? "bg-success/15 text-success" : "bg-warn/15 text-warn")}>{r.status === "qualified" ? "Active" : "Getting started"}</span>
                </li>
              ))}
            </ul>
          )}
          {d.counts.notCounted > 0 && <p className="mt-3 text-xs text-muted">{d.counts.notCounted} sign-up{d.counts.notCounted > 1 ? "s" : ""} couldn&apos;t be counted (for example duplicate or self-created accounts).</p>}
        </div>
        <div className="rounded-3xl border border-line bg-elevated p-6 shadow-soft lg:col-span-2">
          <h2 className="mb-3 text-sm font-semibold text-fg">How friends count</h2>
          <ul className="space-y-2.5 text-sm text-muted">
            <Rule>Joins using <strong className="text-fg">your link or QR code</strong></Rule>
            {d.rules.requireVerifiedEmail && <Rule>Has a <strong className="text-fg">verified email</strong></Rule>}
            <Rule>Picks a <strong className="text-fg">Tars ID</strong></Rule>
            {d.rules.minMessages > 0 && <Rule>Sends at least <strong className="text-fg">{d.rules.minMessages} messages</strong></Rule>}
            <Rule>Is a <strong className="text-fg">real, separate person</strong> — duplicate and self-referral accounts never count</Rule>
          </ul>
        </div>
      </section>
    </>
  );
}

const Rule = ({ children }: { children: React.ReactNode }) => (
  <li className="flex items-start gap-2.5"><CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-success" /><span>{children}</span></li>
);

const TONES = { accent: "bg-accent/12 text-accent", success: "bg-success/15 text-success", warn: "bg-warn/15 text-warn", violet: "bg-violet/15 text-violet" };
function Stat({ icon, tone, label, value, hint }: { icon: React.ReactNode; tone: keyof typeof TONES; label: string; value: number | string; hint: string }) {
  return (
    <div className="rounded-2xl border border-line bg-elevated p-4 shadow-soft">
      <span className={cn("flex h-9 w-9 items-center justify-center rounded-xl", TONES[tone])}>{icon}</span>
      <p className="mt-3 text-3xl font-bold tabular-nums leading-none tracking-tight text-fg">{value}</p>
      <p className="mt-1.5 text-sm font-medium text-fg">{label}</p>
      <p className="text-xs text-muted">{hint}</p>
    </div>
  );
}

function Ring({ progress, label, sub, invert }: { progress: number; label: string; sub?: string; invert?: boolean }) {
  const r = 34, c = 2 * Math.PI * r;
  return (
    <div className="relative h-24 w-24 shrink-0" role="img" aria-label={`${Math.round(progress * 100)}% towards the next reward`}>
      <svg viewBox="0 0 80 80" className="h-full w-full -rotate-90">
        <circle cx="40" cy="40" r={r} fill="none" strokeWidth="7" className={invert ? "stroke-white/25" : "stroke-subtle"} />
        <circle cx="40" cy="40" r={r} fill="none" strokeWidth="7" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - progress)} className={cn("transition-all duration-700", invert ? "stroke-white" : "stroke-[rgb(var(--accent))]")} />
      </svg>
      <div className={cn("absolute inset-0 flex flex-col items-center justify-center", invert ? "text-white" : "text-fg")}>
        <span className="text-lg font-bold tabular-nums leading-none">{label}</span>
        {sub && <span className="mt-0.5 text-[9px] uppercase tracking-wide opacity-80">{sub}</span>}
      </div>
    </div>
  );
}
