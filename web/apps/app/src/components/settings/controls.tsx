// The controls behind each setting in components/settings/registry.tsx. Each one reads and
// saves its own value; the row around it (components/settings/parts.tsx) gives it its name.
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import {
  ArrowRight,
  Check,
  Download,
  ExternalLink,
  FolderOpen,
  KeyRound,
  LogIn,
  Plus,
  Trash2,
  WifiOff,
  X,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { RemoveAccountDialog } from "@/components/account-switch";
import { Mark } from "@/components/brand";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { ImportDialog } from "@/components/import-dialog";
import { PlayerHead } from "@/components/pixel";
import { Segmented } from "@/components/segmented";
import { type ControlProps, Switch } from "@/components/settings/parts";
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
import { ACCENTS, accentById } from "@/lib/accent";
import { isCloudError } from "@/lib/cloud";
import { cn } from "@/lib/cn";
import { TRADEMARK_NOTICE } from "@/lib/covers";
import { signInProblem } from "@/lib/errors";
import { memory } from "@/lib/format";
import {
  type AllowRequests,
  type FriendSettings,
  friends,
  friendsPanel,
  friendsQueries,
} from "@/lib/friends";
import { HELP_LINKS, openPage, reportProblem, versionLabel } from "@/lib/help";
import { checkJvmArgs, formatJvmArgs, parseJvmArgs } from "@/lib/jvm-args";
import { modpackQueries } from "@/lib/modpacks";
import { packQueries, setCoreDefault } from "@/lib/pack";
import {
  type JavaInfo,
  onPowerProgress,
  type Prefs,
  power,
  powerQueries,
  savePrefs,
} from "@/lib/power";
import { queries } from "@/lib/queries";
import { settingsLink } from "@/lib/settings-link";
import { appVersion, call, type DeviceCode, type ThemeChoice } from "@/lib/swoop";
import { resolveTheme, setAccent, setTheme, useAccent, useTheme } from "@/lib/theme";
import {
  checkedAgo,
  statusLine,
  type UpdateChannel,
  type UpdateStatus,
  updateKey,
  useUpdateStatus,
} from "@/lib/updates";
import { MemorySlider } from "@/routes/instance";

// ---------- shared ----------

/** Swoop's preferences (lib/power.ts) and a save that merges into them. */
function usePrefs() {
  const qc = useQueryClient();
  const prefs = useQuery(powerQueries.prefs());
  const save = useMutation({
    mutationFn: (next: Partial<Prefs>) => savePrefs(qc, next),
    onError: (e) => toast.error("Couldn't save", e.message),
  });
  return { prefs: prefs.data, save };
}

/** Runs one of Swoop's actions and says so when it fails. */
const run = (what: () => Promise<unknown>) => () =>
  void what().catch((e: unknown) =>
    toast.error("That didn't work", e instanceof Error ? e.message : String(e)),
  );

// ---------- General ----------

/** Swoop updating itself: where it stands, when it last looked, and a way to look now. */
export function UpdatesControl() {
  const client = useQueryClient();
  const status = useUpdateStatus();
  const set = (s: UpdateStatus) => client.setQueryData(updateKey, s);
  const check = useMutation({
    mutationFn: () => call("app_update_check"),
    onSuccess: set,
    onError: (e) => toast.error("Couldn't check for updates", e.message),
  });
  const restart = useMutation({
    mutationFn: () => call("app_update_restart"),
    onSuccess: set,
    onError: (e) => toast.error("Couldn't install the update", e.message),
  });
  const s = status.data;
  if (!s) return null;
  const busy = s.checking || check.isPending;
  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm" aria-live="polite">
        {statusLine(s)}{" "}
        {s.supported ? (
          <span className="text-muted-foreground">{checkedAgo(s.lastChecked)}</span>
        ) : (
          <button
            type="button"
            className="rounded-sm font-bold text-brand underline-offset-4 outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/45"
            onClick={() => openPage(s.releases)}
          >
            Get new versions on GitHub
          </button>
        )}
      </p>
      <div className="flex flex-wrap items-center gap-3">
        {s.supported && (
          <Button variant="secondary" size="sm" disabled={busy} onClick={() => check.mutate()}>
            {busy ? "Checking…" : "Check now"}
          </Button>
        )}
        {s.ready && s.available && (
          <Button
            size="sm"
            disabled={s.restartPending || restart.isPending}
            onClick={() => restart.mutate()}
          >
            {s.restartPending ? "Restarts when you close the game" : "Restart now"}
          </Button>
        )}
        {s.ready && s.available?.notes && (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => openPage(s.available?.notes ?? s.releases)}
          >
            <ExternalLink />
            Release notes
          </Button>
        )}
      </div>
    </div>
  );
}

