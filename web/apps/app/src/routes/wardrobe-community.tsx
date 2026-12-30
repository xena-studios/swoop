// The Wardrobe's Community tab: skins other Swoop players shared (Swoop's API), tried on
// your player before you add them, and sharing your own. Browsing works for everyone; liking, reporting and
// sharing need a Microsoft account signed in to Swoop.
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { Flag, Heart, Paintbrush, Plus, Search, Share2 } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { Segmented } from "@/components/segmented";
import { SkinThumb } from "@/components/skin-thumb";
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
  Empty,
  PickCard,
  PickGrid,
  PickSkeletons,
  SkinPicture,
  TryBar,
  type TryOn,
} from "@/components/wardrobe/parts";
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
  signInToSwoop,
} from "@/lib/cloud";
import { cn } from "@/lib/cn";
import { useEntrance } from "@/lib/motion";
import { formatCount } from "@/lib/skin-editor/format";
import { type AccountSkin, skinCall, skinQueries, type Variant } from "@/lib/skins";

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

export function CommunityTab({
  account,
  trying,
  onTry,
}: {
  account: AccountSkin | undefined;
  trying: TryOn | null;
  onTry: (skin: TryOn | null) => void;
}) {
  const [sort, setSort] = useState<SkinSort>("trending");
  const [tag, setTag] = useState<string | null>(null);
  const [typed, setTyped] = useState("");
  const [q, setQ] = useState("");
  const [sharing, setSharing] = useState(false);
  const entering = useEntrance();
  const { user } = useCloudUser(account);
  const picked = trying?.from === "gallery" ? trying.skin : null;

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
    <>
      <section
        aria-label="Community skins"
        className="flex min-h-0 flex-1 flex-col gap-4 px-6 pt-1 pb-8 split:overflow-y-auto"
      >
        <div className="flex flex-wrap items-center gap-3">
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
        <div className="flex flex-wrap items-center justify-between gap-x-5 gap-y-3">
          <Segmented<SkinSort>
            label="Sort"
            size="xs"
            value={sort}
            onChange={setSort}
            options={[
              { value: "trending", label: "Trending" },
              { value: "popular", label: "Popular" },
              { value: "newest", label: "Newest" },
            ]}
          />
          <fieldset className="flex flex-wrap gap-1.5">
            <legend className="sr-only">Tags</legend>
            {TAGS.map((t) => (
              <button
                key={t}
                type="button"
                aria-pressed={tag === t}
                onClick={() => setTag(tag === t ? null : t)}
                className={cn(
                  "rounded-md px-2.5 py-1.5 text-xs font-bold outline-none transition-[background-color,translate] duration-100 focus-visible:ring-3 focus-visible:ring-ring/45 active:translate-y-px",
                  tag === t
                    ? "bg-primary text-primary-foreground"
                    : "bg-raised text-muted-foreground hover:text-foreground",
                )}
              >
                #{t}
              </button>
            ))}
          </fieldset>
        </div>

        {list.isError ? (
          <Empty title="Couldn't load community skins">{message(list.error)}</Empty>
        ) : list.isPending ? (
          <PickGrid>
            <PickSkeletons count={8} />
          </PickGrid>
        ) : skins.length === 0 ? (
          <Empty title="No skins here yet">
            {q || tag
              ? "Nothing matches. Try another search or tag."
              : "Be the first to share one."}
          </Empty>
        ) : (
          <PickGrid enter={entering}>
            {skins.map((s, i) => (
              <PickCard
                key={s.id}
                index={i % PAGE}
                art={<SkinPicture src={s.texture} variant={s.model} />}
                name={s.name}
                picked={picked?.id === s.id}
                onClick={() => onTry(picked?.id === s.id ? null : { from: "gallery", skin: s })}
                note={
                  <>
                    <span className="truncate">{s.owner?.name}</span>
                    <span className="flex shrink-0 items-center gap-1">
                      <Heart className={cn("size-3", s.liked && "fill-primary text-primary")} />
                      {formatCount(s.likes)}
                      <span className="sr-only">likes</span>
                    </span>
                  </>
                }
              />
            ))}
            {list.isFetchingNextPage && <PickSkeletons count={4} />}
          </PickGrid>
        )}
        <div ref={sentinel} className="h-px shrink-0" />
      </section>
      {picked && (
        <GalleryBar
          key={picked.id}
          skin={picked}
          user={user}
          account={account}
          onClose={() => onTry(null)}
        />
      )}
      {sharing && <ShareSkinDialog open onOpenChange={setSharing} />}
    </>
  );
}

/** What you can do with the community skin you're trying on. */
function GalleryBar({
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
    <TryBar
      label="The skin you picked"
      onClose={onClose}
      title={
        <div className="min-w-0">
          <p className="truncate font-extrabold">{skin.name}</p>
          <p className="truncate text-xs text-muted-foreground">
            {skin.owner && `By ${skin.owner.name} · `}
            {skin.model === "slim" ? "Slim arms" : "Classic arms"} · {formatCount(skin.downloads)}{" "}
            downloads
          </p>
        </div>
      }
      actions={
        <>
          <Button onClick={() => save.mutate()} disabled={save.isPending}>
            <Plus /> {save.isPending ? "Adding…" : "Add to my skins"}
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
            aria-label={skin.liked ? "Liked" : "Like"}
            onClick={() => like.mutate()}
            disabled={!user}
          >
            <Heart className={cn(skin.liked && "fill-current")} /> {formatCount(skin.likes)}
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className="ml-auto"
            aria-label="Report"
            onClick={() => setReporting(true)}
            disabled={!user}
          >
            <Flag />
          </Button>
        </>
      }
    >
      {!user && <SignInPrompt account={account} />}
      {reporting && user && (
        <ReportDialog user={user} skin={skin} onClose={() => setReporting(false)} />
      )}
    </TryBar>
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
      return signInToSwoop(qc, account.uuid);
    },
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
      return signInToSwoop(qc, acc.uuid);
    },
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
