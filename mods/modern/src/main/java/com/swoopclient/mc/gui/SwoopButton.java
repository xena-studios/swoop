package com.swoopclient.mc.gui;

import com.swoopclient.common.motion.Motion;
import com.swoopclient.common.motion.Tween;
import com.swoopclient.mc.platform.Gfx;

/**
 * A button on Swoop's screens. In the Swoop theme: chunky, with a solid bottom edge, the accent for
 * the main action; hover eases in and a press pushes the face down onto its edge. In the
 * Classic theme: the resource pack's vanilla button. Interruptible at any point without a jump.
 */
public class SwoopButton {
	public static final int HEIGHT = 22;
	private static final int DEPTH = 2;

	public final int id;
	public int x;
	public int y;
	public int width;
	public int height;
	public String message;
	public boolean active = true;
	public boolean visible = true;
	private final boolean primary;
	private final Tween hover = new Tween(0);
	private final Tween sink = new Tween(0);
	private long revealStart;
	private int revealDelay;

	public SwoopButton(int id, int x, int y, int width, String message, boolean primary) {
		this.id = id;
		this.x = x;
		this.y = y;
		this.width = width;
		this.height = Theme.swoop() ? HEIGHT : 20;
		this.message = message;
		this.primary = primary;
	}

	/** Fade and rise into place, {@code delayMs} after {@code startNanos}. */
	public SwoopButton reveal(long startNanos, int delayMs) {
		this.revealStart = startNanos;
		this.revealDelay = delayMs;
		return this;
	}

	public boolean isMouseOver(double mx, double my) {
		return visible && active && mx >= x && my >= y && mx < x + width && my < y + height;
	}

	public void render(int mouseX, int mouseY) {
		if (!visible) {
			return;
		}
		boolean hovered = isMouseOver(mouseX, mouseY);
		if (!Theme.swoop()) {
			Gfx.vanillaButton(x, y, width, height, !active ? 0 : hovered ? 2 : 1);
			int c = !active ? 0xFFA0A0A0 : hovered ? 0xFFFFFFA0 : 0xFFE0E0E0;
			UiText.text(message, x + (width - UiText.width(message)) / 2f, y + (height - 8) / 2f, c, true);
			return;
		}
		float shown = revealStart == 0 ? 1 : Motion.progress(revealStart, revealDelay, Motion.MEDIUM);
		if (shown <= 0) {
			return;
		}
		hovered = hovered && shown >= 1;
		boolean pressed = hovered && com.swoopclient.mc.platform.SwoopScreen.leftDown();
		hover.toggle(hovered, Motion.HOVER);
		// Down fast, back up a little slower, so the press reads as a physical push.
		sink.animateTo(pressed ? DEPTH : 0, pressed ? Motion.PRESS : Motion.RELEASE);

		boolean entering = shown < 1;
		if (entering) {
			Draw.pushAlpha(shown);
			Draw.push();
			Draw.translate(0, (1 - shown) * 6);
		}
		// Whole pixels, so the face and its label move together and stay crisp.
		UiStyle.button(x, y, width, height, message, primary, active, hover.get(), Math.round(sink.get()));
		if (entering) {
			Draw.pop();
			Draw.popAlpha();
		}
	}
}