export function useUpdatesSupported() {
  return useUpdateStatus().data?.supported ?? false;
}

export function UpdateChannelControl({ labelId }: ControlProps) {
  const client = useQueryClient();
  const status = useUpdateStatus();
  const channel = useMutation({
    mutationFn: (c: UpdateChannel) => call("set_update_channel", { channel: c }),
    onSuccess: (s) => client.setQueryData(updateKey, s),
    onError: (e) => toast.error("Couldn't change the channel", e.message),
  });
  const s = status.data;
  if (!s) return null;
  return (
    <Segmented
      label="Update channel"
      labelledBy={labelId}
      value={s.channel}
      onChange={(c) => channel.mutate(c)}
      options={[
        { value: "stable", label: "Stable" },
        { value: "beta", label: "Beta" },
      ]}
    />
  );
}

export function ShowAdvancedControl(props: ControlProps) {
  const { prefs, save } = usePrefs();
  return (
    <Switch
      {...props}
      on={prefs?.show_advanced ?? false}
      disabled={!prefs}
      onChange={(on) => save.mutate({ show_advanced: on })}
    />
  );
}

// ---------- Appearance ----------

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

// ---------- Accounts ----------

type Mode = "offline" | "microsoft";

/** Who you play as: an offline name, or one of your Microsoft accounts. */
export function AccountControl() {
  const client = useQueryClient();
  const accounts = useQuery(queries.accounts());
  const view = accounts.data;
  const [mode, setMode] = useState<Mode>("offline");
  const [name, setName] = useState("");
  useEffect(() => {
    if (!view) return;
    setMode(view.active_account || !view.can_play_offline ? "microsoft" : "offline");
    setName(view.offline_name);
  }, [view]);
  const refresh = () => client.invalidateQueries({ queryKey: queries.accounts().queryKey });
  const choose = useMutation({
    mutationFn: (args: { offlineName: string; activeAccount: string | null }) =>
      call("set_player", args),
    onSuccess: () => refresh(),
    onError: (e) => toast.error("Couldn't change the player", e.message),
  });
  const [removing, setRemoving] = useState<string | null>(null);
  if (!view) return null;

  return (
    <div className="flex flex-col gap-5">
      {view.can_play_offline ? (
        <Segmented<Mode>
          label="Account type"
          value={mode}
          onChange={(m) => {
            setMode(m);
            if (m === "offline" && view.active_account)
              choose.mutate({ offlineName: view.offline_name, activeAccount: null });
          }}
          options={[
            { value: "offline", label: "Offline", icon: <WifiOff /> },
            { value: "microsoft", label: "Microsoft", icon: <KeyRound /> },
          ]}
        />
      ) : (
        <p className="text-sm">
          Sign in with the Microsoft account that owns Minecraft. After that you can play offline
          too.
        </p>
      )}
      {mode === "offline" && view.can_play_offline ? (
        <div className="flex items-center gap-4">
          <PlayerHead className="size-12 shadow-[0_4px_0_var(--color-edge)]" />
          <form
            className="flex w-full max-w-sm gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              choose.mutate({ offlineName: name, activeAccount: null });
            }}
          >
            <Input
              aria-label="Offline name"
              value={name}
              onChange={(e) => setName(e.target.value.replace(/[^A-Za-z0-9_]/g, "").slice(0, 16))}
              placeholder="Your username"
              spellCheck={false}
            />
            <Button
              type="submit"
              variant="secondary"
              disabled={
                !name || choose.isPending || (name === view.offline_name && !view.active_account)
              }
            >
              {name === view.offline_name && !view.active_account ? "Saved" : "Save"}
            </Button>
          </form>
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          {view.accounts.map((a) => {
            const on = view.active_account?.toLowerCase() === a.name.toLowerCase();
            return (
              <div
                key={a.uuid}
                className={cn(
                  "flex items-center gap-3 rounded-lg p-3",
                  on ? "bg-brand-wash" : "bg-sunken",
                )}
              >
                <PlayerHead uuid={a.uuid} className="size-10" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-extrabold">{a.name}</span>
                  <span className="pixel-label text-[0.6875rem]">
                    {on ? "Playing as" : "Saved"}
                  </span>
                </span>
                {!on && (
                  <Button
                    size="sm"
                    onClick={() =>
                      choose.mutate({ offlineName: view.offline_name, activeAccount: a.name })
                    }
                  >
                    Use
                  </Button>
                )}
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label={`Remove ${a.name}`}
                  onClick={() => setRemoving(a.name)}
                >
                  <Trash2 />
                </Button>
              </div>
            );
          })}
          {removing && (
            <RemoveAccountDialog name={removing} open onClose={() => setRemoving(null)} />
          )}
          <MicrosoftSignIn />
        </div>
      )}
    </div>
  );
}

