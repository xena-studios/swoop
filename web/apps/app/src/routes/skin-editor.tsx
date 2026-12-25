// The skin editor: paint a 64×64 skin on the 3D model or on the flat layout, with pencil,
// eraser, fill, colour picker and line tools, mirrored limbs, both layers, undo and drafts
// that survive closing the window. Loaded on its own (three.js), from /wardrobe/new and
// /wardrobe/edit/$id.
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import {
  ArrowLeft,
  Brush,
  Download,
  Eraser,
  Eye,
  EyeOff,
  FlipHorizontal2,
  Hand,
  Keyboard,
  Minus,
  PaintBucket,
  Pipette,
  Plus,
  Redo2,
  Save,
  Shirt,
  Slash,
  Undo2,
  Upload,
  UserRound,
} from "lucide-react";
import {
  type ReactNode,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { Segmented } from "@/components/segmented";
import { PaintView } from "@/components/skin-editor/paint-view";
import { UvCanvas } from "@/components/skin-editor/uv-canvas";
import { SkinThumb } from "@/components/skin-thumb";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { toast } from "@/components/ui/toast";
import { cloud } from "@/lib/cloud";
import { cn } from "@/lib/cn";
import { blankSkin, hexToRgba, type Rgba, rgbaToHex } from "@/lib/skin-editor/pixels";
import { EditorSession, type StrokeOptions, type Tool } from "@/lib/skin-editor/session";
import {
  clearDraft,
  type Draft,
  loadDraft,
  loadRecent,
  PALETTE,
  pushRecent,
  saveDraft,
} from "@/lib/skin-editor/store";
import type { Layer } from "@/lib/skin-editor/uv";
import { isValidUsername, skinCall, skinQueries, type Variant } from "@/lib/skins";
import { inDesktop } from "@/lib/swoop";
import { ShareSkinDialog } from "@/routes/wardrobe-community";

export interface SkinEditorSearch {
  /** Start from a community skin (its gallery id). */
  remix?: string;
  /** Start from a player's skin. */
  player?: string;
}

const TOOLS: { id: Tool; label: string; key: string; icon: ReactNode }[] = [
  { id: "pencil", label: "Pencil", key: "B", icon: <Brush /> },
  { id: "eraser", label: "Eraser", key: "E", icon: <Eraser /> },
  { id: "fill", label: "Fill", key: "G", icon: <PaintBucket /> },
  { id: "picker", label: "Pick colour", key: "I", icon: <Pipette /> },
  { id: "line", label: "Line", key: "L", icon: <Slash /> },
];

const SHORTCUTS: [string, string][] = [
  ["B / E / G / I / L", "Pencil, eraser, fill, pick colour, line"],
  ["M", "Mirror arms and legs"],
  ["O", "Paint the outer layer on the 3D model"],
  ["R", "Switch the 3D view between Paint and Rotate"],
  ["Hold Space", "Rotate the model while painting"],
  ["⌘Z / ⇧⌘Z", "Undo / redo"],
  ["⌘S", "Save to your skins"],
  ["+ / −", "Zoom the flat layout"],
  ["?", "Show these shortcuts"],
];

const mod = (e: KeyboardEvent) => e.metaKey || e.ctrlKey;

/** Text being typed somewhere: shortcuts stay out of the way. Sliders, colour wells and
 *  buttons don't count. */
function isTyping(target: EventTarget | null): boolean {
  const t = target as HTMLElement | null;
  if (!t) return false;
  if (t.isContentEditable || t.tagName === "TEXTAREA") return true;
  if (t.tagName !== "INPUT") return false;
  const type = (t as HTMLInputElement).type;
  return !["range", "color", "checkbox", "radio", "button", "submit"].includes(type);
}

export function SkinEditorScreen({
  id,
  search = {},
  onCreated,
}: {
  id?: string;
  search?: SkinEditorSearch;
  /** A new skin was saved for the first time; called before moving to its edit page so the
   *  editor can stay mounted. */
  onCreated?: (id: string) => void;
}) {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const session = useMemo(() => new EditorSession(), []);
  useEffect(() => () => session.dispose(), [session]);
  const version = useSyncExternalStore(session.subscribe, session.getVersion);

  const library = useQuery(skinQueries.library());
  const entry = id ? (library.data?.skins.find((s) => s.id === id) ?? null) : null;
  const draftKey = id ?? "new";

  const [started, setStarted] = useState(false);
  const [name, setName] = useState("My skin");
  const [variant, setVariantState] = useState<Variant>("classic");
  const [tool, setTool] = useState<Tool>("pencil");
  const [color, setColor] = useState("#f5a524");
  const [opacity, setOpacity] = useState(100);
  const [mirror, setMirror] = useState(false);
  const [paintLayer, setPaintLayer] = useState<Layer>("base");
  const [hidden, setHidden] = useState<Record<Layer, boolean>>({ base: false, outer: false });
  const [painting3d, setPainting3d] = useState(true);
  const [spaceHeld, setSpaceHeld] = useState(false);
  const [zoom, setZoom] = useState(6);
  const [help, setHelp] = useState(false);
  const [recent, setRecent] = useState<string[]>(() => loadRecent());
  const [draftOffer, setDraftOffer] = useState<Draft | null>(null);
  const [share, setShare] = useState<string | null>(null);
  const previousTool = useRef<Tool>("pencil");

  const setVariant = (v: Variant) => {
    setVariantState(v);
    session.setVariant(v);
  };

  // ---- where the skin comes from --------------------------------------------------------
  const startWith = useCallback(
    async (load: () => Promise<{ png: string | null; variant: Variant; name: string }>) => {
      try {
        const { png, variant: v, name: n } = await load();
        if (png) await session.load(png, v);
        else session.setPixels(blankSkin(v), v);
        setVariantState(v);
        setName(n);
        setStarted(true);
      } catch (e) {
        toast.error("Couldn't open that skin", e instanceof Error ? e.message : String(e));
      }
    },
    [session],
  );

  // Editing a library skin, or a remix / player copy from the link.
  const opened = useRef(false);
  useEffect(() => {
    if (opened.current) return;
    if (id) {
      if (!entry) return;
      opened.current = true;
      void startWith(async () => ({
        png: await skinCall("skins_image", { id }),
        variant: entry.variant,
        name: entry.name,
      }));
      const d = loadDraft(id);
      if (d && d.saved > entry.updated * 1000) setDraftOffer(d);
      return;
    }
    opened.current = true;
    if (search.remix) {
      const gid = search.remix;
      void startWith(async () => {
        const skin = await cloud.skin(gid).catch(() => null);
        const b64 = await cloud.download(gid);
        return {
          png: `data:image/png;base64,${b64}`,
          variant: skin?.model ?? "classic",
          name: skin ? `${skin.name} remix` : "Remix",
        };
      });
    } else if (search.player) {
      const player = search.player;
      void startWith(async () => {
        const p = await skinCall("skins_lookup", { username: player });
        return { png: p.skin, variant: p.variant, name: `${p.name} copy` };
      });
    } else {
      const d = loadDraft("new");
      if (d) setDraftOffer(d);
    }
  }, [id, entry, search.remix, search.player, startWith]);

  // ---- drafts ---------------------------------------------------------------------------
  // biome-ignore lint/correctness/useExhaustiveDependencies: `version` is the trigger
  useEffect(() => {
    if (!started || !session.dirty) return;
    const t = setTimeout(
      () =>
        saveDraft(draftKey, {
          png: session.dataUrl(),
          variant: session.variant,
          name,
          saved: Date.now(),
        }),
      800,
    );
    return () => clearTimeout(t);
  }, [version, started, name, draftKey, session]);

  // ---- tools ----------------------------------------------------------------------------
  const rgba: Rgba = hexToRgba(color, Math.round((opacity / 100) * 255));
  const state = useRef({ tool, rgba, mirror, paintLayer });
  state.current = { tool, rgba, mirror, paintLayer };
  const stroke2d = useCallback(
    (): StrokeOptions => ({ ...state.current, color: state.current.rgba, layer: null }),
    [],
  );
  const stroke3d = useCallback(
    (): StrokeOptions => ({
      ...state.current,
      color: state.current.rgba,
      layer: state.current.paintLayer,
    }),
    [],
  );
  const chooseTool = (t: Tool) => {
    if (t === "picker" && tool !== "picker") previousTool.current = tool;
    setTool(t);
  };
  const onPick = (c: Rgba) => {
    if (c[3] === 0) {
      toast.success("That pixel is empty");
    } else {
      const hex = rgbaToHex(c);
      setColor(hex);
      if (c[3] < 255) setOpacity(Math.round((c[3] / 255) * 100));
      setRecent(pushRecent(hex));
    }
    setTool(previousTool.current);
  };
  const onStrokeEnd = () => {
    if (tool !== "eraser" && tool !== "picker") setRecent(pushRecent(color));
  };

  // ---- save, export, apply --------------------------------------------------------------
  const savedAt = useRef(0);
  const saving = useRef(false);
  // A new skin's id from its first save, until the edit page's id arrives: a save in between
  // updates it rather than adding it again.
  const created = useRef<string | null>(null);
  const save = useMutation({
    mutationFn: async () => {
      savedAt.current = session.getVersion();
      const bytes = await session.png();
      const clean = name.trim() || "My skin";
      const target = id ?? created.current;
      if (target)
        return skinCall("skins_update", {
          id: target,
          bytes,
          variant: session.variant,
          name: clean,
        });
      return skinCall("skins_add_bytes", {
        bytes,
        name: clean,
        variant: session.variant,
        source: "editor",
      });
    },
    onSuccess: (saved) => {
      // Strokes made while the save was running are still unsaved.
      if (session.getVersion() === savedAt.current) {
        session.dirty = false;
        clearDraft(draftKey);
      } else if (!id) {
        clearDraft(draftKey);
      }
      void qc.invalidateQueries({ queryKey: ["skins"] });
      toast.success("Saved to your skins", saved.name);
      if (!id && !created.current) {
        created.current = saved.id;
        onCreated?.(saved.id);
        void navigate({ to: "/wardrobe/edit/$id", params: { id: saved.id }, replace: true });
      }
    },
    onError: (e) => toast.error("Couldn't save the skin", e.message),
  });

  const apply = useMutation({
    mutationFn: async () => {
      const saved = save.isPending ? null : await save.mutateAsync();
      const target = saved?.id ?? id;
      if (!target) throw new Error("Save the skin first");
      return skinCall("skins_apply", { id: target });
    },
    onSuccess: (where) =>
      toast.success(
        where === "account" ? "You're wearing it now" : "Picked for offline play",
        where === "account" ? undefined : "Offline skins are only visible to you.",
      ),
    onError: (e) => toast.error("Couldn't wear the skin", e.message),
  });

  async function exportPng() {
    const bytes = await session.png();
    if (inDesktop) {
      const path = await skinCall("skins_save_picture", { bytes, name }).catch((e: Error) => {
        toast.error("Couldn't export the skin", e.message);
        return null;
      });
      if (path) toast.success("Skin exported", path);
      return;
    }
    const a = document.createElement("a");
    a.href = session.dataUrl();
    a.download = `${(name.trim() || "skin").replace(/[^\w-]+/g, "-")}.png`;
    a.click();
  }

  // ---- keyboard -------------------------------------------------------------------------
  const keys = useRef<(e: KeyboardEvent, down: boolean) => void>(() => {});
  keys.current = (e, down) => {
    const typing = isTyping(e.target);
    if (e.code === "Space" && !typing) {
      setSpaceHeld(down);
      if (down) e.preventDefault();
      return;
    }
    if (!down || typing || !started) return;
    if (mod(e) && e.key.toLowerCase() === "z") {
      e.preventDefault();
      if (e.shiftKey) session.redo();
      else session.undo();
      return;
    }
    if (mod(e) && e.key.toLowerCase() === "y") {
      e.preventDefault();
      session.redo();
      return;
    }
    if (mod(e) && e.key.toLowerCase() === "s") {
      e.preventDefault();
      // Holding ⌘S repeats the key; one save at a time (a new skin would be added twice).
      // A ref, not isPending: key events can come faster than the editor re-renders.
      if (e.repeat || saving.current || save.isPending || apply.isPending) return;
      saving.current = true;
      save.mutate(undefined, {
        onSettled: () => {
          saving.current = false;
        },
      });
      return;
    }
    if (mod(e) || e.altKey) return;
    const k = e.key.toLowerCase();
    const found = TOOLS.find((x) => x.key.toLowerCase() === k);
    if (found) chooseTool(found.id);
    else if (k === "m") setMirror((m) => !m);
    else if (k === "o") setPaintLayer((l) => (l === "base" ? "outer" : "base"));
    else if (k === "r") setPainting3d((p) => !p);
    else if (k === "+" || k === "=") setZoom((z) => Math.min(12, z + 1));
    else if (k === "-") setZoom((z) => Math.max(3, z - 1));
    else if (k === "?" || (k === "/" && e.shiftKey)) setHelp(true);
    else return;
    e.preventDefault();
  };
  useEffect(() => {
    const down = (e: KeyboardEvent) => keys.current(e, true);
    const up = (e: KeyboardEvent) => keys.current(e, false);
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
    };
  }, []);

  const canUndo = session.history.canUndo;
  const canRedo = session.history.canRedo;
  void version; // re-render on edits so undo/redo states stay current

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <header className="flex flex-wrap items-center gap-3 border-b border-rule px-6 py-4">
        <Link
          to="/wardrobe"
          aria-label="Back to the Wardrobe"
          className={buttonVariants({ variant: "secondary", size: "icon" })}
        >
          <ArrowLeft />
        </Link>
        <div className="min-w-0 flex-1">
          <h1 className="pixel-label text-[0.6875rem]">{id ? "Edit skin" : "Create skin"}</h1>
          <input
            aria-label="Skin name"
            value={name}
            maxLength={48}
            onChange={(e) => setName(e.target.value)}
            className="w-full max-w-sm truncate bg-transparent display text-2xl leading-tight outline-none focus-visible:underline"
          />
        </div>
        {started && (
          <>
            <div className="flex gap-1.5">
              <Button
                variant="secondary"
                size="icon"
                aria-label="Undo"
                disabled={!canUndo}
                onClick={() => session.undo()}
              >
                <Undo2 />
              </Button>
              <Button
                variant="secondary"
                size="icon"
                aria-label="Redo"
                disabled={!canRedo}
                onClick={() => session.redo()}
              >
                <Redo2 />
              </Button>
              <Button
                variant="secondary"
                size="icon"
                aria-label="Keyboard shortcuts"
                onClick={() => setHelp(true)}
              >
                <Keyboard />
              </Button>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button variant="secondary" onClick={() => void exportPng()}>
                <Download /> Export
              </Button>
              <Button variant="secondary" onClick={() => setShare(session.dataUrl())}>
                <Upload /> Share
              </Button>
              <Button variant="secondary" onClick={() => apply.mutate()} disabled={apply.isPending}>
                <Shirt /> Wear
              </Button>
              <Button onClick={() => save.mutate()} disabled={save.isPending}>
                <Save /> {save.isPending ? "Saving…" : "Save"}
              </Button>
            </div>
          </>
        )}
      </header>

      {draftOffer && (
        <div className="mx-6 mt-4 flex flex-wrap items-center gap-3 rounded-lg bg-raised px-4 py-3 text-sm shadow-[0_4px_0_var(--color-edge)]">
          <span className="flex-1">You have unsaved changes to this skin from earlier.</span>
          <Button
            size="sm"
            onClick={() => {
              const d = draftOffer;
              setDraftOffer(null);
              void startWith(async () => ({ png: d.png, variant: d.variant, name: d.name })).then(
                () => {
                  session.dirty = true;
                },
              );
            }}
          >
            Bring them back
          </Button>
          <Button
            size="sm"
            variant="secondary"
            onClick={() => {
              clearDraft(draftKey);
              setDraftOffer(null);
            }}
          >
            Discard
          </Button>
        </div>
      )}

      {!started ? (
        id || search.remix || search.player ? (
          <div className="grid flex-1 place-items-center text-sm text-muted-foreground">
            Opening the skin…
          </div>
        ) : (
          <StartFrom onStart={startWith} library={library.data?.skins ?? []} />
        )
      ) : (
        <div className="grid min-h-0 flex-1 gap-5 overflow-auto p-6 lg:grid-cols-[auto_minmax(260px,1fr)_auto_17rem]">
          {/* tools */}
          <div
            role="toolbar"
            aria-label="Tools"
            aria-orientation="vertical"
            className="flex gap-2 lg:flex-col"
          >
            {TOOLS.map((t) => (
              <ToolButton
                key={t.id}
                on={tool === t.id}
                label={`${t.label} (${t.key})`}
                onClick={() => chooseTool(t.id)}
              >
                {t.icon}
              </ToolButton>
            ))}
            <div className="mx-1 my-1 h-px w-auto bg-rule lg:mx-0 lg:h-px" />
            <ToolButton
              on={mirror}
              label="Mirror arms and legs (M)"
              onClick={() => setMirror((m) => !m)}
            >
              <FlipHorizontal2 />
            </ToolButton>
          </div>

          {/* 3D */}
          <section
            aria-label="3D model"
            className="chunky relative flex min-h-[420px] flex-col overflow-hidden"
          >
            <div className="flex items-center justify-between gap-2 px-4 pt-3">
              <Segmented<"paint" | "rotate">
                label="3D view"
                value={painting3d ? "paint" : "rotate"}
                onChange={(v) => setPainting3d(v === "paint")}
                options={[
                  { value: "paint", label: "Paint", icon: <Brush className="size-4" /> },
                  { value: "rotate", label: "Rotate", icon: <Hand className="size-4" /> },
                ]}
              />
              <span className="pixel-label hidden text-[0.6875rem] xl:inline">
                {painting3d ? "Hold Space to turn" : "Drag to turn"}
              </span>
            </div>
            <PaintView
              session={session}
              variant={variant}
              painting={painting3d}
              rotateHeld={spaceHeld}
              paintLayer={paintLayer}
              hidden={hidden}
              stroke={stroke3d}
              onPick={onPick}
              onStrokeEnd={onStrokeEnd}
              className="min-h-0 flex-1"
            />
          </section>

          {/* 2D */}
          <section aria-label="Flat layout" className="flex flex-col gap-2">
            <div className="flex items-center gap-2">
              <span className="pixel-label flex-1 text-[0.6875rem]">Layout</span>
              <Button
                variant="secondary"
                size="icon"
                aria-label="Zoom out"
                onClick={() => setZoom((z) => Math.max(3, z - 1))}
              >
                <Minus />
              </Button>
              <Button
                variant="secondary"
                size="icon"
                aria-label="Zoom in"
                onClick={() => setZoom((z) => Math.min(12, z + 1))}
              >
                <Plus />
              </Button>
            </div>
            <div className="max-w-[calc(100vw-8rem)] overflow-auto rounded-md">
              <UvCanvas
                session={session}
                zoom={zoom}
                stroke={stroke2d}
                hidden={hidden}
                onPick={onPick}
                onStrokeEnd={onStrokeEnd}
              />
            </div>
          </section>

          {/* colour and layers */}
          <aside className="flex flex-col gap-5">
            <Panel title="Colour">
              <div className="flex items-center gap-3">
                <input
                  type="color"
                  aria-label="Colour"
                  value={color}
                  onChange={(e) => setColor(e.target.value)}
                  className="size-11 cursor-pointer rounded-md border-0 bg-transparent p-0"
                />
                <Input
                  aria-label="Colour as hex"
                  value={color}
                  onChange={(e) => {
                    const v = e.target.value.trim();
                    if (/^#?[0-9a-f]{6}$/i.test(v)) setColor(v.startsWith("#") ? v : `#${v}`);
                  }}
                  className="font-mono"
                />
              </div>
              <Swatches
                label="Palette"
                colors={PALETTE.map((p) => p.hex)}
                names={PALETTE.map((p) => p.name)}
                current={color}
                onPick={setColor}
              />
              {recent.length > 0 && (
                <Swatches label="Recent" colors={recent} current={color} onPick={setColor} />
              )}
              <label className="flex flex-col gap-1.5 text-sm">
                <span className="flex justify-between">
                  <span>Opacity</span>
                  <span className="text-muted-foreground">{opacity}% · outer layer only</span>
                </span>
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={5}
                  value={opacity}
                  onChange={(e) => setOpacity(Number(e.target.value))}
                  className="accent-[var(--color-primary)]"
                />
              </label>
            </Panel>
            <Panel title="Layers">
              <LayerRow
                label="Base"
                hint="The skin itself. Always solid."
                shown={!hidden.base}
                target={paintLayer === "base"}
                onToggle={() => setHidden((h) => ({ ...h, base: !h.base }))}
                onTarget={() => setPaintLayer("base")}
              />
              <LayerRow
                label="Outer"
                hint="Hat, jacket, sleeves and trousers."
                shown={!hidden.outer}
                target={paintLayer === "outer"}
                onToggle={() => setHidden((h) => ({ ...h, outer: !h.outer }))}
                onTarget={() => setPaintLayer("outer")}
              />
              <p className="text-xs text-muted-foreground">
                The highlighted layer is what you paint on the 3D model (O switches). On the layout
                you paint whichever layer you click.
              </p>
            </Panel>
            <Panel title="Model">
              <Segmented<Variant>
                label="Arm width"
                value={variant}
                onChange={setVariant}
                options={[
                  { value: "classic", label: "Classic" },
                  { value: "slim", label: "Slim" },
                ]}
              />
            </Panel>
          </aside>
        </div>
      )}

      <Dialog open={help} onOpenChange={setHelp}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Shortcuts</DialogTitle>
            <DialogDescription>
              Keys work anywhere in the editor except while typing.
            </DialogDescription>
          </DialogHeader>
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
            {SHORTCUTS.map(([k, v]) => (
              <div key={k} className="contents">
                <dt className="font-mono text-primary">{k}</dt>
                <dd>{v}</dd>
              </div>
            ))}
          </dl>
        </DialogContent>
      </Dialog>

      {share && (
        <ShareSkinDialog
          open
          onOpenChange={(o) => !o && setShare(null)}
          png={share}
          defaultName={name}
          defaultModel={variant}
        />
      )}
    </div>
  );
}

