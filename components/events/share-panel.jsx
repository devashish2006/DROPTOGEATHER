"use client";

import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { Check, Copy, Download, ExternalLink, Share2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useShare } from "@/hooks/use-share";
import { cn } from "@/lib/utils/cn";

const QR_OPTIONS = { errorCorrectionLevel: "M", margin: 2, color: { dark: "#0b0b12", light: "#ffffff" } };

/**
 * QR code + link actions for one of an event's public links. Defaults describe the
 * guest upload page; the public gallery passes its own copy.
 */
export function SharePanel({
  url,
  title,
  className,
  compact = false,
  label = "Public upload link",
  noun = "Upload link",
  openLabel = "Open upload page",
  qrAlt = `QR code linking to the upload page for ${title}`,
  qrCaption = "Scan to add your photos & videos",
  qrFilename = "qr",
  shareText,
  note = "Anyone with this link can add files. Only you can view or download them.",
  inputId = "share-url",
}) {
  const [qr, setQr] = useState("");
  const { copy, share, copied } = useShare();

  useEffect(() => {
    let cancelled = false;
    QRCode.toDataURL(url, { ...QR_OPTIONS, width: 480 }).then((data) => {
      if (!cancelled) setQr(data);
    });
    return () => {
      cancelled = true;
    };
  }, [url]);

  async function downloadQr() {
    // Render a large, print-friendly PNG with the event title underneath.
    const size = 1200;
    const qrCanvas = document.createElement("canvas");
    await QRCode.toCanvas(qrCanvas, url, { ...QR_OPTIONS, width: size - 160 });
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size + 140;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(qrCanvas, 80, 60);
    ctx.fillStyle = "#0b0b12";
    ctx.textAlign = "center";
    ctx.font = "600 52px system-ui, -apple-system, Segoe UI, sans-serif";
    ctx.fillText(truncate(title, 34), size / 2, size + 40);
    ctx.fillStyle = "#6b6b7b";
    ctx.font = "400 34px system-ui, -apple-system, Segoe UI, sans-serif";
    ctx.fillText(qrCaption, size / 2, size + 95);
    const a = document.createElement("a");
    a.href = canvas.toDataURL("image/png");
    a.download = `${slugify(title) || "event"}-${qrFilename}.png`;
    a.click();
  }

  return (
    <div className={cn("flex flex-col gap-5", !compact && "sm:flex-row sm:items-center", className)}>
      <div className="mx-auto shrink-0 rounded-2xl border border-line bg-white p-2 shadow-soft">
        {qr ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={qr} alt={qrAlt} className="size-44 sm:size-48" />
        ) : (
          <div className="skeleton size-44 rounded-xl sm:size-48" />
        )}
      </div>
      <div className="flex min-w-0 flex-1 flex-col gap-3">
        <label htmlFor={inputId} className="text-sm font-medium text-ink-950">
          {label}
        </label>
        <div className="flex gap-2">
          <input
            id={inputId}
            readOnly
            value={url}
            onFocus={(e) => e.target.select()}
            className="h-10 min-w-0 flex-1 rounded-xl border border-line bg-canvas px-3 font-mono text-[13px] text-ink-700 outline-none focus:border-brand-400"
          />
          <Button variant="secondary" onClick={() => copy(url, noun)} aria-label="Copy link">
            {copied ? <Check className="size-4 text-emerald-600" aria-hidden="true" /> : <Copy className="size-4" aria-hidden="true" />}
            <span className="hidden sm:inline">{copied ? "Copied" : "Copy"}</span>
          </Button>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" size="sm" onClick={downloadQr} disabled={!qr}>
            <Download className="size-3.5" aria-hidden="true" /> Download QR
          </Button>
          <Button variant="secondary" size="sm" onClick={() => share(url, title, { text: shareText, label: noun })}>
            <Share2 className="size-3.5" aria-hidden="true" /> Share
          </Button>
          <Button variant="secondary" size="sm" href={url} external>
            <ExternalLink className="size-3.5" aria-hidden="true" /> {openLabel}
          </Button>
        </div>
        <p className="text-xs text-ink-400">{note}</p>
      </div>
    </div>
  );
}

function truncate(s, n) {
  return s.length > n ? `${s.slice(0, n - 1)}…` : s;
}

function slugify(s) {
  return String(s || "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 50);
}
