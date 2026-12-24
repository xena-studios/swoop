// Settings → Game: the control behind each setting there (components/settings/registry.tsx). Each
// one reads and saves its own value; its row (components/settings/parts.tsx) gives it its name.
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Download, Trash2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { MEMORY_STEPS, MemorySlider } from "@/components/memory-slider";
import { type ControlProps, Switch } from "@/components/settings/parts";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toast";
import { cn } from "@/lib/cn";
import { memory } from "@/lib/format";
import { checkJvmArgs, formatJvmArgs, parseJvmArgs } from "@/lib/jvm-args";
import { type JavaInfo, onPowerProgress, power, powerQueries } from "@/lib/power";
import { call } from "@/lib/swoop";

import { usePrefs } from "./shared";

/** Whether the launcher closes while a game runs (it frees its memory for the game). */
export function KeepOpenControl(props: ControlProps) {
  const client = useQueryClient();
  const settings = useQuery({
    queryKey: ["launcher-settings"],
    queryFn: () => call("launcher_settings"),
  });
  const save = useMutation({
    mutationFn: (keepOpen: boolean) => call("set_launcher_settings", { keepOpen }),
    onMutate: (keepOpen) => client.setQueryData(["launcher-settings"], { keepOpen }),
    onError: (e) => {
      void client.invalidateQueries({ queryKey: ["launcher-settings"] });
      toast.error("Couldn't change the setting", e.message);
    },
  });
  return (
    <Switch
      {...props}
      on={settings.data?.keepOpen ?? true}
      disabled={!settings.data}
      onChange={(keepOpen) => save.mutate(keepOpen)}
    />
  );
}

const MEMORY_START = 4096;

/** Default memory, on or off. Off: each instance uses what Swoop suggested for it. */
export function DefaultMemoryControl(props: ControlProps) {
  const { prefs, save } = usePrefs();
  return (
    <Switch
      {...props}
      on={Boolean(prefs?.default_memory_mb)}
      disabled={!prefs || save.isPending}
      onChange={(on) => save.mutate({ default_memory_mb: on ? MEMORY_START : null })}
    />
  );
}

/** How much, under the switch while it's on. */
export function DefaultMemoryAmount() {
  const { prefs, save } = usePrefs();
  const saved = prefs?.default_memory_mb ?? null;
  const [step, setStep] = useState(MEMORY_STEPS.indexOf(MEMORY_START));
  useEffect(() => {
    if (saved) setStep(Math.max(0, MEMORY_STEPS.indexOf(saved)));
  }, [saved]);
  if (!saved) return null;
  const mb = MEMORY_STEPS[step] ?? MEMORY_START;
  return (
    <div className="flex flex-col gap-3 rounded-lg bg-sunken p-4">
      <MemorySlider
        steps={MEMORY_STEPS}
        step={step}
        onStep={setStep}
        recommended={MEMORY_START}
        reason="A good start for most modded and new versions."
      />
      <div className="flex items-center gap-3">
        <Button
          variant="secondary"
          size="sm"
          disabled={mb === saved || save.isPending}
          onClick={() => save.mutate({ default_memory_mb: mb })}
        >
          {mb === saved ? "Saved" : `Save ${memory(mb)}`}
        </Button>
        <p className="text-xs text-muted-foreground">
          Instances choose "Use the default" on their Settings card.
        </p>
      </div>
    </div>
  );
}

export function DefaultJvmArgsControl() {
  const { prefs, save } = usePrefs();
  const [text, setText] = useState("");
  const savedArgs = prefs?.default_jvm_args ?? [];
  const savedKey = savedArgs.join("\u0000");
  // Follow the saved arguments when they change, unless the box is being edited: prefs are
  // read again after every save, and that mustn't wipe what's being typed.
  const synced = useRef<string | null>(null);
  // biome-ignore lint/correctness/useExhaustiveDependencies: only when the saved value changes
  useEffect(() => {
    const untouched =
      synced.current === null || parseJvmArgs(text).join("\u0000") === synced.current;
    synced.current = savedKey;
    if (untouched) setText(formatJvmArgs(savedArgs));
  }, [savedKey]);
  const args = parseJvmArgs(text);
  const check = checkJvmArgs(args);
  const dirty = args.join("\u0000") !== savedKey;
  return (
    <div className="flex flex-col gap-2">
      <textarea
        aria-label="Default Java arguments"
        value={text}
        onChange={(e) => setText(e.target.value)}
        rows={2}
        spellCheck={false}
        placeholder="-XX:+UseZGC"
        className="resize-y rounded-md bg-sunken px-3 py-2 font-mono text-xs outline-none focus-visible:ring-3 focus-visible:ring-ring/45"
      />
      {[...check.errors, ...check.warnings].map((m, i) => (
        <p
          key={m}
          className={cn("text-xs", i < check.errors.length ? "text-danger-text" : "text-warn-text")}
        >
          {m}
        </p>
      ))}
      <div>
        <Button
          variant="secondary"
          size="sm"
          disabled={!prefs || !dirty || check.errors.length > 0 || save.isPending}
          onClick={() => save.mutate({ default_jvm_args: args })}
        >
          {dirty ? "Save" : "Saved"}
        </Button>
      </div>
    </div>
  );
}