function ToolButton({
  on,
  label,
  onClick,
  children,
}: {
  on: boolean;
  label: string;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      aria-pressed={on}
      onClick={onClick}
      className={cn(
        "press grid size-11 place-items-center rounded-md outline-none transition-[background-color,translate,box-shadow] duration-100 focus-visible:ring-3 focus-visible:ring-ring/45 active:translate-y-[3px] active:shadow-none [&_svg]:size-5",
        on
          ? "bg-primary text-primary-foreground shadow-[0_3px_0_var(--color-brand-edge)]"
          : "bg-raised text-muted-foreground shadow-[0_3px_0_var(--color-edge)] hover:text-foreground",
      )}
    >
      {children}
    </button>
  );
}

function Panel({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="chunky flex flex-col gap-3 p-4">
      <h2 className="pixel-label text-xs">{title}</h2>
      {children}
    </section>
  );
}

function Swatches({
  label,
  colors,
  names,
  current,
  onPick,
}: {
  label: string;
  colors: string[];
  names?: string[];
  current: string;
  onPick: (hex: string) => void;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-xs text-muted-foreground">{label}</span>
      <div className="grid grid-cols-8 gap-1.5">
        {colors.map((c, i) => (
          <button
            key={c}
            type="button"
            title={names?.[i] ?? c}
            aria-label={names?.[i] ?? c}
            aria-pressed={c.toLowerCase() === current.toLowerCase()}
            onClick={() => onPick(c)}
            className={cn(
              "aspect-square rounded-[3px] border border-white/10 outline-none ring-offset-1 ring-offset-raised transition-transform duration-100 hover:scale-110 focus-visible:ring-2 focus-visible:ring-ring active:scale-95",
              c.toLowerCase() === current.toLowerCase() && "ring-2 ring-primary",
            )}
            style={{ backgroundColor: c }}
          />
        ))}
      </div>
    </div>
  );
}

