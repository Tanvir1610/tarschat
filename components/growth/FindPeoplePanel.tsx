"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useMutation, useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import type { Doc, Id } from "@/convex/_generated/dataModel";
import { ArrowLeft, AtSign, Check, Clock, MessageCircle, Search, UserPlus, UserSearch } from "lucide-react";
import { Avatar } from "../Avatar";
import { EmptyState, Skeleton, Spinner, errorMessage, useToast } from "../ui";
import type { PersonResult } from "@/lib/tarsid";

export function FindPeoplePanel({ onBack, onOpenConversation }: { onBack: () => void; onOpenConversation: (id: Id<"conversations">) => void }) {
  const [text, setText] = useState("");
  const [term, setTerm] = useState("");
  useEffect(() => { const t = setTimeout(() => setTerm(text.trim()), 250); return () => clearTimeout(t); }, [text]);
  const searching = term.replace(/^@+/, "").length >= 2;
  const results = useQuery(api.profiles.search, searching ? { query: term } : "skip");

  return (
    <div className="chat-wash h-full overflow-y-auto overscroll-contain scrollbar-thin">
      <div className="pt-safe mx-auto w-full max-w-2xl px-4 pb-12 sm:px-8">
        <button onClick={onBack} className="icon-btn -ml-2 mt-2 md:hidden" aria-label="Back"><ArrowLeft className="h-5 w-5" /></button>
        <h1 className="pt-4 text-2xl font-bold tracking-tight text-fg sm:pt-10">Find people</h1>
        <p className="mt-1 text-sm text-muted">Search by Tars ID to add someone and start chatting.</p>

        <div className="relative mt-5">
          <AtSign className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
          <input
            type="search"
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Search a Tars ID, e.g. tanvir"
            aria-label="Search by Tars ID"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            className="field rounded-2xl py-3 pl-11 text-[15px] [&::-webkit-search-cancel-button]:hidden"
          />
        </div>

        <div className="mt-5" aria-live="polite">
          {!searching ? (
            <EmptyState icon={<UserSearch className="h-6 w-6" />} title="Find a friend" description="Type at least 2 characters of their Tars ID. Typing a full Tars ID always finds that person." />
          ) : results === undefined ? (
            <div className="space-y-3">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-[72px] w-full rounded-2xl" />)}</div>
          ) : results.length === 0 ? (
            <EmptyState icon={<Search className="h-6 w-6" />} title="No one found" description={`Nobody matches “${term}”. Check the spelling — or invite them to join TarsChat!`} />
          ) : (
            <ul className="space-y-2.5">
              {results.map((p) => <PersonRow key={p.username} person={p} onOpenConversation={onOpenConversation} />)}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}

export function useConnect(onOpenConversation?: (id: Id<"conversations">) => void) {
  const connect = useMutation(api.profiles.connect);
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const run = async (username: string) => {
    setBusy(true);
    try {
      const r = await connect({ username });
      if (r.status === "connected") { toast("You're connected — say hi!"); onOpenConversation?.(r.conversationId); }
      else toast(`Chat request sent to @${username}`);
      return r;
    } catch (e) {
      toast(errorMessage(e), "error");
    } finally {
      setBusy(false);
    }
  };
  return { run, busy };
}

function PersonRow({ person: p, onOpenConversation }: { person: PersonResult; onOpenConversation: (id: Id<"conversations">) => void }) {
  const { run, busy } = useConnect(onOpenConversation);
  const user = { name: p.name, imageUrl: p.imageUrl ?? undefined } as unknown as Doc<"users">;
  return (
    <li className="flex items-center gap-3 rounded-2xl border border-line bg-elevated p-3 shadow-soft">
      <Link href={`/u/${p.username}`} className="flex min-w-0 flex-1 items-center gap-3 rounded-xl" aria-label={`View ${p.name}'s profile`}>
        <Avatar user={user} size="md" />
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold text-fg">{p.name}</p>
          <p className="truncate text-xs font-medium text-accent">@{p.username}</p>
          {p.bio && <p className="truncate text-xs text-muted">{p.bio}</p>}
        </div>
      </Link>
      {p.relation.kind === "connected" ? (
        <button onClick={() => onOpenConversation((p.relation as { conversationId: Id<"conversations"> }).conversationId)} className="btn-primary h-9 shrink-0 px-3.5 text-xs"><MessageCircle className="h-3.5 w-3.5" /> Message</button>
      ) : p.relation.kind === "requested" ? (
        <span className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full bg-warn/15 px-3 text-xs font-semibold text-warn"><Clock className="h-3.5 w-3.5" /> Requested</span>
      ) : (
        <button onClick={() => run(p.username)} disabled={busy} className="btn-primary h-9 shrink-0 px-3.5 text-xs">
          {busy ? <Spinner className="h-3.5 w-3.5" /> : p.relation.kind === "incoming" ? <Check className="h-3.5 w-3.5" /> : <UserPlus className="h-3.5 w-3.5" />}
          {p.relation.kind === "incoming" ? "Accept" : "Add"}
        </button>
      )}
    </li>
  );
}
