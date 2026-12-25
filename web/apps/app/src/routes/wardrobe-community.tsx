// The Wardrobe's Community tab: skins other Swoop players shared (Swoop's API), a player
// lookup by name, and sharing your own. Browsing works for everyone; liking, reporting and
// sharing need a Microsoft account signed in to Swoop.
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { Flag, Heart, Library, Paintbrush, Search, Share2, UserRound } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { Segmented } from "@/components/segmented";
import { SkinThumb } from "@/components/skin-thumb";
import { SkinViewer } from "@/components/skin-viewer";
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
import {
  type CloudError,
  type CloudUser,
  cloud,
  type GallerySkin,
  isCloudError,
  REPORT_REASONS,
  type ReportReason,
  type SkinModel,
  type SkinSort,
} from "@/lib/cloud";
import { cn } from "@/lib/cn";
import { formatCount } from "@/lib/skin-editor/format";
import {
  type AccountSkin,
  isValidUsername,
  skinCall,
  skinQueries,
  type Variant,
} from "@/lib/skins";

/** Skins loaded at a time as the grid scrolls. */
const PAGE = 24;
const TAGS = ["pvp", "nature", "dark", "magic", "knight", "desert", "pink"];
const REASON_LABELS: Record<ReportReason, string> = {
  inappropriate: "Inappropriate",
  stolen: "Someone else's skin",
  spam: "Spam",
  other: "Something else",
};

const message = (e: unknown) =>
  isCloudError(e) ? e.message : e instanceof Error ? e.message : String(e);
const base64Of = (dataUrl: string) => dataUrl.slice(dataUrl.indexOf(",") + 1);

/** The signed-in Swoop session for the current account, if any. */
function useCloudUser(account: AccountSkin | undefined) {
  const sessions = useQuery({ queryKey: ["cloud", "sessions"], queryFn: () => cloud.sessions() });
  const user = sessions.data?.find((s) => s.uuid === account?.uuid) ?? null;
  return { user, loading: sessions.isPending };
}

export function CommunityTab({ account }: { account: AccountSkin | undefined }) {
  const [sort, setSort] = useState<SkinSort>("trending");
  const [tag, setTag] = useState<string | null>(null);
  const [typed, setTyped] = useState("");
  const [q, setQ] = useState("");
  const [open, setOpen] = useState<GallerySkin | null>(null);
  const [sharing, setSharing] = useState(false);
  const { user } = useCloudUser(account);

  useEffect(() => {
    const t = setTimeout(() => setQ(typed.trim()), 300);
    return () => clearTimeout(t);
  }, [typed]);

  const list = useInfiniteQuery({
    queryKey: ["cloud", "skins", sort, tag, q, user?.uuid ?? null],
    queryFn: ({ pageParam }) =>
      cloud.skins(
        {
          sort,
          tag: tag ?? undefined,
          q: q || undefined,
          cursor: pageParam ?? undefined,
          limit: PAGE,
        },
        user?.uuid,
      ),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => last.next,
  });
  const skins = useMemo(() => list.data?.pages.flatMap((p) => p.skins) ?? [], [list.data]);

  // Load the next page as the end of the grid comes into view.
  const sentinel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = sentinel.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => {
      if (e?.isIntersecting && list.hasNextPage && !list.isFetchingNextPage)
        void list.fetchNextPage();
    });
    io.observe(el);
    return () => io.disconnect();
  }, [list]);

  return (
    <section aria-label="Community skins" className="flex flex-col gap-5">
      <PlayerLookup />

      <div className="flex flex-wrap items-center gap-3">
        <Segmented<SkinSort>
          label="Sort"
          value={sort}
          onChange={setSort}
          options={[
            { value: "trending", label: "Trending" },
            { value: "popular", label: "Popular" },
            { value: "newest", label: "Newest" },
          ]}
        />
        <div className="relative min-w-48 flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            aria-label="Search skins"
            placeholder="Search skins"
            value={typed}
            onChange={(e) => setTyped(e.target.value)}
            className="pl-9"
          />
        </div>
        <Button variant="secondary" onClick={() => setSharing(true)}>
          <Share2 /> Share a skin
        </Button>
      </div>
      <fieldset className="flex flex-wrap gap-2">
        <legend className="sr-only">Tags</legend>
        {TAGS.map((t) => (
          <button
            key={t}
            type="button"
            aria-pressed={tag === t}
            onClick={() => setTag(tag === t ? null : t)}
            className={cn(
              "rounded-md px-3 py-1.5 text-xs font-bold outline-none transition-[background-color,translate] duration-100 focus-visible:ring-3 focus-visible:ring-ring/45 active:translate-y-px",
              tag === t
                ? "bg-primary text-primary-foreground"
                : "bg-raised text-muted-foreground hover:text-foreground",
            )}
          >
            #{t}
          </button>
        ))}
      </fieldset>

      {list.isError ? (
        <Notice title="Couldn't load community skins">{message(list.error)}</Notice>
      ) : list.isPending ? (
        <Grid>
          {Array.from({ length: 8 }, (_, i) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: placeholders
            <div key={i} className="skeleton aspect-[3/4] rounded-xl" />
          ))}
        </Grid>
      ) : skins.length === 0 ? (
        <Notice title="No skins here yet">
          {q || tag ? "Nothing matches. Try another search or tag." : "Be the first to share one."}
        </Notice>
      ) : (
        <Grid>
          {skins.map((s, i) => (
            <GalleryCard key={s.id} skin={s} index={i % PAGE} onOpen={() => setOpen(s)} />
          ))}
          {list.isFetchingNextPage &&
            Array.from({ length: 4 }, (_, i) => (
              // biome-ignore lint/suspicious/noArrayIndexKey: placeholders
              <div key={`more-${i}`} className="skeleton aspect-[3/4] rounded-xl" />
            ))}
        </Grid>
      )}
      <div ref={sentinel} className="h-px" />

      {open && (
        <SkinDetail skin={open} user={user} account={account} onClose={() => setOpen(null)} />
      )}
      {sharing && <ShareSkinDialog open onOpenChange={setSharing} />}
    </section>
  );
}

