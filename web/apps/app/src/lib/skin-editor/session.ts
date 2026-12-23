// The skin being edited: its pixels, undo history, and a 64×64 canvas that both views draw
// from (the 2D layout and the 3D model's texture). Edits mark it changed; the canvas and
// every listener update once per animation frame however many pixels a stroke touched.
import { History } from "./history";
import {
  blankSkin,
  type Change,
  fillPoints,
  fromLegacy,
  linePoints,
  type PaintOptions,
  Pixels,
  paint,
  type Rgba,
} from "./pixels";
import { faceAt, type Layer, SKIN_SIZE, type Variant } from "./uv";

export type Tool = "pencil" | "eraser" | "fill" | "picker" | "line";

export interface StrokeOptions {
  tool: Tool;
  color: Rgba;
  mirror: boolean;
  /** Only this layer (3D painting); null paints whichever layer the pixel is on (2D). */
  layer: Layer | null;
}

type Listener = () => void;

export class EditorSession {
  pixels = blankSkin("classic");
  variant: Variant = "classic";
  readonly history = new History();
  readonly texture: HTMLCanvasElement;
  /** Bumped on every visible change (for React: useSyncExternalStore). */
  version = 0;
  /** Changes since the last save. */
  dirty = false;
  private listeners = new Set<Listener>();
  private frame = 0;
  private last: { x: number; y: number } | null = null;

  constructor() {
    this.texture = document.createElement("canvas");
    this.texture.width = SKIN_SIZE;
    this.texture.height = SKIN_SIZE;
    this.draw();
  }

  subscribe = (l: Listener) => {
    this.listeners.add(l);
    return () => this.listeners.delete(l);
  };
  getVersion = () => this.version;

  /** Schedules one canvas update and notification for this frame. */
  changed(dirty = true) {
    if (dirty) this.dirty = true;
    if (this.frame) return;
    const run = () => {
      this.frame = 0;
      this.draw();
      this.version++;
      for (const l of this.listeners) l();
    };
    this.frame = typeof requestAnimationFrame === "function" ? requestAnimationFrame(run) : 1;
    if (typeof requestAnimationFrame !== "function") run();
  }

  private draw() {
    const g = this.texture.getContext("2d");
    if (!g) return;
    g.putImageData(
      new ImageData(new Uint8ClampedArray(this.pixels.data), SKIN_SIZE, SKIN_SIZE),
      0,
      0,
    );
  }

  /** Replaces the skin (a fresh start: history cleared, not dirty). */
  setPixels(px: Pixels, variant: Variant) {
    this.pixels = px;
    this.variant = variant;
    this.history.clear();
    this.dirty = false;
    this.changed(false);
  }

  setVariant(variant: Variant) {
    if (variant === this.variant) return;
    this.variant = variant;
    this.changed();
  }

  /** Loads a PNG (data: URL or image URL); old 64×32 skins are converted. */
  async load(src: string, variant: Variant) {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.src = src;
    await img.decode();
    if (img.naturalWidth !== 64 || (img.naturalHeight !== 64 && img.naturalHeight !== 32))
      throw new Error(
        `A skin has to be 64×64. This one is ${img.naturalWidth}×${img.naturalHeight}.`,
      );
    const c = document.createElement("canvas");
    c.width = 64;
    c.height = img.naturalHeight;
    const g = c.getContext("2d", { willReadFrequently: true });
    if (!g) throw new Error("Couldn't read the image");
    g.drawImage(img, 0, 0);
    const data = g.getImageData(0, 0, 64, img.naturalHeight).data;
    this.setPixels(
      img.naturalHeight === 32 ? fromLegacy(data) : new Pixels(new Uint8ClampedArray(data)),
      variant,
    );
  }

  // ---- strokes ------------------------------------------------------------------------

  private options(o: StrokeOptions): PaintOptions {
    return {
      variant: this.variant,
      color: o.color,
      erase: o.tool === "eraser",
      mirror: o.mirror,
      layer: o.layer,
    };
  }

  private record(changes: Change[]) {
    if (!changes.length) return;
    this.history.record(changes);
    this.changed();
  }

  /** Press: starts a stroke (pencil, eraser and fill act now; line waits for release). */
  begin(x: number, y: number, o: StrokeOptions): Rgba | null {
    if (o.tool === "picker") return this.pixels.get(x, y);
    this.history.begin();
    this.last = { x, y };
    if (o.tool === "fill") {
      this.record(paint(this.pixels, fillPoints(this.pixels, this.variant, x, y), this.options(o)));
    } else if (o.tool !== "line") {
      this.record(paint(this.pixels, [{ x, y }], this.options(o)));
    }
    return null;
  }

  /** Drag: pencil and eraser join the points; `connect` false (a jump to another face of
   *  the 3D model) paints just the new point. */
  move(x: number, y: number, o: StrokeOptions, connect = true) {
    if (!this.last || (o.tool !== "pencil" && o.tool !== "eraser")) return;
    const from = this.last;
    if (from.x === x && from.y === y) return;
    const sameFace = faceAt(this.variant, from.x, from.y) === faceAt(this.variant, x, y);
    const points = connect && sameFace ? linePoints(from.x, from.y, x, y) : [{ x, y }];
    this.record(paint(this.pixels, points, this.options(o)));
    this.last = { x, y };
  }

  /** Release: the line tool draws now. */
  end(x: number | null, y: number | null, o: StrokeOptions) {
    if (o.tool === "line" && this.last && x !== null && y !== null) {
      this.record(paint(this.pixels, linePoints(this.last.x, this.last.y, x, y), this.options(o)));
    }
    this.last = null;
    this.history.end();
  }

  get strokeStart() {
    return this.last;
  }

  undo() {
    if (this.history.undo(this.pixels)) this.changed();
  }
  redo() {
    if (this.history.redo(this.pixels)) this.changed();
  }

  /** The skin as PNG bytes. */
  async png(): Promise<number[]> {
    this.draw();
    const blob = await new Promise<Blob | null>((r) => this.texture.toBlob(r, "image/png"));
    if (!blob) throw new Error("Couldn't make the image");
    return Array.from(new Uint8Array(await blob.arrayBuffer()));
  }

  dataUrl(): string {
    this.draw();
    return this.texture.toDataURL("image/png");
  }

  dispose() {
    if (this.frame && typeof cancelAnimationFrame === "function") cancelAnimationFrame(this.frame);
    this.listeners.clear();
  }
}