function MicrosoftSignIn() {
  const client = useQueryClient();
  const [code, setCode] = useState<DeviceCode | null>(null);
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Each sign-in counts up; Cancel moves on, so a sign-in that ends later is ignored.
  const attempt = useRef(0);
  useEffect(
    () => () => {
      attempt.current++;
    },
    [],
  );

  async function signIn() {
    const mine = ++attempt.current;
    setError(null);
    setStarting(true);
    try {
      const c = await call("msa_start");
      if (mine !== attempt.current) return;
      setCode(c);
      setStarting(false);
      const account = await call("msa_finish");
      if (mine !== attempt.current) return;
      setCode(null);
      await client.invalidateQueries({ queryKey: queries.accounts().queryKey });
      toast.success(`Signed in as ${account.name}`);
    } catch (e) {
      if (mine !== attempt.current) return;
      setCode(null);
      setStarting(false);
      setError(e instanceof Error ? e.message : String(e));
    }
  }
  function cancel() {
    attempt.current++;
    setCode(null);
    setStarting(false);
  }
  const problem = error ? signInProblem(error) : null;

  return (
    <div className="flex flex-col gap-3">
      {code ? (
        <div className="flex flex-col gap-3 rounded-lg bg-sunken p-5">
          <p className="text-sm">Open Microsoft's sign-in page and enter this code:</p>
          <p className="font-mono text-4xl font-medium tracking-[0.12em] text-brand selectable">
            {code.user_code}
          </p>
          <div className="flex flex-wrap items-center gap-3">
            <Button
              onClick={() =>
                void call("open_url", { url: code.verification_uri }).catch((e: Error) =>
                  toast.error(
                    "Couldn't open your browser",
                    `Go to ${code.verification_uri} yourself. (${e.message})`,
                  ),
                )
              }
            >
              <ExternalLink /> Open {new URL(code.verification_uri).host}
            </Button>
            <Button variant="ghost" onClick={cancel}>
              Cancel
            </Button>
            <span className="text-xs text-muted-foreground">Waiting for you to sign in…</span>
          </div>
        </div>
      ) : (
        <div>
          <Button variant="secondary" onClick={() => void signIn()} disabled={starting}>
            <LogIn /> Sign in with Microsoft
          </Button>
          <p className="mt-3 text-xs text-muted-foreground">
            You sign in on Microsoft's own page. Swoop never sees your password.
          </p>
        </div>
      )}
      {problem && (
        <div role="alert" className="rounded-lg bg-danger-wash p-4 text-sm">
          <p className="font-bold text-danger-text">{problem.title}</p>
          <p className="mt-1">{problem.hint}</p>
          {!problem.waiting && (
            <p className="mt-1 text-xs text-muted-foreground selectable">{error}</p>
          )}
        </div>
      )}
    </div>
  );
}