function Grid({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[repeat(auto-fill,minmax(8.5rem,1fr))] gap-4">{children}</div>
  );
}

function Notice({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="grid place-items-center gap-2 rounded-xl border-2 border-dashed border-rule p-10 text-center">
      <p className="font-extrabold">{title}</p>
      <p className="max-w-sm text-sm text-muted-foreground">{children}</p>
    </div>
  );
}

function GalleryCard({
  skin,
  index,
  onOpen,
}: {
  skin: GallerySkin;
  index: number;
  onOpen: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onOpen}
      aria-label={skin.owner ? `${skin.name} by ${skin.owner.name}` : skin.name}
      style={{ animationDelay: `${Math.min(index, 11) * 35}ms` }}
      className="chunky press group flex animate-[rise_320ms_var(--ease-out)_both] flex-col text-left outline-none transition-[translate,box-shadow] duration-150 hover:-translate-y-1 hover:shadow-[0_10px_0_var(--color-edge)] focus-visible:ring-3 focus-visible:ring-ring/45 active:translate-y-[6px] active:shadow-none active:duration-75 motion-reduce:animate-none"
    >
      <div className="grid aspect-square place-items-center overflow-hidden rounded-t-xl bg-sunken p-3">
        <SkinThumb
          src={skin.texture}
          variant={skin.model}
          className="transition-transform duration-200 group-hover:scale-105"
        />
      </div>
      <div className="flex flex-col gap-0.5 p-3">
        <span className="truncate text-sm font-extrabold">{skin.name}</span>
        <span className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
          <span className="truncate">{skin.owner?.name}</span>
          <span className="flex shrink-0 items-center gap-1">
            <Heart className={cn("size-3", skin.liked && "fill-primary text-primary")} />
            {formatCount(skin.likes)}
          </span>
        </span>
      </div>
    </button>
  );
}

