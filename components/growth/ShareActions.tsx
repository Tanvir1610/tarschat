"use client";

import { useEffect, useState } from "react";
import { Check, Copy, Mail, Send, Share2 } from "lucide-react";
import { useToast } from "../ui";
import { cn } from "@/lib/utils";

interface Props {
  url: string;
  title: string;
  text: string;
  /** compact = icon-only social row */
  className?: string;
}

async function copyText(text: string) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // Older/insecure contexts: fall back to a hidden textarea
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand("copy");
    ta.remove();
    return ok;
  }
}

export function ShareActions({ url, title, text, className }: Props) {
  const [copied, setCopied] = useState(false);
  const [canShare, setCanShare] = useState(false);
  const toast = useToast();
  useEffect(() => setCanShare(typeof navigator !== "undefined" && typeof navigator.share === "function"), []);

  const copy = async () => {
    if (await copyText(url)) {
      setCopied(true);
      toast("Link copied");
      setTimeout(() => setCopied(false), 1800);
    } else toast("Couldn't copy — select the link and copy it manually.", "error");
  };

  const share = async () => {
    try {
      await navigator.share({ title, text, url });
    } catch (e) {
      if ((e as DOMException).name !== "AbortError") toast("Sharing isn't available right now.", "error");
    }
  };

  const enc = encodeURIComponent;
  const links = [
    { label: "WhatsApp", href: `https://wa.me/?text=${enc(`${text} ${url}`)}`, icon: <Send className="h-4 w-4" /> },
    { label: "Telegram", href: `https://t.me/share/url?url=${enc(url)}&text=${enc(text)}`, icon: <Send className="h-4 w-4 -rotate-12" /> },
    { label: "X", href: `https://twitter.com/intent/tweet?text=${enc(text)}&url=${enc(url)}`, icon: <span className="text-sm font-bold leading-none">𝕏</span> },
    { label: "Email", href: `mailto:?subject=${enc(title)}&body=${enc(`${text}\n\n${url}`)}`, icon: <Mail className="h-4 w-4" /> },
  ];

  return (
    <div className={cn("space-y-3", className)}>
      <div className="flex gap-2">
        <input readOnly value={url} aria-label="Link" onFocus={(e) => e.currentTarget.select()} className="field min-w-0 flex-1 font-mono text-[13px]" />
        <button onClick={copy} className="btn-primary shrink-0 px-4" aria-label="Copy link">
          {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
          <span className="hidden sm:inline">{copied ? "Copied" : "Copy"}</span>
        </button>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {canShare && (
          <button onClick={share} className="btn-ghost h-10 border border-line px-4">
            <Share2 className="h-4 w-4" /> Share…
          </button>
        )}
        {links.map((l) => (
          <a key={l.label} href={l.href} target="_blank" rel="noopener noreferrer" aria-label={`Share via ${l.label}`} title={l.label} className="flex h-10 w-10 items-center justify-center rounded-xl border border-line text-muted transition hover:border-accent/50 hover:text-accent active:scale-95">
            {l.icon}
          </a>
        ))}
      </div>
    </div>
  );
}
