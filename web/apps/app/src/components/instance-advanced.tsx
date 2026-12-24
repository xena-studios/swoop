import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronDown, RotateCcw, TriangleAlert } from "lucide-react";
import { type ReactNode, useEffect, useState } from "react";
import { DefaultLine } from "@/components/default-line";
import { IconPicker } from "@/components/icon-picker";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { toast } from "@/components/ui/toast";
import { useAdvanced } from "@/lib/advanced";
import { cn } from "@/lib/cn";
import { checkJvmArgs, formatJvmArgs, parseJvmArgs } from "@/lib/jvm-args";
import { useLive } from "@/lib/live";
import { isLinux } from "@/lib/platform";
import {
  effectiveJvmArgs,
  formatEnv,
  type JavaInfo,
  type LaunchOverrides,
  parseEnv,
  power,
  powerQueries,
  splitArgs,
} from "@/lib/power";
import { queries } from "@/lib/queries";
import { call, type Instance } from "@/lib/swoop";

/** Edit instance: name, icon, group, notes, the account it plays as, its window, what the
 *  launcher does while it runs, and Advanced (Java, its arguments, commands…), the instance's
 *  one Advanced section. One form, one Save. Memory stays on the instance's Settings card. */
export function EditInstanceDialog({
  inst,
  open,
  onClose,
  onRenamed,
}: {
  inst: Instance;
  open: boolean;
  onClose: () => void;
  /** Called with the new name after a rename (screens that show one instance follow it). */
  onRenamed?: (name: string) => void;
}) {
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[calc(100dvh-3rem)] grid-rows-[auto_minmax(0,1fr)_auto] gap-0 p-0 sm:max-w-2xl">
        {open && <EditForm inst={inst} onClose={onClose} onRenamed={onRenamed} />}
      </DialogContent>
    </Dialog>
  );
}

