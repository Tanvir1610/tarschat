"use client";

import { useEffect } from "react";
import Link from "next/link";
import { useQuery } from "convex/react";
import { SignInButton, SignUpButton, useUser } from "@clerk/nextjs";
import { api } from "@/convex/_generated/api";
import type { Doc } from "@/convex/_generated/dataModel";
import { AtSign, MessageSquare, QrCode, Users } from "lucide-react";
import { Avatar } from "../Avatar";
import { Skeleton } from "../ui";
import { clearReferral, storeReferral } from "@/lib/tarsid";

const FEATURES = [
  { icon: MessageSquare, title: "Real-time chats", text: "Direct messages and groups that feel instant." },
  { icon: Users, title: "Communities", text: "Find your people around the things you love." },
  { icon: AtSign, title: "Your own Tars ID", text: "A short handle friends can search, scan and share." },
];

export function JoinLanding({ code }: { code: string | null }) {
  const { isLoaded, isSignedIn } = useUser();
  const preview = useQuery(api.referrals.previewCode, code ? { code } : "skip");
  const valid = preview?.valid === true;

  // Remember who invited this visitor until their account exists (server re-validates everything)
  useEffect(() => {
    if (!isLoaded || isSignedIn) return;
    if (valid && code) storeReferral(code);
    else if (code && preview?.valid === false) clearReferral();
  }, [isLoaded, isSignedIn, valid, code, preview?.valid]);

  const inviter = preview?.valid ? preview : null;
  const inviterUser = inviter ? ({ name: inviter.name ?? inviter.username, imageUrl: inviter.imageUrl ?? undefined } as unknown as Doc<"users">) : null;

  return (
    <div className="chat-wash min-h-[100dvh] overflow-x-hidden">
      <header className="pt-safe mx-auto flex max-w-xl items-center justify-between px-5 py-4">
        <Link href="/" className="flex items-center gap-2.5" aria-label="TarsChat home">
          <span className="bg-brand flex h-9 w-9 items-center justify-center rounded-xl shadow-glow" aria-hidden>
            <svg viewBox="0 0 24 24" className="h-5 w-5 text-white" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1.1-4.6A8 8 0 1 1 21 12Z" /><path d="M9 10h6M12 10v5" /></svg>
          </span>
          <span className="text-lg font-bold tracking-tight text-fg">Tars<span className="text-brand-gradient">Chat</span></span>
        </Link>
      </header>

      <main className="mx-auto max-w-xl px-4 pb-16 sm:px-5">
        <section className="mt-4 overflow-hidden rounded-3xl border border-line bg-elevated shadow-soft">
          <div className="bg-brand relative px-6 pb-16 pt-10 text-center text-white">
            <div className="absolute inset-0 bg-[radial-gradient(circle_at_80%_-10%,rgba(255,255,255,0.4),transparent_55%)]" aria-hidden />
            <div className="relative">
              {code && preview === undefined ? (
                <Skeleton className="mx-auto h-5 w-48 bg-white/25" />
              ) : inviter ? (
                <p className="text-sm font-medium text-white/85">You&apos;ve been invited by</p>
              ) : (
                <p className="text-sm font-medium text-white/85">Welcome to</p>
              )}
              <h1 className="mt-1 text-3xl font-bold tracking-tight">{inviter ? (inviter.name ?? `@${inviter.username}`) : "TarsChat"}</h1>
              {inviter && <p className="mt-1 text-sm font-semibold text-white/90">@{inviter.username}</p>}
            </div>
          </div>
          <div className="-mt-10 flex flex-col items-center px-6 pb-8 text-center">
            {inviterUser ? (
              <div className="rounded-full bg-elevated p-1.5 shadow-soft"><Avatar user={inviterUser} size="xl" /></div>
            ) : (
              <div className="bg-brand flex h-24 w-24 items-center justify-center rounded-full border-[6px] border-elevated text-white shadow-soft"><QrCode className="h-9 w-9" /></div>
            )}
            <h2 className="mt-4 text-xl font-bold text-fg">{inviter ? "Join them on TarsChat" : "Chat. Connect. Belong."}</h2>
            <p className="mt-1.5 max-w-sm text-sm leading-relaxed text-muted">
              {code && preview?.valid === false ? "That invite link isn't active, but you can still create your free account." : "Create your free account in under a minute."}
            </p>

            <div className="mt-6 flex w-full flex-col gap-2.5">
              {!isLoaded ? (
                <Skeleton className="h-12 w-full rounded-xl" />
              ) : isSignedIn ? (
                <>
                  <p className="rounded-xl bg-subtle px-4 py-3 text-sm text-muted">You&apos;re already signed in — invitations are for new accounts.</p>
                  <Link href="/" className="btn-primary py-3">Open TarsChat</Link>
                </>
              ) : (
                <>
                  <SignUpButton mode="redirect" forceRedirectUrl="/">
                    <button className="btn-primary w-full py-3.5 text-base">Create my account</button>
                  </SignUpButton>
                  <SignInButton mode="redirect" forceRedirectUrl="/">
                    <button className="btn-ghost w-full border border-line">I already have an account</button>
                  </SignInButton>
                </>
              )}
            </div>
          </div>
        </section>

        <ul className="mt-5 grid gap-3 sm:grid-cols-3">
          {FEATURES.map(({ icon: Icon, title, text }) => (
            <li key={title} className="rounded-2xl border border-line bg-elevated p-4 shadow-soft">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-accent/12 text-accent"><Icon className="h-5 w-5" /></span>
              <p className="mt-3 text-sm font-semibold text-fg">{title}</p>
              <p className="mt-0.5 text-xs leading-relaxed text-muted">{text}</p>
            </li>
          ))}
        </ul>
      </main>
    </div>
  );
}