/** Offline names to switch between from the player chip on Play. */
export function OfflineNamesControl() {
  const qc = useQueryClient();
  const names = useQuery(powerQueries.offline());
  const [adding, setAdding] = useState("");
  const save = useMutation({
    mutationFn: (list: string[]) => power("offline_profiles_set", { names: list }),
    onSuccess: () => {
      setAdding("");
      void qc.invalidateQueries({ queryKey: powerQueries.offline().queryKey });
    },
    onError: (e) => toast.error("Couldn't save", e.message),
  });
  const list = names.data ?? [];
  const valid = /^[A-Za-z0-9_]{1,16}$/.test(adding.trim());
  return (
    <div className="flex flex-col gap-3">
      {list.length > 0 && (
        <ul className="flex flex-wrap gap-2">
          {list.map((n) => (
            <li
              key={n}
              className="flex items-center gap-1 rounded-md bg-sunken py-1 pr-1 pl-3 text-sm font-semibold"
            >
              {n}
              <button
                type="button"
                aria-label={`Remove ${n}`}
                onClick={() => save.mutate(list.filter((x) => x !== n))}
                className="grid size-6 place-items-center rounded-sm text-muted-foreground outline-none hover:bg-muted hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/45"
              >
                <X className="size-3.5" />
              </button>
            </li>
          ))}
        </ul>
      )}
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (valid) save.mutate([...list, adding.trim()]);
        }}
      >
        <Input
          aria-label="New offline name"
          placeholder="Add a name"
          maxLength={16}
          value={adding}
          onChange={(e) => setAdding(e.target.value)}
          className={cn("max-w-56", adding && !valid && "ring-3 ring-destructive/40")}
        />
        <Button type="submit" variant="secondary" disabled={!valid || save.isPending}>
          <Plus /> Add
        </Button>
      </form>
    </div>
  );
}

/** Skins live in the Wardrobe; Settings only points there. */
export function SkinControl() {
  const navigate = useNavigate();
  return (
    <Button variant="secondary" onClick={() => void navigate({ to: "/wardrobe" })}>
      Open the Wardrobe <ArrowRight />
    </Button>
  );
}

// ---------- Friends and privacy ----------

/** Friend settings live on Swoop's servers, so they follow the account. */
function useFriendSettings() {
  const client = useQueryClient();
  const me = useQuery(friendsQueries.me());
  const uuid = me.data?.state === "signed_in" ? me.data.uuid : "";
  const settings = useQuery({ ...friendsQueries.settings(uuid), enabled: !!uuid });
  const key = friendsQueries.settings(uuid).queryKey;
  const save = useMutation({
    mutationFn: (next: FriendSettings) => friends.setSettings(uuid, next),
    onMutate: (next) => {
      const before = client.getQueryData<FriendSettings>(key);
      client.setQueryData(key, next);
      return { before };
    },
    onError: (e, _next, ctx) => {
      client.setQueryData(key, ctx?.before);
      toast.error("Couldn't change friend settings", isCloudError(e) ? e.message : String(e));
    },
    onSuccess: (saved) => client.setQueryData(key, saved),
  });
  const s = settings.data;
  return {
    state: me.data?.state,
    s,
    set: (patch: Partial<FriendSettings>) => s && save.mutate({ ...s, ...patch }),
  };
}