function EditForm({
  inst,
  onClose,
  onRenamed,
}: {
  inst: Instance;
  onClose: () => void;
  onRenamed?: (name: string) => void;
}) {
  const qc = useQueryClient();
  const prefs = useQuery(powerQueries.prefs());
  const accounts = useQuery(queries.accounts());
  const offline = useQuery(powerQueries.offline());
  const instances = useQuery(queries.instances());
  const busy = useLive(inst.name).state !== "stopped";
  const [name, setName] = useState(inst.name);
  const [icon, setIcon] = useState(inst.icon ?? "grass");
  const [group, setGroup] = useState(inst.group ?? "");
  const [notes, setNotes] = useState(inst.notes ?? "");
  const [account, setAccount] = useState(inst.account ?? "");
  const [o, setO] = useState<LaunchOverrides>(inst.launch ?? {});
  const [env, setEnv] = useState(formatEnv(inst.launch?.env));
  // Java arguments: this instance's own, or the ones from Settings while it follows them.
  const defaultArgs = prefs.data?.default_jvm_args ?? [];
  const [typedArgs, setTypedArgs] = useState<string | null>(null);
  const [argsDefault, setArgsDefault] = useState(Boolean(inst.launch?.default_jvm_args));
  const argsText =
    typedArgs ??
    formatJvmArgs(
      effectiveJvmArgs({ ...inst, launch: { default_jvm_args: argsDefault } }, prefs.data),
    );
  const args = parseJvmArgs(argsText);
  const argsCheck = checkJvmArgs(args);
  const followDefaultArgs = () => {
    setTypedArgs(null);
    setArgsDefault(true);
  };
  const advanced = useAdvanced();
  const [open, setOpen] = useState<boolean | null>(null);
  const expanded = open ?? advanced;

  useEffect(() => {
    setO(inst.launch ?? {});
    setEnv(formatEnv(inst.launch?.env));
    setTypedArgs(null);
    setArgsDefault(Boolean(inst.launch?.default_jvm_args));
  }, [inst]);

  const groups = [
    ...new Set((instances.data ?? []).map((i) => i.group?.trim()).filter(Boolean)),
  ] as string[];
  const envParsed = parseEnv(env);
  let wrapperError: string | null = null;
  try {
    if (o.wrapper?.trim()) splitArgs(o.wrapper);
  } catch (e) {
    wrapperError = (e as Error).message;
  }
  const next: Instance = {
    ...inst,
    icon,
    group: group.trim() || null,
    notes: notes.trim() || null,
    account: account || null,
    jvm_args: argsDefault ? inst.jvm_args : args,
    launch: clean({ ...o, env: envParsed.env, default_jvm_args: argsDefault }),
  };
  const newName = name.trim();
  const dirty =
    newName !== inst.name ||
    (inst.icon ?? "grass") !== icon ||
    (inst.group ?? "") !== (next.group ?? "") ||
    (inst.notes ?? "") !== (next.notes ?? "") ||
    (inst.account ?? "") !== (next.account ?? "") ||
    JSON.stringify(inst.jvm_args ?? []) !== JSON.stringify(next.jvm_args ?? []) ||
    JSON.stringify(clean(inst.launch ?? {})) !== JSON.stringify(next.launch);
  const commandsChanged =
    (inst.launch?.wrapper ?? "") !== (o.wrapper ?? "") ||
    (inst.launch?.pre_launch ?? "") !== (o.pre_launch ?? "") ||
    (inst.launch?.post_exit ?? "") !== (o.post_exit ?? "");

  const save = useMutation({
    mutationFn: async () => {
      await call("update_instance", { instance: next });
      // Changed commands need the player's OK: Swoop asks now, in a system dialog, rather than
      // at the next Play.
      if (commandsChanged && (o.wrapper || o.pre_launch || o.post_exit)) {
        await power("approve_commands", { name: inst.name });
      }
      if (newName !== inst.name) {
        await power("instance_rename", { name: inst.name, newName });
        return newName;
      }
      return null;
    },
    onSuccess: (renamed) => {
      void qc.invalidateQueries({ queryKey: queries.instances().queryKey });
      toast.success("Saved");
      if (renamed) onRenamed?.(renamed);
      onClose();
    },
  });

  const set = <K extends keyof LaunchOverrides>(k: K, v: LaunchOverrides[K]) =>
    setO((p) => ({ ...p, [k]: v }));
  const num = (v: string) => {
    const n = Number.parseInt(v, 10);
    return Number.isFinite(n) && n > 0 ? n : null;
  };
  const launcher =
    o.keep_launcher_open === true ? "open" : o.keep_launcher_open === false ? "close" : "default";

  return (
    <form
      className="contents"
      onSubmit={(e) => {
        e.preventDefault();
        save.mutate();
      }}
    >
      <DialogHeader className="border-b p-6 pr-14">
        <DialogTitle>Edit {inst.name}</DialogTitle>
        <DialogDescription>
          Changes apply the next time it starts. Memory is on its Settings card.
        </DialogDescription>
      </DialogHeader>

      <div className="flex min-h-0 flex-col gap-7 overflow-y-auto p-6">
        <Section title="General">
          <Field
            label="Name"
            hint={busy ? "Stop the game to rename it." : "Its folder is renamed too."}
          >
            <Input
              aria-label="Name"
              disabled={busy}
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={64}
            />
          </Field>
          <Field label="Icon">
            <IconPicker icon={icon} onIcon={setIcon} size="sm" />
          </Field>
          {/* Groups show in the library with advanced options on; one already set stays editable. */}
          {(advanced || inst.group) && (
            <Field label="Group" hint="Groups keep the library tidy. Leave it empty for none.">
              <Input
                aria-label="Group"
                placeholder="No group"
                value={group}
                onChange={(e) => setGroup(e.target.value)}
                maxLength={40}
              />
              {groups.length > 0 && (
                <div className="mt-1 flex flex-wrap gap-2">
                  {groups.map((g) => (
                    <button
                      key={g}
                      type="button"
                      aria-pressed={g === group.trim()}
                      onClick={() => setGroup(g === group.trim() ? "" : g)}
                      className={cn(
                        "rounded-sm px-2.5 py-1 text-xs font-bold transition-colors",
                        g === group.trim()
                          ? "bg-brand text-primary-foreground"
                          : "bg-muted hover:bg-sunken",
                      )}
                    >
                      {g}
                    </button>
                  ))}
                </div>
              )}
            </Field>
          )}
          <Field label="Notes">
            <textarea
              aria-label="Notes"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              rows={3}
              placeholder="Anything to remember about this instance"
              className="w-full resize-y rounded-md bg-sunken px-3.5 py-2.5 text-sm outline-none focus-visible:ring-3 focus-visible:ring-ring/35"
            />
          </Field>
          <Field
            label="Play as"
            hint="Which account opens this instance. Uses the launcher's by default."
          >
            <select
              aria-label="Play as"
              value={account}
              onChange={(e) => setAccount(e.target.value)}
              className="h-10 w-full rounded-md bg-sunken px-3 text-sm font-semibold outline-none focus-visible:ring-3 focus-visible:ring-ring/35"
            >
              <option value="">The launcher's account</option>
              {accounts.data?.accounts.map((a) => (
                <option key={a.uuid} value={a.name}>
                  {a.name} (Microsoft)
                </option>
              ))}
              {(accounts.data?.can_play_offline ? offline.data : [])?.map((n) => (
                <option key={n} value={`offline:${n}`}>
                  {n} (offline)
                </option>
              ))}
            </select>
          </Field>
        </Section>

        <Section title="Window">
          <div className="flex items-center gap-2">
            <Input
              aria-label="Width"
              inputMode="numeric"
              placeholder="Width"
              value={o.window_width ?? ""}
              onChange={(e) => set("window_width", num(e.target.value))}
            />
            <span className="text-muted-foreground">×</span>
            <Input
              aria-label="Height"
              inputMode="numeric"
              placeholder="Height"
              value={o.window_height ?? ""}
              onChange={(e) => set("window_height", num(e.target.value))}
            />
          </div>
          <p className="-mt-2 text-xs text-muted-foreground">
            The size the game opens at. Empty for Minecraft's own.
          </p>
          <Check
            label="Start maximised"
            hint="As big as the screen allows. A size above wins."
            on={o.maximized ?? false}
            onChange={(v) => set("maximized", v)}
          />
          <Check
            label="Start in fullscreen"
            on={o.fullscreen ?? false}
            onChange={(v) => set("fullscreen", v)}
          />
        </Section>

        <Section title="While it runs">
          <Field label="The launcher" hint="Closing it gives the game the memory it was using.">
            <select
              aria-label="The launcher while it runs"
              value={launcher}
              onChange={(e) =>
                set(
                  "keep_launcher_open",
                  e.target.value === "open" ? true : e.target.value === "close" ? false : null,
                )
              }
              className="h-10 w-full rounded-md bg-sunken px-3 text-sm font-semibold outline-none focus-visible:ring-3 focus-visible:ring-ring/35"
            >
              <option value="default">Same as Settings</option>
              <option value="close">Close it, and reopen when the game exits</option>
              <option value="open">Keep it open</option>
            </select>
          </Field>
          {(advanced || inst.launch?.show_console) && (
            <Check
              label="Show the console when it starts"
              hint="Opens its Console tab with what the game prints. Keeps the launcher open unless set to close."
              on={o.show_console ?? false}
              onChange={(v) => set("show_console", v)}
            />
          )}
        </Section>

        <button
          type="button"
          aria-expanded={expanded}
          onClick={() => setOpen(!expanded)}
          className="flex items-center gap-2 self-start text-sm font-bold text-muted-foreground hover:text-foreground"
        >
          <ChevronDown
            className={cn(
              "size-4 transition-transform duration-200 motion-reduce:transition-none",
              !expanded && "-rotate-90",
            )}
          />
          Advanced
        </button>

        {expanded && (
          <div className="-mt-2 flex animate-[popover-in_180ms_var(--ease-out)_both] flex-col gap-7 motion-reduce:animate-none">
            {isLinux && <PerformanceSection o={o} set={set} />}

            <Section title="Java and launch">
              <JavaField o={o} set={set} />

              <Field
                label="Java arguments"
                hint={[
                  ...argsCheck.warnings,
                  "Added after Swoop's own. Most people never need these.",
                ].join(" ")}
                error={argsCheck.errors.length ? argsCheck.errors.join(" ") : null}
              >
                <textarea
                  aria-label="Java arguments"
                  value={argsText}
                  onChange={(e) => {
                    setTypedArgs(e.target.value);
                    setArgsDefault(false);
                  }}
                  rows={2}
                  spellCheck={false}
                  placeholder="-Xss2M -Dsome.option=true"
                  className="w-full resize-y rounded-md bg-sunken px-3.5 py-2.5 font-mono text-xs outline-none focus-visible:ring-3 focus-visible:ring-ring/35"
                />
                {(defaultArgs.length > 0 || argsDefault) && (
                  <DefaultLine
                    setting="default-jvm-args"
                    usesDefault={argsDefault}
                    onReset={followDefaultArgs}
                  />
                )}
              </Field>

              <Field
                label="Minimum memory"
                hint="-Xms: what the game takes at the start. The most it can use is on the Settings card."
              >
                <Input
                  aria-label="Minimum memory"
                  inputMode="numeric"
                  placeholder="MB, e.g. 1024"
                  value={o.memory_min_mb ?? ""}
                  onChange={(e) => set("memory_min_mb", num(e.target.value))}
                />
              </Field>

              <WorldField
                inst={inst}
                value={o.world ?? ""}
                onChange={(v) => set("world", v || null)}
              />

              {/* "Play as" picks the name now. One set before still wins, so it stays visible
                  until it's emptied. */}
              {inst.launch?.offline_name && (
                <Field
                  label="Offline name"
                  hint="Set earlier, and used instead of the offline name in Play as. Empty it to use Play as."
                >
                  <Input
                    aria-label="Offline name"
                    maxLength={16}
                    value={o.offline_name ?? ""}
                    onChange={(e) => set("offline_name", e.target.value || null)}
                  />
                </Field>
              )}

              <Field
                label="Game folder"
                hint="Run the game somewhere else. Relative paths start in the instance folder."
              >
                <Input
                  aria-label="Game folder"
                  placeholder="The instance folder"
                  value={o.game_dir ?? ""}
                  onChange={(e) => set("game_dir", e.target.value || null)}
                  className="font-mono text-xs"
                />
              </Field>

              <Field
                label="Environment variables"
                hint="One KEY=value per line, set for the game and the commands below."
                error={envParsed.bad.length ? `Not KEY=value: ${envParsed.bad.join(", ")}` : null}
              >
                <textarea
                  aria-label="Environment variables"
                  value={env}
                  onChange={(e) => setEnv(e.target.value)}
                  rows={2}
                  placeholder="MESA_GL_VERSION_OVERRIDE=4.5"
                  className="w-full resize-y rounded-md bg-sunken px-3.5 py-2.5 font-mono text-xs outline-none focus-visible:ring-3 focus-visible:ring-ring/35"
                />
              </Field>
            </Section>

            <div className="flex flex-col gap-4 rounded-lg bg-sunken/60 p-4">
              <p className="flex items-start gap-2 text-xs text-muted-foreground">
                <TriangleAlert className="mt-0.5 size-4 shrink-0 text-warn" />
                These run on your computer with your permissions. Variables like $INST_DIR,
                $INST_MC_DIR, $INST_NAME and $INST_JAVA work, as in Prism Launcher.
              </p>
              <Field
                label="Wrapper command"
                hint="The game runs through it, e.g. nice -n 5. Switches above come first."
                error={wrapperError}
              >
                <Input
                  aria-label="Wrapper command"
                  value={o.wrapper ?? ""}
                  onChange={(e) => set("wrapper", e.target.value || null)}
                  className="font-mono text-xs"
                />
              </Field>
              <Field label="Before launch" hint="If it fails, the game doesn't start.">
                <Input
                  aria-label="Before launch"
                  value={o.pre_launch ?? ""}
                  onChange={(e) => set("pre_launch", e.target.value || null)}
                  className="font-mono text-xs"
                />
              </Field>
              <Field label="After the game exits">
                <Input
                  aria-label="After the game exits"
                  value={o.post_exit ?? ""}
                  onChange={(e) => set("post_exit", e.target.value || null)}
                  className="font-mono text-xs"
                />
              </Field>
            </div>

            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="self-start"
              onClick={() => {
                // Keeps the choices that aren't Advanced, and whether memory follows the default.
                setO((p) =>
                  clean({
                    window_width: p.window_width,
                    window_height: p.window_height,
                    maximized: p.maximized,
                    fullscreen: p.fullscreen,
                    keep_launcher_open: p.keep_launcher_open,
                    show_console: p.show_console,
                    default_memory: p.default_memory,
                  }),
                );
                setEnv("");
                if (defaultArgs.length > 0) followDefaultArgs();
                else {
                  setTypedArgs("");
                  setArgsDefault(false);
                }
              }}
            >
              <RotateCcw /> Reset Advanced to Swoop's defaults
            </Button>
          </div>
        )}
      </div>

      <DialogFooter className="m-0 items-center p-6">
        {save.error && (
          <p className="mr-auto text-sm text-danger-text" role="alert">
            {save.error.message}
          </p>
        )}
        <Button type="button" variant="secondary" onClick={onClose}>
          Cancel
        </Button>
        <Button
          type="submit"
          disabled={
            !dirty ||
            !newName ||
            save.isPending ||
            Boolean(wrapperError) ||
            envParsed.bad.length > 0 ||
            argsCheck.errors.length > 0
          }
        >
          Save
        </Button>
      </DialogFooter>
    </form>
  );
}

