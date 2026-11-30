"use client";

import { useEffect, useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { useUser } from "@clerk/nextjs";
import { api } from "@/convex/_generated/api";
import type { Doc } from "@/convex/_generated/dataModel";
import { ArrowLeft, AtSign, Eye, Globe, Lock, Search } from "lucide-react";
import { Avatar } from "../Avatar";
import { Skeleton, Spinner, errorMessage, useToast } from "../ui";
import { QRCode, QRDownloadButton } from "./QRCode";
import { ShareActions } from "./ShareActions";
import { UsernameClaimForm } from "./UsernameClaim";
import { BIO_MAX, DISPLAY_NAME, profileUrl } from "@/lib/tarsid";
import { cn } from "@/lib/utils";
import { BadgeRow } from "./Badges";

export function MyTarsIdPanel({ onBack, email }: { onBack: () => void; email?: string }) {
  const me = useQuery(api.profiles.getMyProfile, {});
  const { user: clerkUser } = useUser();
  const update = useMutation(api.profiles.updateProfile);
  const toast = useToast();

  const [name, setName] = useState("");
  const [bio, setBio] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => { if (me) { setName(me.name); setBio(me.bio); } }, [me?.name, me?.bio]); // eslint-disable-line react-hooks/exhaustive-deps

  if (me === undefined) {
    return <div className="space-y-4 p-6"><Skeleton className="h-40 w-full rounded-3xl" /><Skeleton className="h-64 w-full rounded-3xl" /></div>;
  }

  const dirty = name.trim() !== me.name || bio.trim() !== me.bio;
  const valid = name.trim().length >= DISPLAY_NAME.min;
  const save = async () => {
    setSaving(true); setError(null);
    try { await update({ name, bio }); toast("Profile saved"); }
    catch (e) { setError(errorMessage(e, "Couldn't save your profile.")); }
    finally { setSaving(false); }
  };
  const toggle = async (patch: { searchable?: boolean; profileVisibility?: "public" | "members" }) => {
    try { await update(patch); } catch (e) { toast(errorMessage(e), "error"); }
  };
  const link = me.username ? profileUrl(me.username) : "";
  const preview = { name: name.trim() || me.name, imageUrl: me.imageUrl ?? undefined, isOnline: true } as unknown as Doc<"users">;

  return (
    <div className="chat-wash h-full overflow-y-auto overscroll-contain scrollbar-thin">
      <div className="pt-safe mx-auto w-full max-w-3xl px-4 pb-12 sm:px-8">
        <button onClick={onBack} className="icon-btn -ml-2 mt-2 md:hidden" aria-label="Back"><ArrowLeft className="h-5 w-5" /></button>
        <h1 className="pt-4 text-2xl font-bold tracking-tight text-fg sm:pt-10">My Tars ID</h1>
        <p className="mt-1 text-sm text-muted">Your public identity on TarsChat.</p>

        {!me.username ? (
          <div className="mt-6 rounded-3xl border border-line bg-elevated p-6 shadow-soft">
            <h2 className="mb-1 flex items-center gap-2 text-lg font-semibold text-fg"><AtSign className="h-5 w-5 text-accent" /> Claim your Tars ID</h2>
            <p className="mb-5 text-sm text-muted">Pick a handle friends can search for. You&apos;ll also get your invite link and QR code.</p>
            <UsernameClaimForm name={me.name} email={email} onClaimed={() => toast("Your Tars ID is live!")} />
          </div>
        ) : (
          <>
            {/* Identity card */}
            <section className="mt-6 overflow-hidden rounded-3xl border border-line bg-elevated shadow-soft">
              <div className="bg-brand relative h-24"><div className="absolute inset-0 bg-[radial-gradient(circle_at_85%_0%,rgba(255,255,255,0.35),transparent_60%)]" /></div>
              <div className="flex flex-col items-center px-6 pb-6 text-center sm:flex-row sm:items-end sm:gap-5 sm:text-left">
                <div className="-mt-12 rounded-full bg-elevated p-1 shadow-soft"><Avatar user={preview} size="xl" /></div>
                <div className="mt-3 min-w-0 flex-1 sm:mb-1">
                  <p className="truncate text-xl font-bold text-fg">{preview.name}</p>
                  <p className="text-sm font-semibold text-brand-gradient">@{me.username}</p>
                </div>
                {me.badges.length > 0 && <BadgeRow badges={me.badges} className="mt-3 sm:mb-2" />}
              </div>
              {bio.trim() && <p className="border-t border-line px-6 py-4 text-sm leading-relaxed text-fg">{bio.trim()}</p>}
            </section>

            {/* Edit */}
            <section className="mt-5 rounded-3xl border border-line bg-elevated p-6 shadow-soft">
              <h2 className="mb-4 text-sm font-semibold text-fg">Profile</h2>
              <div className="space-y-4">
                <div>
                  <label htmlFor="mid-name" className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-muted">Display name</label>
                  <input id="mid-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={DISPLAY_NAME.max} className="field" />
                </div>
                <div>
                  <div className="mb-1.5 flex justify-between"><label htmlFor="mid-bio" className="text-xs font-semibold uppercase tracking-wider text-muted">Bio</label><span className={cn("text-xs tabular-nums", bio.length > BIO_MAX - 20 ? "text-warn" : "text-muted")}>{bio.length}/{BIO_MAX}</span></div>
                  <textarea id="mid-bio" rows={3} value={bio} onChange={(e) => setBio(e.target.value.slice(0, BIO_MAX))} placeholder="Tell people a little about yourself" className="field resize-none" />
                </div>
                {clerkUser?.imageUrl && clerkUser.imageUrl !== me.imageUrl && (
                  <button onClick={() => update({ syncPhoto: true }).then(() => toast("Photo updated")).catch((e) => toast(errorMessage(e), "error"))} className="text-sm font-medium text-accent hover:underline">Use my latest sign-in photo</button>
                )}
                {error && <p role="alert" className="rounded-xl bg-danger/10 px-3 py-2 text-sm font-medium text-danger">{error}</p>}
                <button onClick={save} disabled={!dirty || !valid || saving} className="btn-primary w-full sm:w-auto sm:px-8">{saving && <Spinner />} Save changes</button>
              </div>
            </section>

            {/* Privacy */}
            <section className="mt-5 rounded-3xl border border-line bg-elevated p-6 shadow-soft">
              <h2 className="mb-1 text-sm font-semibold text-fg">Privacy</h2>
              <p className="mb-4 text-xs text-muted">Your email address and activity are never shown on your profile.</p>
              <div className="space-y-2">
                <Toggle icon={<Search className="h-4 w-4" />} title="Appear in Tars ID search" text="People can find you by typing the start of your Tars ID. Typing your full ID always works." on={me.searchable} onChange={(v) => toggle({ searchable: v })} />
                <Toggle icon={me.profileVisibility === "public" ? <Globe className="h-4 w-4" /> : <Lock className="h-4 w-4" />} title="Public profile page" text={me.profileVisibility === "public" ? "Anyone with your link can view your profile, even without an account." : "Only signed-in TarsChat members can view your profile."} on={me.profileVisibility === "public"} onChange={(v) => toggle({ profileVisibility: v ? "public" : "members" })} />
              </div>
            </section>

            {/* Share */}
            <section className="mt-5 rounded-3xl border border-line bg-elevated p-6 shadow-soft">
              <h2 className="mb-4 flex items-center gap-2 text-sm font-semibold text-fg"><Eye className="h-4 w-4 text-accent" /> Share your profile</h2>
              <div className="flex flex-col items-center gap-6 sm:flex-row sm:items-start">
                <div className="flex shrink-0 flex-col items-center gap-3">
                  <QRCode value={link} size={168} label={`QR code for ${link}`} />
                  <QRDownloadButton value={link} filename={`tars-id-${me.username}.png`} />
                </div>
                <div className="w-full min-w-0 flex-1">
                  <p className="mb-3 text-sm text-muted">Scan the code or send the link — they land on your profile and can add you in one tap.</p>
                  <ShareActions url={link} title={`${me.name} on TarsChat`} text={`Add me on TarsChat — @${me.username}`} />
                </div>
              </div>
            </section>
          </>
        )}
      </div>
    </div>
  );
}

function Toggle({ icon, title, text, on, onChange }: { icon: React.ReactNode; title: string; text: string; on: boolean; onChange: (v: boolean) => void }) {
  return (
    <button role="switch" aria-checked={on} onClick={() => onChange(!on)} className="flex w-full items-center gap-3 rounded-2xl border border-line p-3.5 text-left transition hover:border-accent/40">
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-subtle text-muted">{icon}</span>
      <span className="min-w-0 flex-1"><span className="block text-sm font-medium text-fg">{title}</span><span className="block text-xs text-muted">{text}</span></span>
      <span aria-hidden className={cn("relative h-6 w-10 shrink-0 rounded-full transition-colors", on ? "bg-brand" : "bg-line")}>
        <span className={cn("absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all", on ? "left-[1.125rem]" : "left-0.5")} />
      </span>
    </button>
  );
}