export const useFriendsSignedIn = () => useQuery(friendsQueries.me()).data?.state === "signed_in";
export const useFriendsSignedOut = () => {
  const state = useQuery(friendsQueries.me()).data?.state;
  return state !== undefined && state !== "signed_in";
};

/** Not signed in to Swoop's friends: what to do about it. */
export function FriendsAccountControl() {
  const navigate = useNavigate();
  const { state } = useFriendSettings();
  if (state === "offline")
    return (
      <Button variant="secondary" onClick={() => void navigate(settingsLink("account"))}>
        Add a Microsoft account
      </Button>
    );
  return (
    <Button variant="secondary" onClick={() => friendsPanel.open()}>
      Open Friends
    </Button>
  );
}

export function FriendRequestsControl({ labelId }: ControlProps) {
  const { s, set } = useFriendSettings();
  if (!s) return null;
  return (
    <Segmented<AllowRequests>
      label="Who can send you friend requests"
      labelledBy={labelId}
      value={s.allowRequests}
      onChange={(allowRequests) => set({ allowRequests })}
      options={[
        { value: "everyone", label: "Everyone" },
        { value: "friends_of_friends", label: "Friends of friends" },
        { value: "none", label: "No one" },
      ]}
    />
  );
}

export function FriendsShowServerControl(props: ControlProps) {
  const { s, set } = useFriendSettings();
  return (
    <Switch
      {...props}
      on={s?.showServer ?? false}
      disabled={!s}
      onChange={(showServer) => set({ showServer })}
    />
  );
}

export function AppearOfflineControl(props: ControlProps) {
  const { s, set } = useFriendSettings();
  return (
    <Switch
      {...props}
      on={s?.appearOffline ?? false}
      disabled={!s}
      onChange={(appearOffline) => set({ appearOffline })}
    />
  );
}

/** The Swoop badge other players' games show by your name; kept on Swoop's servers. */
export function SwoopBadgeControl(props: ControlProps) {
  const client = useQueryClient();
  const me = useQuery(friendsQueries.me());
  const uuid = me.data?.state === "signed_in" ? me.data.uuid : "";
  const badge = useQuery({ ...friendsQueries.badge(uuid), enabled: !!uuid });
  const key = friendsQueries.badge(uuid).queryKey;
  const save = useMutation({
    mutationFn: (show: boolean) => friends.setBadge(uuid, show),
    onMutate: (show) => {
      const before = client.getQueryData<boolean>(key);
      client.setQueryData(key, show);
      return { before };
    },
    onError: (e, _show, ctx) => {
      client.setQueryData(key, ctx?.before);
      toast.error("Couldn't change the badge setting", isCloudError(e) ? e.message : String(e));
    },
    onSuccess: (saved) => client.setQueryData(key, saved),
  });
  return (
    <Switch
      {...props}
      on={badge.data ?? true}
      disabled={badge.data === undefined}
      onChange={(show) => save.mutate(show)}
    />
  );
}

function useDiscord() {
  const client = useQueryClient();
  const discord = useQuery(queries.discord());
  const save = useMutation({
    mutationFn: (next: { presence: boolean; showServer: boolean }) =>
      call("set_discord_settings", next),
    onSuccess: () => client.invalidateQueries({ queryKey: queries.discord().queryKey }),
    onError: (e) => toast.error("Couldn't change Discord settings", e.message),
  });
  const view = discord.data;
  return {
    view,
    set: (patch: Partial<{ presence: boolean; showServer: boolean }>) =>
      view && save.mutate({ presence: view.presence, showServer: view.show_server, ...patch }),
  };
}

/** Said beside a Discord switch when this build has no Discord application. */
function NoDiscord() {
  return <span className="text-xs text-muted-foreground">Not in this build</span>;
}