/** Linux only: GameMode, MangoHud, the discrete GPU and the system's libraries (swoop-core
 *  native.rs). */
function PerformanceSection({
  o,
  set,
}: {
  o: LaunchOverrides;
  set: <K extends keyof LaunchOverrides>(k: K, v: LaunchOverrides[K]) => void;
}) {
  return (
    <Section title="Performance">
      <Check
        label="Feral GameMode"
        hint="Runs it through gamemoderun, if GameMode is installed."
        on={o.gamemode ?? false}
        onChange={(v) => set("gamemode", v)}
      />
      <Check
        label="MangoHud"
        hint="Shows frame rate and load over the game, if MangoHud is installed."
        on={o.mangohud ?? false}
        onChange={(v) => set("mangohud", v)}
      />
      <Check
        label="Use the discrete GPU"
        hint="On laptops with two GPUs: PRIME offload, as prime-run does."
        on={o.discrete_gpu ?? false}
        onChange={(v) => set("discrete_gpu", v)}
      />
      <Check
        label="Use the system's GLFW"
        hint="Minecraft 1.13 and newer. Helps on Wayland and unusual setups."
        on={o.system_glfw ?? false}
        onChange={(v) => set("system_glfw", v)}
      />
      <Check
        label="Use the system's OpenAL"
        hint="Minecraft 1.13 and newer. For sound problems."
        on={o.system_openal ?? false}
        onChange={(v) => set("system_openal", v)}
      />
    </Section>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section aria-label={title} className="flex flex-col gap-4">
      <h3 className="font-bold">{title}</h3>
      {children}
    </section>
  );
}

