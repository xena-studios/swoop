package com.swoopclient.mc.menus;

import com.swoopclient.mc.gui.UiText;
import com.swoopclient.common.Brand;
import com.swoopclient.common.menus.MenuGeometry;
import com.swoopclient.common.menus.MenuItem;
import com.swoopclient.common.motion.Ease;
import com.swoopclient.common.motion.Motion;
import com.swoopclient.common.motion.Spring;
import com.swoopclient.common.motion.Tween;
import com.swoopclient.mc.gui.Draw;

/**
 * One button's place in a menu layout. It glides to its place on a spring (switching presets or
 * dragging it in the editor moves it instead of teleporting) and has Swoop's hover, press and
 * keyboard-focus looks. On the real title and pause screens a vanilla widget follows the slot
 * (see {@link MenuRestyle}); in the layout editor the slot is drawn on its own.
 */
public final class MenuSlot {
	private static final int DEPTH = 2;

	public final MenuItem item;
	public String label;
	public boolean visible = true;
	public boolean active = true;
	private MenuGeometry.Style style = MenuGeometry.Style.CENTER;
	/** A new style waits until the button is halfway to its new box, so labels never sit in tiles. */
	private MenuGeometry.Style pendingStyle;
	private float switchDistance;
	private final Spring sx;
	private final Spring sy;
	private final Spring sw;
	private final Spring sh;
	private int tx;
	private int ty;
	private int tw;
	private int th;
	private int x;
	private int y;
	private int w;
	private int h;
	private final Tween hover = new Tween(0);
	private final Tween sink = new Tween(0);
	private final Tween focus = new Tween(0);
	private long revealStart;
	private int revealDelay;

	public MenuSlot(MenuItem item, String label, MenuGeometry.Box at) {
		this.item = item;
		this.label = label;
		sx = Spring.snappy(at.x);
		sy = Spring.snappy(at.y);
		sw = Spring.snappy(at.w);
		sh = Spring.snappy(at.h);
		tx = x = at.x;
		ty = y = at.y;
		tw = w = at.w;
		th = h = at.h;
	}

	/** Where the layout wants it; it glides there (or jumps, with {@code jump} or reduced motion). */
	public void target(MenuGeometry.Box at, MenuGeometry.Style style, boolean jump) {
		if (jump || Motion.reduced() || style == this.style) {
			this.style = style;
			pendingStyle = null;
		} else {
			pendingStyle = style;
			switchDistance = distanceTo(at);
		}
		tx = at.x;
		ty = at.y;
		tw = at.w;
		th = at.h;
		if (jump || Motion.reduced()) {
			sx.snap(at.x);
			sy.snap(at.y);
			sw.snap(at.w);
			sh.snap(at.h);
			x = at.x;
			y = at.y;
			w = at.w;
			h = at.h;
		}
	}

	/** Advance the glide one frame. */
	public void step() {
		x = Math.round(sx.update(tx));
		y = Math.round(sy.update(ty));
		w = Math.max(4, Math.round(sw.update(tw)));
		h = Math.max(4, Math.round(sh.update(th)));
		if (pendingStyle != null && distanceTo(targetBox()) <= switchDistance / 2) {
			style = pendingStyle;
			pendingStyle = null;
		}
	}

	private float distanceTo(MenuGeometry.Box b) {
		return Math.abs(sx.get() - b.x) + Math.abs(sy.get() - b.y) + Math.abs(sw.get() - b.w) + Math.abs(sh.get() - b.h);
	}

	public int x() {
		return x;
	}

	public int y() {
		return y;
	}

	public int w() {
		return w;
	}

	public int h() {
		return h;
	}

	public MenuGeometry.Box box() {
		return new MenuGeometry.Box(x, y, w, h);
	}

	public MenuGeometry.Box targetBox() {
		return new MenuGeometry.Box(tx, ty, tw, th);
	}

	public MenuGeometry.Style style() {
		return style;
	}

	public MenuSlot reveal(long startNanos, int delayMs) {
		revealStart = startNanos;
		revealDelay = delayMs;
		return this;
	}

	/** Entrance progress, 0..1. */
	public float shown() {
		return revealStart == 0 ? 1 : Motion.progress(revealStart, revealDelay, Motion.MEDIUM);
	}

	public float hoverAmount() {
		return hover.get();
	}

	/**
	 * Draw the button face and label at the slot's current box.
	 * @param hovered pointer over it, @param focused keyboard focus, @param pressed held down
	 */
	public void draw(boolean hovered, boolean focused, boolean pressed) {
		float shown = shown();
		if (!visible || shown <= 0) {
			return;
		}
		boolean lit = active && (hovered || focused);
		hover.toggle(lit, Motion.HOVER);
		focus.toggle(focused && active, Motion.SMALL);
		boolean down = pressed && hovered && active;
		sink.animateTo(down ? DEPTH : 0, down ? Motion.PRESS : Motion.RELEASE);
		float hv = hover.get();
		boolean primary = item != null && item.primary;
		boolean entering = shown < 1;
		if (entering) {
			Draw.pushAlpha(shown);
			Draw.push();
			Draw.translate(0, (1 - shown) * 6);
		}
		int s = Math.round(sink.get());
		int text = com.swoopclient.mc.gui.UiStyle.buttonFace(x, y, w, h, primary, active, hv, s);
		int faceH = h - DEPTH;
		String icon = item == null ? "" : item.icon;
		switch (style) {
			case TILE: {
				int px = Math.max(1, Math.min(faceH, w) / 9);
				int size = MenuIcons.SIZE * px;
				MenuIcons.draw(icon, x + (w - size) / 2, y + s + (faceH - size) / 2, px, text);
				break;
			}
			case ROW: {
				int px = faceH >= 20 ? 2 : 1;
				int size = MenuIcons.SIZE * px;
				int ix = x + 8;
				MenuIcons.draw(icon, ix, y + s + (faceH - size) / 2, px, primary ? Brand.ON_ACCENT : Ease.lerpColor(Brand.ACCENT, Brand.ACCENT_STRONG, hv));
				UiText.text(MenuView.ellipsize(label, w - (ix - x) - size - 12), ix + size + 8, y + s + (faceH - 8) / 2f + 1, text, UiText.Face.STRONG);
				break;
			}
			case CENTER:
			default: {
				String l = MenuView.ellipsize(label, w - 8);
				int lw = UiText.width(l, UiText.Face.STRONG);
				UiText.text(l, x + (w - lw) / 2f, y + s + (faceH - 8) / 2f + 1, text, UiText.Face.STRONG);
				break;
			}
		}
		// Keyboard focus: an accent ring that eases in around the face.
		float f = focus.get();
		if (f > 0.01f) {
			int c = Brand.withAlpha(primary ? 0xFFFFFFFF : Brand.ACCENT, f);
			Draw.rect(x - 2, y - 2, w + 4, 1, c);
			Draw.rect(x - 2, y + h + 1, w + 4, 1, c);
			Draw.rect(x - 2, y - 2, 1, h + 4, c);
			Draw.rect(x + w + 1, y - 2, 1, h + 4, c);
		}
		if (entering) {
			Draw.pop();
			Draw.popAlpha();
		}
	}
}
