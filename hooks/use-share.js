"use client";

import { useCallback, useState } from "react";
import { toast } from "sonner";
import { copyToClipboard } from "@/lib/utils/client";

/** Copy / native-share helpers for an event's public links (upload page or gallery). */
export function useShare() {
  const [copied, setCopied] = useState(false);

  const copy = useCallback(async (url, label = "Upload link") => {
    const ok = await copyToClipboard(url);
    if (ok) {
      setCopied(true);
      toast.success(`${label} copied`);
      setTimeout(() => setCopied(false), 1800);
    } else {
      toast.error("Couldn't copy. Select the link and copy it manually.");
    }
  }, []);

  const share = useCallback(
    async (url, title, { text = `Add your photos & videos from ${title}`, label } = {}) => {
      if (typeof navigator !== "undefined" && navigator.share) {
        try {
          await navigator.share({ title, text, url });
          return;
        } catch (e) {
          if (e?.name === "AbortError") return;
        }
      }
      await copy(url, label);
    },
    [copy]
  );

  return { copy, share, copied };
}
