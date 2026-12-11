import { useState } from "react";
import { useI18n } from "../i18n";
import { purchaseText } from "../purchaseText";
import type { PurchaseLine } from "../quantities";

/** Copies the shopping list as text, for a message to a store or a contractor. */
export function CopyListButton({ lines }: { lines: readonly PurchaseLine[] }) {
  const { t, d, language } = useI18n();
  const [copied, setCopied] = useState(false);
  if (lines.length === 0 || typeof navigator === "undefined" || !navigator.clipboard) return null;
  return (
    <button
      type="button"
      className="copy-list"
      onClick={() => {
        void navigator.clipboard.writeText(purchaseText(lines, t, d, language)).then(
          () => setCopied(true),
          () => setCopied(false),
        );
      }}
    >
      {copied ? t.listCopied : t.copyList}
    </button>
  );
}