export function DiscordPresenceControl(props: ControlProps) {
  const { view, set } = useDiscord();
  if (!view) return null;
  return (
    <>
      {!view.available && <NoDiscord />}
      <Switch
        {...props}
        on={view.presence}
        disabled={!view.available}
        onChange={(presence) => set({ presence })}
      />
    </>
  );
}

export function DiscordServerControl(props: ControlProps) {
  const { view, set } = useDiscord();
  if (!view) return null;
  return (
    <>
      {!view.available && <NoDiscord />}
      <Switch
        {...props}
        on={view.show_server}
        disabled={!view.available || !view.presence}
        onChange={(showServer) => set({ showServer })}
      />
    </>
  );
}

// ---------- Game ----------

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

const MEMORY_STEPS = [1024, 1536, 2048, 3072, 4096, 6144, 8192, 12288, 16384];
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

// ---------- Modpacks ----------

/** "Add Swoop Core to new modpacks". */
export function CoreDefaultControl(props: ControlProps) {
  const client = useQueryClient();
  const value = useQuery(packQueries.coreDefault());
  const save = useMutation({
    mutationFn: (on: boolean) => setCoreDefault(on),
    onSuccess: () => client.invalidateQueries({ queryKey: packQueries.coreDefault().queryKey }),
    onError: (e) => toast.error("Couldn't change that", e.message),
  });
  return (
    <Switch
      {...props}
      on={value.data ?? false}
      disabled={save.isPending || !value.isSuccess}
      onChange={(on) => save.mutate(on)}
    />
  );
}

/** Bring instances in from Prism, MultiMC, CurseForge, ATLauncher or the official launcher. */
export function ImportControl() {
  const [open, setOpen] = useState(false);
  const sources = useQuery(powerQueries.sources());
  const found = sources.data ?? [];
  return (
    <>
      {found.length > 0 && (
        <span className="text-xs text-muted-foreground">
          Found {found.map((s) => `${s.label} (${s.instances.length})`).join(", ")}
        </span>
      )}
      <Button variant="secondary" onClick={() => setOpen(true)}>
        <Download /> Import…
      </Button>
      <ImportDialog open={open} onOpenChange={setOpen} />
    </>
  );
}

/** The player's own CurseForge API key, used instead of Swoop's proxy (swoop-core
 *  modpacks/curseforge.rs). An advanced option; removing it is in the danger area. */
function useCurseforgeKey() {
  const qc = useQueryClient();
  const status = useQuery(modpackQueries.curseforgeKey());
  const save = useMutation({
    mutationFn: (k: string) => call("set_curseforge_key", { key: k }),
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: modpackQueries.curseforgeKey().queryKey });
      await qc.invalidateQueries({ queryKey: ["modpack-search", "curseforge"] });
    },
    onError: (e) => toast.error("Couldn't save the key", e.message),
  });
  return { s: status.data, save };
}

export function CurseforgeKeyControl() {
  const { s, save } = useCurseforgeKey();
  const [key, setKey] = useState("");
  return (
    <div className="flex flex-col gap-2">
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (key.trim()) save.mutate(key.trim(), { onSuccess: () => setKey("") });
        }}
      >
        <Input
          aria-label="CurseForge API key"
          type="password"
          autoComplete="off"
          placeholder={s?.own ? "Your key is saved" : "From console.curseforge.com"}
          value={key}
          onChange={(e) => setKey(e.target.value)}
          className="max-w-md font-mono text-xs"
        />
        <Button type="submit" variant="secondary" disabled={!key.trim() || save.isPending}>
          Save
        </Button>
      </form>
      <p className="text-xs text-muted-foreground">
        {s?.own
          ? "Swoop calls CurseForge with your key. Remove it to go back to Swoop's own access."
          : "Only needed if CurseForge can't be reached through Swoop. Keys come from console.curseforge.com."}
      </p>
    </div>
  );
}

export const useHasOwnCurseforgeKey = () =>
  useQuery(modpackQueries.curseforgeKey()).data?.own ?? false;

