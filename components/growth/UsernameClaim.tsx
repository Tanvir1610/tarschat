"use client";

import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import { AtSign, Check, Gift, PartyPopper, Sparkles } from "lucide-react";
import { Modal, Spinner, errorMessage, useToast } from "../ui";
import { USERNAME_RULES, getDeviceId, normalizeUsername, suggestUsernames, usernameProblem } from "@/lib/tarsid";
import { cn } from "@/lib/utils";

/** Live-validated Tars ID picker. Used in onboarding and in "My Tars ID". */
export function UsernameClaimForm({ name, email, onClaimed }: { name: string; email?: string; onClaimed: (username: string) => void }) {
  const [value, setValue] = useState("");
  const [debounced, setDebounced] = useState("");
  const [understood, setUnderstood] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const claim = useMutation(api.profiles.claimUsername);
  const suggestions = useMemo(() => suggestUsernames(name, email), [name, email]);

  useEffect(() => {
    const t = setTimeout(() => setDebounced(normalizeUsername(value)), 300);
    return () => clearTimeout(t);
  }, [value]);

  const handle = normalizeUsername(value);
  const localProblem = handle ? usernameProblem(handle) : null;
  const availability = useQuery(api.profiles.isUsernameAvailable, debounced && !usernameProblem(debounced) ? { username: debounced } : "skip");
  const checking = !!handle && !localProblem && (debounced !== handle || availability === undefined);
  const available = !localProblem && debounced === handle && availability?.available === true;
  const reason = localProblem ?? (debounced === handle ? availability?.reason : null);

  const submit = async () => {
    if (!available || !understood || busy) return;
    setBusy(true);
    setError(null);
    try {
      const r = await claim({ username: handle, deviceId: getDeviceId() });
      onClaimed(r.username);
    } catch (e) {
      setError(errorMessage(e, "Couldn't claim that Tars ID."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <div>
        <label htmlFor="tars-id" className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-muted">Your Tars ID</label>
        <div className="relative">
          <AtSign className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
          <input
            id="tars-id"
            data-autofocus
            value={value}
            onChange={(e) => setValue(e.target.value.toLowerCase().replace(/\s+/g, ""))}
            maxLength={USERNAME_RULES.max + 1}
            placeholder="tanvir"
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            className="field pl-10 font-medium"
            aria-describedby="tars-id-status"
            aria-invalid={!!handle && !checking && !available}
            onKeyDown={(e) => e.key === "Enter" && submit()}
          />
          {checking && <Spinner className="absolute right-3.5 top-1/2 -translate-y-1/2 text-muted" />}
          {available && <Check className="absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-success" />}
        </div>
        <p id="tars-id-status" aria-live="polite" className={cn("mt-1.5 min-h-[1.25rem] text-xs", available ? "text-success" : handle && !checking ? "text-danger" : "text-muted")}>
          {!handle ? `${USERNAME_RULES.min}–${USERNAME_RULES.max} characters: letters, numbers and underscores. Starts with a letter.` : checking ? "Checking availability…" : available ? `@${handle} is available ✓` : reason}
        </p>
      </div>

      {suggestions.length > 0 && !handle && (
        <div>
          <p className="mb-2 flex items-center gap-1.5 text-xs font-medium text-muted"><Sparkles className="h-3.5 w-3.5" /> Ideas</p>
          <div className="flex flex-wrap gap-2">
            {suggestions.map((s) => (
              <button key={s} onClick={() => setValue(s)} className="rounded-full border border-line bg-subtle px-3 py-1.5 text-sm font-medium text-fg transition hover:border-accent/50 active:scale-95">@{s}</button>
            ))}
          </div>
        </div>
      )}

      <label className="flex cursor-pointer items-start gap-2.5 rounded-xl bg-subtle p-3 text-xs leading-relaxed text-muted">
        <input type="checkbox" checked={understood} onChange={(e) => setUnderstood(e.target.checked)} className="mt-0.5 h-4 w-4 shrink-0 accent-[rgb(var(--accent))]" />
        I understand my Tars ID is public and <strong className="text-fg">can&apos;t be changed later</strong> — friends use it to find me and my invite link depends on it.
      </label>

      {error && <p role="alert" className="rounded-xl bg-danger/10 px-3 py-2 text-sm font-medium text-danger">{error}</p>}
      <button onClick={submit} disabled={!available || !understood || busy} className="btn-primary w-full py-3">
        {busy && <Spinner />} {handle && available ? `Claim @${handle}` : "Claim my Tars ID"}
      </button>
    </div>
  );
}

/** First-run prompt for anyone without a Tars ID (new sign-ups and existing users) */
export function UsernameClaimModal({ name, email, onClose, onInvite }: { name: string; email?: string; onClose: () => void; onInvite: () => void }) {
  const [claimed, setClaimed] = useState<string | null>(null);
  const attribution = useQuery(api.referrals.myAttribution, claimed ? {} : "skip");
  const connect = useMutation(api.profiles.connect);
  const toast = useToast();
  const [connecting, setConnecting] = useState(false);

  const connectInviter = async () => {
    if (!attribution?.username) return;
    setConnecting(true);
    try {
      await connect({ username: attribution.username });
      toast(`Chat request sent to @${attribution.username}`);
      onClose();
    } catch (e) {
      toast(errorMessage(e), "error");
    } finally {
      setConnecting(false);
    }
  };

  return (
    <Modal title={claimed ? "You're all set" : "Choose your Tars ID"} icon={claimed ? <PartyPopper className="h-5 w-5" /> : <AtSign className="h-5 w-5" />} onClose={onClose}>
      <div className="p-5">
        {!claimed ? (
          <>
            <p className="mb-5 text-sm leading-relaxed text-muted">Your Tars ID is your public handle on TarsChat — like <span className="font-medium text-fg">@tanvir</span>. Friends can find you, add you and chat with one tap.</p>
            <UsernameClaimForm name={name} email={email} onClaimed={setClaimed} />
            <button onClick={onClose} className="btn-ghost mt-2 w-full text-xs">Maybe later</button>
          </>
        ) : (
          <div className="text-center">
            <div className="bg-brand mx-auto flex h-16 w-16 items-center justify-center rounded-3xl text-white shadow-glow"><PartyPopper className="h-7 w-7" /></div>
            <p className="mt-4 text-xl font-bold text-fg">@{claimed}</p>
            <p className="mt-1 text-sm text-muted">is yours. Share it and watch your network grow.</p>
            <div className="mt-6 space-y-2">
              {attribution?.username && attribution.status !== undefined && (
                <button onClick={connectInviter} disabled={connecting} className="btn-primary w-full py-3">{connecting && <Spinner />} Say hi to @{attribution.username}</button>
              )}
              <button onClick={() => { onClose(); onInvite(); }} className={cn("w-full py-3", attribution?.username ? "btn-ghost border border-line" : "btn-primary")}><Gift className="h-4 w-4" /> Invite friends</button>
              <button onClick={onClose} className="btn-ghost w-full">Done</button>
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
}
