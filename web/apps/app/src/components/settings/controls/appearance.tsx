import { Segmented } from "@/components/segmented";
import type { ControlProps } from "@/components/settings/parts";
import { ACCENTS, accentById } from "@/lib/accent";
import type { ThemeChoice } from "@/lib/swoop";
import { resolveTheme, setAccent, setTheme, useAccent, useTheme } from "@/lib/theme";

export function ThemeControl({ labelId }: ControlProps) {
  const theme = useTheme();
  return (
    <Segmented<ThemeChoice>
      label="Theme"
      labelledBy={labelId}
      value={theme}
      onChange={setTheme}
      options={[
        { value: "system", label: "System" },
        { value: "dark", label: "Dark" },
        { value: "light", label: "Light" },
      ]}
    />
  );
}

export function AccentControl({ labelId }: ControlProps) {
  const theme = useTheme();
  const accent = useAccent();
  return (
    <Segmented<string>
      label="Accent"
      labelledBy={labelId}
      className="grid max-w-xl grid-cols-[repeat(auto-fill,minmax(10rem,1fr))]"
      value={accent}
      onChange={setAccent}
      options={ACCENTS.map((a) => ({
        value: a.id,
        label: a.label,
        icon: <AccentSwatch id={a.id} mode={resolveTheme(theme)} />,
      }))}
    />
  );
}

/** A small disc of an accent, as it looks in the current mode. */
function AccentSwatch({ id, mode }: { id: string; mode: "dark" | "light" }) {
  const vars = accentById(id)[mode];
  return (
    <span
      aria-hidden="true"
      className="size-4 shrink-0 rounded-full shadow-[inset_0_0_0_1.5px_color-mix(in_oklab,currentColor_35%,transparent)]"
      style={{
        background: vars?.accent ?? "linear-gradient(135deg, #F3EFE7 50%, #14120F 50%)",
      }}
    />
  );
}