export function RemoveCurseforgeKeyControl() {
  const { save } = useCurseforgeKey();
  const [asking, setAsking] = useState(false);
  return (
    <>
      <Button variant="destructive" disabled={save.isPending} onClick={() => setAsking(true)}>
        <Trash2 /> Remove key
      </Button>
      <ConfirmDialog
        open={asking}
        title="Remove your CurseForge key?"
        body="Swoop forgets it. You can paste it again later."
        action="Remove key"
        busy={save.isPending}
        onConfirm={() => save.mutate("", { onSuccess: () => setAsking(false) })}
        onClose={() => setAsking(false)}
      />
    </>
  );
}

// ---------- Downloads and storage ----------

export function ParallelDownloadsControl() {
  const { prefs, save } = usePrefs();
  const saved = prefs?.parallel_downloads ? String(prefs.parallel_downloads) : "";
  const [value, setValue] = useState("");
  useEffect(() => setValue(saved), [saved]);
  const n = Number.parseInt(value, 10);
  const ok = !value || (n >= 1 && n <= 128);
  return (
    <form
      className="flex gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        if (ok) save.mutate({ parallel_downloads: value ? n : null });
      }}
    >
      <Input
        aria-label="Downloads at once"
        inputMode="numeric"
        placeholder="32"
        value={value}
        aria-invalid={!ok}
        onChange={(e) => setValue(e.target.value.replace(/\D/g, ""))}
        className="w-20 text-center tabular-nums"
      />
      <Button
        type="submit"
        variant="secondary"
        disabled={!prefs || value === saved || !ok || save.isPending}
      >
        {value === saved ? "Saved" : "Save"}
      </Button>
    </form>
  );
}

export function ProxyControl() {
  const { prefs, save } = usePrefs();
  const saved = prefs?.proxy ?? "";
  const [value, setValue] = useState("");
  useEffect(() => setValue(saved), [saved]);
  return (
    <form
      className="flex gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        save.mutate({ proxy: value.trim() || null });
      }}
    >
      <Input
        aria-label="Proxy"
        placeholder="http://host:port or socks5://host:port"
        value={value}
        onChange={(e) => setValue(e.target.value)}
        className="max-w-md font-mono text-xs"
        spellCheck={false}
      />
      <Button
        type="submit"
        variant="secondary"
        disabled={!prefs || value.trim() === saved || save.isPending}
      >
        {value.trim() === saved ? "Saved" : "Save"}
      </Button>
    </form>
  );
}

