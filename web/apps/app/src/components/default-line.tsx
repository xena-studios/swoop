import { Link } from "@tanstack/react-router";
import { RotateCcw } from "lucide-react";
import { settingsLink } from "@/lib/settings-link";

/** Whether a setting follows Settings → Defaults, with a way back to it. */
export function DefaultLine({
  setting,
  usesDefault,
  detail,
  onReset,
  disabled,
}: {
  /** The default's id in Settings. */
  setting: string;
  usesDefault: boolean;
  detail?: string;
  onReset: () => void;
  disabled?: boolean;
}) {
  return (
    <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
      <span className="font-semibold text-foreground">
        {usesDefault ? "Using the default" : "Custom for this instance"}
      </span>
      {!usesDefault && detail && <span>{detail}</span>}
      {usesDefault ? (
        <Link {...settingsLink(setting)} className="font-semibold text-brand hover:underline">
          Change the default
        </Link>
      ) : (
        <button
          type="button"
          disabled={disabled}
          onClick={onReset}
          className="inline-flex items-center gap-1 font-semibold text-brand hover:underline disabled:opacity-50"
        >
          <RotateCcw className="size-3" /> Use the default
        </button>
      )}
    </p>
  );
}
