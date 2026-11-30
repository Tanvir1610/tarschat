"use client";

import { useMemo } from "react";
import qrcode from "qrcode-generator";
import { Download } from "lucide-react";
import { cn } from "@/lib/utils";

const QUIET = 4; // modules of white border required for reliable scanning
const INK = "#0b1020";

function modules(value: string) {
  const qr = qrcode(0, "M");
  qr.addData(value);
  qr.make();
  const n = qr.getModuleCount();
  return { n, dark: (r: number, c: number) => qr.isDark(r, c) };
}

/** Always dark-on-white (even in dark mode) so every phone camera can read it */
export function QRCode({ value, size = 176, label, className }: { value: string; size?: number; label: string; className?: string }) {
  const { n, path } = useMemo(() => {
    const m = modules(value);
    let d = "";
    for (let r = 0; r < m.n; r++) for (let c = 0; c < m.n; c++) if (m.dark(r, c)) d += `M${c + QUIET} ${r + QUIET}h1v1h-1z`;
    return { n: m.n, path: d };
  }, [value]);
  const total = n + QUIET * 2;
  return (
    <svg
      role="img"
      aria-label={label}
      viewBox={`0 0 ${total} ${total}`}
      width={size}
      height={size}
      shapeRendering="crispEdges"
      className={cn("rounded-2xl bg-white shadow-soft", className)}
      data-qr-value={value}
    >
      <path d={path} fill={INK} />
    </svg>
  );
}

export function downloadQr(value: string, filename: string, px = 1024) {
  const m = modules(value);
  const total = m.n + QUIET * 2;
  const cell = Math.floor(px / total);
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = cell * total;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = INK;
  for (let r = 0; r < m.n; r++) for (let c = 0; c < m.n; c++) if (m.dark(r, c)) ctx.fillRect((c + QUIET) * cell, (r + QUIET) * cell, cell, cell);
  canvas.toBlob((blob) => {
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }, "image/png");
}

export function QRDownloadButton({ value, filename, className }: { value: string; filename: string; className?: string }) {
  return (
    <button onClick={() => downloadQr(value, filename)} className={cn("btn-ghost h-9 border border-line px-3 text-xs", className)}>
      <Download className="h-3.5 w-3.5" /> Save QR
    </button>
  );
}