function Check({
  label,
  hint,
  on,
  onChange,
}: {
  label: string;
  hint?: string;
  on: boolean;
  onChange: (on: boolean) => void;
}) {
  return (
    <label className="flex cursor-pointer items-start gap-2.5 text-sm">
      <input
        type="checkbox"
        className="mt-0.5 size-4 shrink-0 accent-[var(--color-brand)]"
        checked={on}
        onChange={(e) => onChange(e.target.checked)}
      />
      <span className="flex flex-col gap-0.5">
        <span className="font-semibold">{label}</span>
        {hint && <span className="text-xs text-muted-foreground">{hint}</span>}
      </span>
    </label>
  );
}

function JavaField({
  o,
  set,
}: {
  o: LaunchOverrides;
  set: <K extends keyof LaunchOverrides>(k: K, v: LaunchOverrides[K]) => void;
}) {
  const java = useQuery(powerQueries.java());
  const mode = o.java_path ? "custom" : o.java_major ? `swoop:${o.java_major}` : "auto";
  const [path, setPath] = useState(o.java_path ?? "");
  const [checked, setChecked] = useState<JavaInfo | null>(null);
  const check = useMutation({
    mutationFn: () => power("java_check", { path }),
    onSuccess: (j) => {
      setChecked(j);
      set("java_path", j.path);
    },
  });
  const all = [...(java.data?.managed ?? []), ...(java.data?.detected ?? [])];
  return (
    <Field
      label="Java"
      hint="Swoop picks the right Java for each version. Change it only if you need a specific one."
    >
      <select
        aria-label="Java"
        value={mode === "custom" ? "custom" : mode}
        onChange={(e) => {
          const v = e.target.value;
          if (v === "auto") {
            set("java_path", null);
            set("java_major", null);
          } else if (v.startsWith("swoop:")) {
            set("java_path", null);
            set("java_major", Number(v.slice(6)));
          } else if (v.startsWith("path:")) {
            set("java_major", null);
            set("java_path", v.slice(5));
            setPath(v.slice(5));
          } else {
            set("java_major", null);
            set("java_path", path || " ");
          }
        }}
        className="h-10 w-full rounded-md bg-sunken px-3 text-sm font-semibold outline-none focus-visible:ring-3 focus-visible:ring-ring/35"
      >
        <option value="auto">Automatic (recommended)</option>
        {[8, 17, 21, 25].map((m) => (
          <option key={m} value={`swoop:${m}`}>
            Swoop's Java {m}
          </option>
        ))}
        {all
          .filter((j) => !j.managed)
          .map((j) => (
            <option key={j.path} value={`path:${j.path}`}>
              Java {j.major} · {j.vendor} ({j.arch})
            </option>
          ))}
        <option value="custom">Another java binary…</option>
      </select>
      {mode === "custom" && (
        <div className="mt-2 flex gap-2">
          <Input
            aria-label="Path to java"
            placeholder="/path/to/bin/java"
            value={path.trim()}
            onChange={(e) => {
              setPath(e.target.value);
              setChecked(null);
            }}
            className="font-mono text-xs"
          />
          <Button
            type="button"
            variant="secondary"
            onClick={() => check.mutate()}
            disabled={!path.trim() || check.isPending}
          >
            Check
          </Button>
        </div>
      )}
      {mode === "custom" && checked && (
        <p className="mt-1.5 text-xs text-ok-text">
          Java {checked.version} by {checked.vendor}, {checked.arch}
        </p>
      )}
      {check.error && <p className="mt-1.5 text-xs text-danger-text">{check.error.message}</p>}
    </Field>
  );
}