export function DataFolderControl() {
  const folder = useQuery(powerQueries.dataFolder());
  const [open, setOpen] = useState(false);
  const [to, setTo] = useState("");
  const [stage, setStage] = useState<string | null>(null);
  useEffect(() => {
    if (!open) return;
    let stop: (() => void) | undefined;
    void onPowerProgress((p) => {
      if (p.instance !== "data-folder") return;
      if (p.stage) setStage(p.stage);
      if (p.done !== null && p.total) setStage(`Moving files ${p.done} of ${p.total}`);
    }).then((u) => {
      stop = u;
    });
    return () => stop?.();
  }, [open]);
  const move = useMutation({
    mutationFn: () => power("data_folder_move", { to: to.trim() }),
    onError: (e) => {
      setStage(null);
      toast.error("Couldn't move Swoop's data", e.message);
    },
  });
  const f = folder.data;
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center gap-2">
        <code className="selectable min-w-0 flex-1 truncate rounded-md bg-sunken px-3 py-2.5 text-xs">
          {f?.current ?? "…"}
        </code>
        <Button variant="secondary" onClick={() => setOpen(true)} disabled={!f || f.fixed}>
          <FolderOpen /> Move…
        </Button>
      </div>
      {f?.fixed && (
        <p className="text-xs text-muted-foreground">
          Set by SWOOP_HOME, so it can't be moved from here.
        </p>
      )}
      <Dialog open={open} onOpenChange={(o) => !move.isPending && setOpen(o)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Move Swoop's data</DialogTitle>
            <DialogDescription>
              Everything is copied to the new folder first and removed from the old one only once
              it's all there. Swoop restarts when it's done. Stop any running games first.
            </DialogDescription>
          </DialogHeader>
          <Input
            aria-label="New folder"
            placeholder="/Volumes/Games/Swoop"
            value={to}
            onChange={(e) => setTo(e.target.value)}
            className="font-mono text-xs"
          />
          {f && to.trim() !== f.default && (
            <button
              type="button"
              className="self-start text-xs font-bold text-brand hover:underline"
              onClick={() => setTo(f.default)}
            >
              Use the default folder
            </button>
          )}
          {stage && (
            <p aria-live="polite" className="text-sm text-muted-foreground">
              {stage}
            </p>
          )}
          <DialogFooter>
            <Button variant="secondary" onClick={() => setOpen(false)} disabled={move.isPending}>
              Cancel
            </Button>
            <Button onClick={() => move.mutate()} disabled={!to.trim() || move.isPending}>
              {move.isPending ? "Moving…" : "Move and restart"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

// ---------- Help and about ----------

export function ReportProblemControl() {
  return (
    <Button variant="secondary" onClick={run(reportProblem)}>
      <ExternalLink /> Report
    </Button>
  );
}

export function LogsFolderControl() {
  return (
    <Button variant="secondary" onClick={run(() => call("show_logs_folder"))}>
      <FolderOpen /> Show
    </Button>
  );
}

export function HelpSiteControl() {
  return (
    <Button variant="secondary" onClick={run(() => call("open_url", { url: HELP_LINKS.help }))}>
      <ExternalLink /> Open
    </Button>
  );
}

/** Swoop's command line isn't part of the app: the docs say how to get it. */
export function CommandLineControl() {
  return (
    <Button
      variant="secondary"
      onClick={run(() => call("open_url", { url: HELP_LINKS.commandLine }))}
    >
      <ExternalLink /> Open
    </Button>
  );
}

export function LegalControl() {
  return (
    <Button variant="secondary" onClick={run(() => call("open_url", { url: HELP_LINKS.legal }))}>
      <ExternalLink /> Open
    </Button>
  );
}

/** The same version, build and credits as the macOS About panel. */
export function AboutControl() {
  const about = useQuery({
    queryKey: ["about"],
    queryFn: () => call("about"),
    staleTime: Number.POSITIVE_INFINITY,
  });
  const link = (url: string, text: string) => (
    <button
      type="button"
      className="rounded-sm font-semibold text-brand outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/45"
      onClick={() => openPage(url)}
    >
      {text}
    </button>
  );
  const a = about.data;
  return (
    <dl className="grid gap-4 text-sm sm:grid-cols-2">
      <div>
        <dt className="pixel-label">Version</dt>
        <dd className="mt-1 flex items-center gap-2 font-mono">
          <Mark className="size-4" />
          {a ? versionLabel(a.version, a.commit) : appVersion}
        </dd>
      </div>
      <div>
        <dt className="pixel-label">Website</dt>
        <dd className="mt-1">
          {link(a?.website ?? "https://swoopclient.com", "swoopclient.com")} ·{" "}
          {link(HELP_LINKS.source, "Source code")}
        </dd>
      </div>
      <div className="sm:col-span-2">
        <dt className="pixel-label">Credits</dt>
        <dd className="mt-1 flex flex-col gap-2 text-muted-foreground">
          {a?.copyright && <p>{a.copyright}</p>}
          {(a?.credits ?? TRADEMARK_NOTICE).split("\n\n").map((p) => (
            <p key={p}>{p}</p>
          ))}
          <p>Player heads by {link("https://crafatar.com", "Crafatar")}.</p>
        </dd>
      </div>
    </dl>
  );
}
