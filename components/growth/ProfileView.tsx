"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import type { Doc } from "@/convex/_generated/dataModel";
import { Calendar, Check, Clock, Lock, MessageCircle, Pencil, SearchX, UserPlus } from "lucide-react";
import { Avatar } from "../Avatar";
import { Skeleton, Spinner, ToastProvider } from "../ui";
import { QRCode, QRDownloadButton } from "./QRCode";
import { ShareActions } from "./ShareActions";
import { BadgeRow } from "./Badges";
import { useConnect } from "./FindPeoplePanel";
import { profileUrl } from "@/lib/tarsid";

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="chat-wash min-h-[100dvh] overflow-x-hidden">
      <header className="pt-safe mx-auto flex max-w-xl items-center justify-between px-5 py-4">
        <Link href="/" className="flex items-center gap-2.5" aria-label="TarsChat home">
          <span className="bg-brand flex h-9 w-9 items-center justify-center rounded-xl shadow-glow" aria-hidden>
            <svg viewBox="0 0 24 24" className="h-5 w-5 text-white" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1.1-4.6A8 8 0 1 1 21 12Z" /><path d="M9 10h6M12 10v5" /></svg>
          </span>
          <span className="text-lg font-bold tracking-tight text-fg">Tars<span className="text-brand-gradient">Chat</span></span>
        </Link>
        <Link href="/" className="btn-ghost h-9 border border-line px-3.5 text-xs">Open app</Link>
      </header>
      <main className="mx-auto max-w-xl px-4 pb-16 sm:px-5">{children}</main>
    </div>
  );
}

function Message({ icon, title, text, children }: { icon: React.ReactNode; title: string; text: string; children?: React.ReactNode }) {
  return (
    <div className="mt-10 rounded-3xl border border-line bg-elevated p-8 text-center shadow-soft">
      <div className="bg-brand mx-auto flex h-14 w-14 items-center justify-center rounded-2xl text-white shadow-glow">{icon}</div>
      <h1 className="mt-4 text-xl font-bold text-fg">{title}</h1>
      <p className="mx-auto mt-1.5 max-w-xs text-sm leading-relaxed text-muted">{text}</p>
      {children && <div className="mt-5 flex flex-col gap-2">{children}</div>}
    </div>
  );
}

function Inner({ username }: { username: string }) {
  const router = useRouter();
  const data = useQuery(api.profiles.getPublicProfile, { username });
  const { run, busy } = useConnect((id) => router.push(`/?chat=${id}`));

  if (data === undefined) return <div className="mt-6 space-y-4" aria-busy="true"><Skeleton className="h-72 w-full rounded-3xl" /><Skeleton className="h-52 w-full rounded-3xl" /></div>;

  if (data.status === "not_found") {
    return (
      <Message icon={<SearchX className="h-6 w-6" />} title="No one has this Tars ID" text={`@${username} isn't taken yet. Join TarsChat and claim it before someone else does.`}>
        <Link href={`/`} className="btn-primary">Create my account</Link>
      </Message>
    );
  }
  if (data.status === "members_only") {
    return (
      <Message icon={<Lock className="h-6 w-6" />} title={`@${data.username} is members-only`} text="This profile is only visible to people signed in to TarsChat.">
        <Link href={`/join?ref=${data.username}`} className="btn-primary">Join TarsChat</Link>
        <Link href="/" className="btn-ghost border border-line">Sign in</Link>
      </Message>
    );
  }

  const { profile: p, viewer } = data;
  const link = profileUrl(p.username);
  const user = { name: p.name, imageUrl: p.imageUrl ?? undefined } as unknown as Doc<"users">;
  const rel = viewer?.relation;

  return (
    <>
      <section className="mt-4 overflow-hidden rounded-3xl border border-line bg-elevated shadow-soft">
        <div className="bg-brand relative h-28"><div className="absolute inset-0 bg-[radial-gradient(circle_at_85%_-10%,rgba(255,255,255,0.4),transparent_60%)]" /></div>
        <div className="flex flex-col items-center px-6 pb-7 text-center">
          <div className="-mt-14 rounded-full bg-elevated p-1.5 shadow-soft"><Avatar user={user} size="xl" /></div>
          <h1 className="mt-3 text-2xl font-bold tracking-tight text-fg">{p.name}</h1>
          <p className="text-sm font-semibold text-brand-gradient">@{p.username}</p>
          {p.badges.length > 0 && <BadgeRow badges={p.badges} className="mt-3" />}
          <p className={p.bio ? "mt-4 max-w-sm text-[15px] leading-relaxed text-fg" : "mt-4 text-sm italic text-muted"}>{p.bio || "No bio yet."}</p>
          <p className="mt-4 inline-flex items-center gap-1.5 text-xs text-muted"><Calendar className="h-3.5 w-3.5" /> On TarsChat since {new Date(p.joinedAt).toLocaleDateString(undefined, { month: "long", year: "numeric" })}</p>

          <div className="mt-6 flex w-full flex-col gap-2">
            {!viewer ? (
              <>
                <Link href={`/join?ref=${p.username}`} className="btn-primary py-3"><UserPlus className="h-4 w-4" /> Join TarsChat to chat with {p.name.split(" ")[0]}</Link>
                <Link href="/" className="btn-ghost border border-line">I already have an account</Link>
              </>
            ) : viewer.isSelf ? (
              <Link href="/?open=myid" className="btn-primary py-3"><Pencil className="h-4 w-4" /> Edit my profile</Link>
            ) : rel?.kind === "connected" ? (
              <Link href={`/?chat=${rel.conversationId}`} className="btn-primary py-3"><MessageCircle className="h-4 w-4" /> Message</Link>
            ) : rel?.kind === "requested" ? (
              <button disabled className="btn-ghost border border-line py-3 text-warn"><Clock className="h-4 w-4" /> Request sent</button>
            ) : (
              <button onClick={() => run(p.username)} disabled={busy} className="btn-primary py-3">
                {busy ? <Spinner /> : rel?.kind === "incoming" ? <Check className="h-4 w-4" /> : <UserPlus className="h-4 w-4" />}
                {rel?.kind === "incoming" ? "Accept & start chatting" : `Add @${p.username}`}
              </button>
            )}
          </div>
        </div>
      </section>

      <section className="mt-5 rounded-3xl border border-line bg-elevated p-6 shadow-soft">
        <h2 className="mb-4 text-sm font-semibold text-fg">Share this profile</h2>
        <div className="flex flex-col items-center gap-5 sm:flex-row sm:items-start">
          <div className="flex flex-col items-center gap-2.5"><QRCode value={link} size={140} label={`QR code for ${link}`} /><QRDownloadButton value={link} filename={`tars-id-${p.username}.png`} /></div>
          <div className="w-full min-w-0 flex-1"><ShareActions url={link} title={`${p.name} on TarsChat`} text={`Add ${p.name} on TarsChat — @${p.username}`} /></div>
        </div>
      </section>
    </>
  );
}

export function ProfileView({ username }: { username: string }) {
  return (
    <ToastProvider>
      <Shell><Inner username={username} /></Shell>
    </ToastProvider>
  );
}