function LayerRow({
  label,
  hint,
  shown,
  target,
  onToggle,
  onTarget,
}: {
  label: string;
  hint: string;
  shown: boolean;
  target: boolean;
  onToggle: () => void;
  onTarget: () => void;
}) {
  return (
    <div
      className={cn(
        "flex items-center gap-2 rounded-md px-2 py-2 transition-colors",
        target ? "bg-brand-wash ring-1 ring-brand" : "bg-sunken",
      )}
    >
      <button
        type="button"
        onClick={onTarget}
        aria-pressed={target}
        aria-label={`Paint the ${label.toLowerCase()} layer on the 3D model`}
        className="min-w-0 flex-1 text-left outline-none focus-visible:underline"
      >
        <span className="block text-sm font-extrabold">{label}</span>
        <span className="block truncate text-xs text-muted-foreground">{hint}</span>
      </button>
      <Button
        variant="ghost"
        size="icon"
        aria-label={
          shown ? `Hide the ${label.toLowerCase()} layer` : `Show the ${label.toLowerCase()} layer`
        }
        onClick={onToggle}
      >
        {shown ? <Eye /> : <EyeOff />}
      </Button>
    </div>
  );
}

// ---- starting points ------------------------------------------------------------------

type Loader = () => Promise<{ png: string | null; variant: Variant; name: string }>;

