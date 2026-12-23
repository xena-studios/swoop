package com.swoopclient.mc.menus;

import com.swoopclient.mc.gui.UiStyle;
import com.swoopclient.mc.gui.UiText;
import com.mojang.blaze3d.platform.GlStateManager;
import com.swoopclient.common.Brand;
import com.swoopclient.common.menus.MenuGeometry;
import com.swoopclient.common.menus.MenuItem;
import com.swoopclient.common.motion.Ease;
import com.swoopclient.common.motion.Motion;
import com.swoopclient.common.motion.Spring;
import com.swoopclient.common.motion.Tween;
import com.swoopclient.mc.gui.Draw;
import net.minecraft.client.MinecraftClient;
import net.minecraft.client.gui.widget.ButtonWidget;
import org.lwjgl.input.Mouse;

/**
 * A menu button that a layout places: centred label, icon and label, or a square dock tile. It
 * glides to its place on a spring (so switching presets or dragging it in the editor moves it
 * instead of teleporting), and has Swoop's hover, press and keyboard-focus states.
 */
public class MenuButton extends ButtonWidget {
	private static final int DEPTH = 2;

	public final MenuItem item;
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
	private final Tween hover = new Tween(0);
	private final Tween sink = new Tween(0);
	private final Tween focus = new Tween(0);
	/** Shown by keyboard navigation. */
	public boolean focused;
	/** Entrance: when it starts (nanos, 0 for none) and how long after that this button waits. */
	private long revealStart;
	private int revealDelay;

	public MenuButton(int id, MenuItem item, String label, MenuGeometry.Box at, MenuGeometry.Style style) {
		super(id, at.x, at.y, at.w, at.h, label);
		this.item = item;
		this.style = style;
		sx = Spring.snappy(at.x);
		sy = Spring.snappy(at.y);
		sw = Spring.snappy(at.w);
		sh = Spring.snappy(at.h);
		tx = at.x;
		ty = at.y;
		tw = at.w;
		th = at.h;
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
			width = at.w;
			height = at.h;
		}
	}

	public MenuGeometry.Box box() {
		return new MenuGeometry.Box(x, y, width, height);
	}

	public MenuGeometry.Box targetBox() {
		return new MenuGeometry.Box(tx, ty, tw, th);
	}

	public MenuGeometry.Style style() {
		return style;
	}

	public MenuButton reveal(long startNanos, int delayMs) {
		revealStart = startNanos;
		revealDelay = delayMs;
		return this;
	}

	private void step() {
		x = Math.round(sx.update(tx));
		y = Math.round(sy.update(ty));
		width = Math.max(4, Math.round(sw.update(tw)));
		height = Math.max(4, Math.round(sh.update(th)));
		if (pendingStyle != null && distanceTo(targetBox()) <= switchDistance / 2) {
			style = pendingStyle;
			pendingStyle = null;
		}
	}

	private float distanceTo(MenuGeometry.Box b) {
		return Math.abs(sx.get() - b.x) + Math.abs(sy.get() - b.y) + Math.abs(sw.get() - b.w) + Math.abs(sh.get() - b.h);
	}

	//? if >=1.12 {
	/*@Override
	public void method_891(MinecraftClient client, int mouseX, int mouseY, float tickDelta) {
	*///?} else {
	@Override
	public void render(MinecraftClient client, int mouseX, int mouseY) {
	//?}
		if (!visible) {
			return;
		}
		step();
		float shown = revealStart == 0 ? 1 : Motion.progress(revealStart, revealDelay, Motion.MEDIUM);
		if (shown <= 0) {
			return;
		}
		hovered = active && shown >= 1 && mouseX >= x && mouseY >= y && mouseX < x + width && mouseY < y + height;
		boolean lit = hovered || focused;
		boolean pressed = hovered && Mouse.isButtonDown(0);
		hover.toggle(lit, Motion.HOVER);
		focus.toggle(focused, Motion.SMALL);
		sink.animateTo(pressed ? DEPTH : 0, pressed ? Motion.PRESS : Motion.RELEASE);
		float h = hover.get();
		boolean primary = item != null && item.primary;
		boolean entering = shown < 1;
		if (entering) {
			Draw.pushAlpha(shown);
			GlStateManager.pushMatrix();
			GlStateManager.translate(0, (1 - shown) * 6, 0);
		}
		int s = Math.round(sink.get());
		int text = UiStyle.buttonFace(x, y, width, height, primary, active, h, s);
		int faceH = height - DEPTH;
		String icon = item == null ? "" : item.icon;
		switch (style) {
			case TILE: {
				int px = Math.max(1, Math.min(faceH, width) / 12);
				int size = MenuIcons.SIZE * px;
				MenuIcons.draw(icon, x + (width - size) / 2, y + s + (faceH - size) / 2, px, text);
				break;
			}
			case ROW: {
				int px = faceH >= 20 ? 2 : 1;
				int size = MenuIcons.SIZE * px;
				int ix = x + 8;
				MenuIcons.draw(icon, ix, y + s + (faceH - size) / 2, px, primary ? Brand.ON_ACCENT : Ease.lerpColor(Brand.ACCENT, Brand.ACCENT_STRONG, h));
				UiText.text(client.textRenderer, message, ix + size + 8, y + s + (faceH - 8) / 2 + 1, text, UiText.Face.STRONG);
				break;
			}
			case CENTER:
			default: {
				int tw = UiText.width(client.textRenderer, message, UiText.Face.STRONG);
				UiText.text(client.textRenderer, message, x + (width - tw) / 2, y + s + (faceH - 8) / 2 + 1, text, UiText.Face.STRONG);
				break;
			}
		}
		// Keyboard focus: an accent ring that eases in around the face.
		float f = focus.get();
		if (f > 0.01f) {
			int c = Brand.withAlpha(primary ? 0xFFFFFFFF : Brand.ACCENT, f);
			Draw.rect(x - 2, y - 2, width + 4, 1, c);
			Draw.rect(x - 2, y + height + 1, width + 4, 1, c);
			Draw.rect(x - 2, y - 2, 1, height + 4, c);
			Draw.rect(x + width + 1, y - 2, 1, height + 4, c);
		}
		if (entering) {
			GlStateManager.popMatrix();
			Draw.popAlpha();
		}
	}

	/** Hover progress, 0..1 (the dock draws a label above a hovered tile). */
	public float hoverAmount() {
		return hover.get();
	}
}
