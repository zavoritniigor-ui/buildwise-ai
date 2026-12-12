import { useState } from "react";
import { useI18n } from "../i18n";
import { purchaseText } from "../purchaseText";
import type { PurchaseLine } from "../quantities";

/** Copies the shopping list as text, for a message to a store or a contractor. */
export function CopyListButton({
  lines,
  feet = false,
}: {
  lines: readonly PurchaseLine[];
  feet?: boolean;
}) {
  const { t, d, language } = useI18n();
  if (lines.length === 0) return null;
  return <CopyTextButton text={purchaseText(lines, t, d, language, feet)} />;
}

/** Copies a ready list as text; hidden where the browser has no clipboard. */
export function CopyTextButton({ text, label }: { text: string; label?: string }) {
  const { t } = useI18n();
  const [copied, setCopied] = useState(false);
  if (text === "" || typeof navigator === "undefined" || !navigator.clipboard) return null;
  return (
    <button
      type="button"
      className="copy-list"
      onClick={() => {
        void navigator.clipboard.writeText(text).then(
          () => setCopied(true),
          () => setCopied(false),
        );
      }}
    >
      {copied ? t.listCopied : (label ?? t.copyList)}
    </button>
  );
}

/** Opens the phone's share sheet with a ready list; hidden where the browser can't share. */
export function ShareTextButton({
  text,
  title,
  label,
}: {
  text: string;
  title: string;
  label: string;
}) {
  if (text === "" || typeof navigator === "undefined" || !("share" in navigator)) return null;
  return (
    <button
      type="button"
      className="copy-list"
      onClick={() => {
        // A closed share sheet rejects; nothing to do then.
        navigator.share({ title, text }).catch(() => undefined);
      }}
    >
      {label}
    </button>
  );
}