function StartFrom({
  onStart,
  library,
}: {
  onStart: (load: Loader) => Promise<void>;
  library: { id: string; name: string; variant: Variant }[];
}) {
  const [player, setPlayer] = useState("");
  const [busy, setBusy] = useState(false);
  const go = async (load: Loader) => {
    setBusy(true);
    await onStart(load);
    setBusy(false);
  };
  const template = (v: Variant, n: string) => () =>
    go(async () => ({
      png: await skinCall("skins_template", { variant: v }),
      variant: v,
      name: n,
    }));

  return (
    <div className="flex-1 overflow-y-auto px-6 py-8">
      <h1 className="display mb-1 text-3xl">Start from</h1>
      <p className="mb-6 text-sm text-muted-foreground">
        Pick a starting point. You can change everything after.
      </p>
      <div className="grid gap-4 sm:grid-cols-3">
        <StartCard
          title="Blank"
          body="A plain skin with an empty outer layer."
          onClick={() => go(async () => ({ png: null, variant: "classic", name: "My skin" }))}
          disabled={busy}
        />
        <StartCard
          title="Steve"
          body="Minecraft's classic default, fetched from Mojang."
          onClick={template("classic", "My Steve")}
          disabled={busy}
        />
        <StartCard
          title="Alex"
          body="The slim-armed default, fetched from Mojang."
          onClick={template("slim", "My Alex")}
          disabled={busy}
        />
      </div>

      <div className="mt-8 grid gap-6 lg:grid-cols-2">
        <section className="chunky p-5">
          <h2 className="mb-3 font-extrabold">A player's skin</h2>
          <form
            className="flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              const n = player.trim();
              if (!isValidUsername(n)) {
                toast.error(
                  "That isn't a Minecraft name",
                  "Names are 1 to 16 letters, numbers or underscores.",
                );
                return;
              }
              void go(async () => {
                const p = await skinCall("skins_lookup", { username: n });
                return { png: p.skin, variant: p.variant, name: `${p.name} copy` };
              });
            }}
          >
            <Input
              aria-label="Player name"
              placeholder="Player name"
              value={player}
              onChange={(e) => setPlayer(e.target.value)}
            />
            <Button type="submit" disabled={busy}>
              <UserRound /> Use
            </Button>
          </form>
        </section>
        <section className="chunky p-5">
          <h2 className="mb-3 font-extrabold">One of your skins</h2>
          {library.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              Skins you add to the Wardrobe show up here.
            </p>
          ) : (
            <div className="grid grid-cols-4 gap-2 sm:grid-cols-6">
              {library.slice(0, 18).map((s) => (
                <LibraryPick
                  key={s.id}
                  id={s.id}
                  name={s.name}
                  variant={s.variant}
                  disabled={busy}
                  onPick={() =>
                    go(async () => ({
                      png: await skinCall("skins_image", { id: s.id }),
                      variant: s.variant,
                      name: `${s.name} copy`,
                    }))
                  }
                />
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

function LibraryPick({
  id,
  name,
  variant,
  disabled,
  onPick,
}: {
  id: string;
  name: string;
  variant: Variant;
  disabled: boolean;
  onPick: () => void;
}) {
  const img = useQuery(skinQueries.image(id));
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onPick}
      title={name}
      aria-label={`Start from ${name}`}
      className="press grid aspect-[3/4] place-items-center rounded-md bg-sunken p-2 outline-none transition-[translate,box-shadow] duration-100 hover:-translate-y-0.5 focus-visible:ring-3 focus-visible:ring-ring/45 active:translate-y-0"
    >
      <SkinThumb src={img.data} variant={variant} />
    </button>
  );
}

function StartCard({
  title,
  body,
  onClick,
  disabled,
}: {
  title: string;
  body: string;
  onClick: () => void;
  disabled: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="chunky press flex flex-col items-start gap-2 p-5 text-left outline-none transition-[translate,box-shadow] duration-150 hover:-translate-y-0.5 hover:shadow-[0_8px_0_var(--color-edge)] focus-visible:ring-3 focus-visible:ring-ring/45 active:translate-y-[6px] active:shadow-none active:duration-75 disabled:opacity-60"
    >
      <span className="display text-2xl">{title}</span>
      <span className="text-sm text-muted-foreground">{body}</span>
    </button>
  );
}