function SkinDetail({
  skin: initial,
  user,
  account,
  onClose,
}: {
  skin: GallerySkin;
  user: CloudUser | null;
  account: AccountSkin | undefined;
  onClose: () => void;
}) {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [skin, setSkin] = useState(initial);
  const [reporting, setReporting] = useState(false);

  const like = useMutation({
    mutationFn: () => {
      if (!user)
        throw {
          code: "signed_out",
          message: "Sign in to Swoop to like skins.",
        } satisfies CloudError;
      return cloud.like(user.uuid, skin.id, !skin.liked);
    },
    onMutate: () =>
      setSkin((s) => ({ ...s, liked: !s.liked, likes: s.likes + (s.liked ? -1 : 1) })),
    onSuccess: (r) => {
      setSkin((s) => ({ ...s, liked: r.liked, likes: r.likes }));
      void qc.invalidateQueries({ queryKey: ["cloud", "skins"] });
    },
    onError: (e) => {
      setSkin((s) => ({ ...s, liked: !s.liked, likes: s.likes + (s.liked ? -1 : 1) }));
      toast.error("Couldn't like the skin", message(e));
    },
  });
  const save = useMutation({
    mutationFn: async () => {
      const b64 = await cloud.download(skin.id, user?.uuid);
      const bytes = Array.from(atob(b64), (c) => c.charCodeAt(0));
      return skinCall("skins_add_bytes", {
        bytes,
        name: skin.name,
        variant: skin.model,
        source: "community",
      });
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["skins"] });
      toast.success("Added to your skins", skin.name);
    },
    onError: (e) => toast.error("Couldn't add the skin", message(e)),
  });

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-2xl">
        <div className="grid gap-6 sm:grid-cols-[16rem_1fr]">
          <div className="chunky relative overflow-hidden">
            <SkinViewer
              skin={skin.texture}
              variant={skin.model}
              animation="idle"
              zoom={0.75}
              className="aspect-[4/5] w-full"
              label={`${skin.name} in 3D`}
            />
          </div>
          <div className="flex min-w-0 flex-col gap-4">
            <DialogHeader>
              <DialogTitle className="truncate">{skin.name}</DialogTitle>
              <DialogDescription>
                {skin.owner && `Shared by ${skin.owner.name} · `}
                {skin.model === "slim" ? "Slim arms" : "Classic arms"}
              </DialogDescription>
            </DialogHeader>
            {skin.tags.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {skin.tags.map((t) => (
                  <span
                    key={t}
                    className="rounded-md bg-sunken px-2 py-1 text-xs text-muted-foreground"
                  >
                    #{t}
                  </span>
                ))}
              </div>
            )}
            <p className="text-sm text-muted-foreground">
              {formatCount(skin.likes)} likes · {formatCount(skin.downloads)} downloads
            </p>
            <div className="flex flex-wrap gap-2">
              <Button onClick={() => save.mutate()} disabled={save.isPending}>
                <Library /> {save.isPending ? "Adding…" : "Add to my skins"}
              </Button>
              <Button
                variant="secondary"
                onClick={() => void navigate({ to: "/wardrobe/new", search: { remix: skin.id } })}
              >
                <Paintbrush /> Remix
              </Button>
              <Button
                variant="secondary"
                aria-pressed={Boolean(skin.liked)}
                onClick={() => like.mutate()}
                disabled={!user}
                title={user ? undefined : signInHint(account)}
              >
                <Heart className={cn(skin.liked && "fill-current")} />{" "}
                {skin.liked ? "Liked" : "Like"}
              </Button>
            </div>
            {!user && <SignInPrompt account={account} />}
            <DialogFooter className="mt-auto">
              <Button variant="ghost" size="sm" onClick={() => setReporting(true)} disabled={!user}>
                <Flag /> Report
              </Button>
            </DialogFooter>
          </div>
        </div>
        {reporting && user && (
          <ReportDialog user={user} skin={skin} onClose={() => setReporting(false)} />
        )}
      </DialogContent>
    </Dialog>
  );
}

function signInHint(account: AccountSkin | undefined) {
  return account?.kind === "msa"
    ? "Sign in to Swoop to like, report and share skins."
    : "Sign in with Microsoft to like, report and share skins.";
}

/** Not signed in to Swoop: a Microsoft account can sign in right here. */
function SignInPrompt({ account }: { account: AccountSkin | undefined }) {
  const qc = useQueryClient();
  const signIn = useMutation({
    mutationFn: () => {
      if (!account) throw new Error("No account");
      return cloud.signIn(account.uuid);
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["cloud", "sessions"] }),
    onError: (e) => toast.error("Couldn't sign in to Swoop", message(e)),
  });
  if (account?.kind !== "msa")
    return <p className="text-xs text-muted-foreground">{signInHint(account)}</p>;
  return (
    <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
      <span>{signInHint(account)}</span>
      <Button
        size="sm"
        variant="secondary"
        onClick={() => signIn.mutate()}
        disabled={signIn.isPending}
      >
        {signIn.isPending ? "Signing in…" : "Sign in"}
      </Button>
    </div>
  );
}