/** Swoop's Javas, the ones on this computer, and which one each major version uses. */
export function JavaControl() {
  const qc = useQueryClient();
  const java = useQuery(powerQueries.java());
  const [installing, setInstalling] = useState<number | null>(null);
  const [stage, setStage] = useState<string | null>(null);
  useEffect(() => {
    // The listener can arrive after the control is gone: then it's dropped straight away.
    let stop: (() => void) | undefined;
    let live = true;
    void onPowerProgress((p) => {
      if (p.instance.startsWith("java-") && p.stage) setStage(p.stage);
    }).then((u) => {
      if (live) stop = u;
      else u();
    });
    return () => {
      live = false;
      stop?.();
    };
  }, []);
  const refresh = () => qc.invalidateQueries({ queryKey: powerQueries.java().queryKey });
  const install = useMutation({
    mutationFn: (major: number) => {
      setInstalling(major);
      return power("java_install", { major });
    },
    onSettled: () => {
      setInstalling(null);
      setStage(null);
      void refresh();
    },
    onError: (e) => toast.error("Couldn't install it", e.message),
  });
  const [removing, setRemoving] = useState<number | null>(null);
  const remove = useMutation({
    mutationFn: (major: number) => power("java_remove", { major }),
    onSuccess: () => {
      setRemoving(null);
      return refresh();
    },
    onError: (e) => toast.error("Couldn't remove it", e.message),
  });
  const setDefault = useMutation({
    mutationFn: ({ major, path }: { major: number; path: string | null }) =>
      power("java_set_default", { major, path }),
    onSuccess: refresh,
    onError: (e) => toast.error("Couldn't use that Java", e.message),
  });
  const d = java.data;
  const majors = [8, 17, 21, 25];
  const candidates = (major: number): JavaInfo[] =>
    [...(d?.managed ?? []), ...(d?.detected ?? [])].filter((j) => j.major === major);
  return (
    <div className="flex flex-col gap-3">
      <ul className="flex flex-col gap-2">
        {majors.map((major) => {
          const managed = d?.managed.find((j) => j.major === major);
          const chosen = d?.defaults[String(major)] ?? "";
          const options = candidates(major).filter((j) => !j.managed);
          return (
            <li
              key={major}
              className="flex flex-wrap items-center gap-3 rounded-lg bg-sunken px-4 py-3"
            >
              <span className="display w-20 text-xl">Java {major}</span>
              <span className="min-w-0 flex-1 text-xs text-muted-foreground">
                {managed ? (
                  <span className="flex items-center gap-1.5">
                    <Check className="size-3.5 text-ok" /> Swoop's {managed.version} ({managed.arch}
                    )
                  </span>
                ) : installing === major ? (
                  (stage ?? "Downloading…")
                ) : (
                  "Downloads when a version needs it"
                )}
              </span>
              <select
                aria-label={`Java ${major} to use`}
                value={chosen}
                disabled={setDefault.isPending}
                onChange={(e) => setDefault.mutate({ major, path: e.target.value || null })}
                className="h-9 max-w-56 rounded-md bg-muted px-2.5 text-xs font-semibold outline-none focus-visible:ring-3 focus-visible:ring-ring/45"
              >
                <option value="">Use Swoop's</option>
                {options.map((j) => (
                  <option key={j.path} value={j.path}>
                    {j.vendor} {j.version}
                  </option>
                ))}
                {chosen && !options.some((j) => j.path === chosen) && (
                  <option value={chosen}>{chosen}</option>
                )}
              </select>
              {managed ? (
                <Button
                  size="icon-sm"
                  variant="ghost"
                  aria-label={`Remove Swoop's Java ${major}`}
                  onClick={() => setRemoving(major)}
                >
                  <Trash2 />
                </Button>
              ) : (
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={installing !== null}
                  onClick={() => install.mutate(major)}
                >
                  <Download /> Get
                </Button>
              )}
            </li>
          );
        })}
      </ul>
      <ConfirmDialog
        open={removing !== null}
        title={`Remove Swoop's Java ${removing ?? ""}?`}
        body="Swoop downloads it again the next time a version needs it."
        action="Remove Java"
        busy={remove.isPending}
        onConfirm={() => removing !== null && remove.mutate(removing)}
        onClose={() => setRemoving(null)}
      />
      {(d?.detected.length ?? 0) > 0 && (
        <details className="text-sm">
          <summary className="cursor-pointer rounded-sm font-bold text-muted-foreground outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/45">
            Found on this computer ({d?.detected.length})
          </summary>
          <ul className="mt-2 flex flex-col gap-1">
            {d?.detected.map((j) => (
              <li key={j.path} className="flex items-center gap-3 rounded-md px-2 py-1.5 text-xs">
                <span className="font-bold">Java {j.major}</span>
                <span className="text-muted-foreground">
                  {j.vendor} {j.version} · {j.arch}
                </span>
                <code className="ml-auto min-w-0 truncate text-muted-foreground">{j.path}</code>
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}