function WorldField({
  inst,
  value,
  onChange,
}: {
  inst: Instance;
  value: string;
  onChange: (v: string) => void;
}) {
  const worlds = useQuery(powerQueries.worlds(inst.name));
  const newEnough = !/^1\.(\d|1\d)(\.|$)/.test(inst.game_version);
  return (
    <Field
      label="Open a world on start"
      hint={
        newEnough
          ? "Skips the title screen and opens this world."
          : "Needs Minecraft 1.20 or newer."
      }
    >
      <select
        aria-label="Open a world on start"
        value={value}
        disabled={!newEnough}
        onChange={(e) => onChange(e.target.value)}
        className="h-10 w-full rounded-md bg-sunken px-3 text-sm font-semibold outline-none disabled:opacity-50"
      >
        <option value="">No, show the title screen</option>
        {worlds.data?.map((w) => (
          <option key={w.folder} value={w.folder}>
            {w.name}
          </option>
        ))}
      </select>
    </Field>
  );
}

function Field({
  label,
  hint,
  error,
  children,
}: {
  label: string;
  hint?: string;
  error?: string | null;
  children: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <span className="pixel-label">{label}</span>
      {children}
      {error ? (
        <p className="text-xs text-danger-text">{error}</p>
      ) : (
        hint && <p className="text-xs text-muted-foreground">{hint}</p>
      )}
    </div>
  );
}

/** Drop empty values so an untouched form compares equal to what's saved. `false` is kept
 *  only for keep_launcher_open, where it means "close it" rather than "not set". */
export function clean(o: LaunchOverrides): LaunchOverrides {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(o)) {
    if (v === null || v === undefined || v === "") continue;
    if (v === false && k !== "keep_launcher_open") continue;
    if (typeof v === "string" && !v.trim()) continue;
    if (k === "env" && Object.keys(v as object).length === 0) continue;
    out[k] = typeof v === "string" ? v.trim() : v;
  }
  return out as LaunchOverrides;
}