function ReportDialog({
  user,
  skin,
  onClose,
}: {
  user: CloudUser;
  skin: GallerySkin;
  onClose: () => void;
}) {
  const [reason, setReason] = useState<ReportReason>("inappropriate");
  const report = useMutation({
    mutationFn: () => cloud.report(user.uuid, skin.id, reason),
    onSuccess: () => {
      toast.success("Thanks, we'll take a look");
      onClose();
    },
    onError: (e) => toast.error("Couldn't send the report", message(e)),
  });
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>Report this skin</DialogTitle>
          <DialogDescription>
            Skins with several reports are hidden until someone reviews them.
          </DialogDescription>
        </DialogHeader>
        <Segmented<ReportReason>
          label="Reason"
          value={reason}
          onChange={setReason}
          options={REPORT_REASONS.map((r) => ({ value: r, label: REASON_LABELS[r] }))}
        />
        <DialogFooter>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={() => report.mutate()} disabled={report.isPending}>
            Send report
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ---- player lookup --------------------------------------------------------------------

function PlayerLookup() {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [name, setName] = useState("");
  const find = useMutation({
    mutationFn: (n: string) => skinCall("skins_lookup", { username: n }),
    onError: (e) => toast.error("Couldn't find that player", e.message),
  });
  const save = useMutation({
    mutationFn: (n: string) => skinCall("skins_add_username", { username: n }),
    onSuccess: (e) => {
      void qc.invalidateQueries({ queryKey: ["skins"] });
      toast.success(`Added ${e.name}'s skin`);
    },
    onError: (e) => toast.error("Couldn't add the skin", e.message),
  });
  const found = find.data;

  return (
    <section className="chunky flex flex-col gap-4 p-5">
      <form
        className="flex flex-wrap items-center gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          const n = name.trim();
          if (!isValidUsername(n)) {
            toast.error(
              "That isn't a Minecraft name",
              "Names are 1 to 16 letters, numbers or underscores.",
            );
            return;
          }
          find.mutate(n);
        }}
      >
        <span className="mr-2 font-extrabold">View a player</span>
        <Input
          aria-label="Player name"
          placeholder="Player name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          className="max-w-56"
        />
        <Button type="submit" variant="secondary" disabled={find.isPending}>
          <UserRound /> {find.isPending ? "Looking…" : "Look up"}
        </Button>
      </form>
      {found && (
        <div className="grid items-center gap-4 sm:grid-cols-[10rem_1fr]">
          <div className="overflow-hidden rounded-lg bg-sunken">
            <SkinViewer
              skin={found.skin}
              variant={found.variant}
              animation="walk"
              zoom={0.7}
              className="aspect-[4/5] w-full"
              label={`${found.name}'s skin in 3D`}
            />
          </div>
          <div className="flex flex-col gap-3">
            <p>
              <span className="font-extrabold">{found.name}</span>
              <span className="text-sm text-muted-foreground">
                {" "}
                · {found.variant === "slim" ? "slim arms" : "classic arms"}
              </span>
            </p>
            <div className="flex flex-wrap gap-2">
              <Button onClick={() => save.mutate(found.name)} disabled={save.isPending}>
                <Library /> Save to my skins
              </Button>
              <Button
                variant="secondary"
                onClick={() =>
                  void navigate({ to: "/wardrobe/new", search: { player: found.name } })
                }
              >
                <Paintbrush /> Edit a copy
              </Button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}

// ---- sharing --------------------------------------------------------------------------

/**
 * Shares a skin to the community gallery: a PNG from the editor (`png`), or one picked from
 * the library. Needs a Microsoft account signed in to Swoop.
 */
export function ShareSkinDialog({
  open,
  onOpenChange,
  png,
  defaultName = "",
  defaultModel = "classic",
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  png?: string;
  defaultName?: string;
  defaultModel?: Variant;
}) {
  const qc = useQueryClient();
  const account = useQuery(skinQueries.account());
  const library = useQuery({ ...skinQueries.library(), enabled: !png });
  const acc = account.data;
  const { user } = useCloudUser(acc);
  const [picked, setPicked] = useState<string | null>(null);
  const pickedEntry = library.data?.skins.find((s) => s.id === picked) ?? null;
  const pickedImage = useQuery({ ...skinQueries.image(picked ?? ""), enabled: Boolean(picked) });
  const [name, setName] = useState(defaultName);
  const [model, setModel] = useState<SkinModel>(defaultModel);
  const [tags, setTags] = useState("");
  const image = png ?? pickedImage.data ?? null;

  useEffect(() => {
    if (pickedEntry) {
      setName((n) => n || pickedEntry.name);
      setModel(pickedEntry.variant);
    }
  }, [pickedEntry]);

  const signIn = useMutation({
    mutationFn: () => {
      if (!acc) throw new Error("No account");
      return cloud.signIn(acc.uuid);
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["cloud", "sessions"] }),
    onError: (e) => toast.error("Couldn't sign in to Swoop", message(e)),
  });
  const upload = useMutation({
    mutationFn: () => {
      if (!user || !image) throw new Error("Pick a skin first");
      const tagList = tags
        .split(/[\s,]+/)
        .map((t) => t.replace(/^#/, "").toLowerCase())
        .filter(Boolean)
        .slice(0, 5);
      return cloud.upload(user.uuid, {
        name: name.trim() || "Skin",
        model,
        tags: tagList,
        png: base64Of(image),
      });
    },
    onSuccess: (s) => {
      void qc.invalidateQueries({ queryKey: ["cloud", "skins"] });
      toast.success("Shared with the community", s.name);
      onOpenChange(false);
    },
    onError: (e) =>
      toast.error(
        isCloudError(e) && e.code === "duplicate"
          ? "That skin is already shared"
          : "Couldn't share the skin",
        message(e),
      ),
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Share a skin</DialogTitle>
          <DialogDescription>
            Other Swoop players can find it, like it and remix it.
          </DialogDescription>
        </DialogHeader>
        {acc?.kind !== "msa" ? (
          <p className="rounded-md bg-sunken p-4 text-sm">
            Sign in with Microsoft to share skins. You can do that in Settings.
          </p>
        ) : !user ? (
          <div className="flex flex-col gap-3 rounded-md bg-sunken p-4 text-sm">
            <p>
              Sign in to Swoop as {acc.name}. Swoop checks it's you through Mojang and never sees
              your password.
            </p>
            <Button
              className="self-start"
              onClick={() => signIn.mutate()}
              disabled={signIn.isPending}
            >
              {signIn.isPending ? "Signing in…" : "Sign in to Swoop"}
            </Button>
          </div>
        ) : (
          <div className="flex flex-col gap-4">
            {!png && (
              <div className="grid max-h-48 grid-cols-5 gap-2 overflow-y-auto">
                {(library.data?.skins ?? []).map((s) => (
                  <LibraryChoice
                    key={s.id}
                    id={s.id}
                    name={s.name}
                    variant={s.variant}
                    on={picked === s.id}
                    onPick={() => setPicked(s.id)}
                  />
                ))}
              </div>
            )}
            {png && (
              <div className="grid h-28 place-items-center rounded-md bg-sunken">
                <SkinThumb src={png} variant={model} />
              </div>
            )}
            <Input
              aria-label="Name"
              placeholder="Name"
              maxLength={40}
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
            <Input
              aria-label="Tags"
              placeholder="Tags, like pvp, nature"
              value={tags}
              onChange={(e) => setTags(e.target.value)}
            />
            <Segmented<SkinModel>
              label="Arms"
              value={model}
              onChange={setModel}
              options={[
                { value: "classic", label: "Classic" },
                { value: "slim", label: "Slim" },
              ]}
            />
          </div>
        )}
        <DialogFooter>
          <Button variant="secondary" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button onClick={() => upload.mutate()} disabled={!user || !image || upload.isPending}>
            <Share2 /> {upload.isPending ? "Sharing…" : "Share"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function LibraryChoice({
  id,
  name,
  variant,
  on,
  onPick,
}: {
  id: string;
  name: string;
  variant: Variant;
  on: boolean;
  onPick: () => void;
}) {
  const img = useQuery(skinQueries.image(id));
  return (
    <button
      type="button"
      title={name}
      aria-label={name}
      aria-pressed={on}
      onClick={onPick}
      className={cn(
        "grid aspect-[3/4] place-items-center rounded-md bg-sunken p-1.5 outline-none focus-visible:ring-3 focus-visible:ring-ring/45",
        on && "ring-2 ring-primary",
      )}
    >
      <SkinThumb src={img.data} variant={variant} />
    </button>
  );
}
