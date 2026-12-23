package com.swoopclient.mc.gui;

import com.mojang.blaze3d.platform.GlStateManager;
import com.swoopclient.common.motion.Motion;
import com.swoopclient.common.motion.Tween;
import net.minecraft.client.MinecraftClient;
import net.minecraft.client.gui.widget.ButtonWidget;
import org.lwjgl.input.Mouse;

/**
 * A chunky button with a solid bottom edge: the accent for the main action, dark for the rest.
 * Hover eases its colour in; pressing pushes the face down onto its edge, and releasing lets it
 * spring back. Both can be interrupted at any point without a jump.
 */
public class SwoopButton extends ButtonWidget {
	public static final int HEIGHT = 22;
	private static final int DEPTH = 2;

	private final boolean primary;
	private final Tween hover = new Tween(0);
	private final Tween sink = new Tween(0);
	/** Entrance: when it starts (nanos, 0 for none) and how long after that this button waits. */
	private long revealStart;
	private int revealDelay;

	public SwoopButton(int id, int x, int y, int width, String message, boolean primary) {
		super(id, x, y, width, HEIGHT, message);
		this.primary = primary;
	}

	/** Fade and rise into place, {@code delayMs} after {@code startNanos}. */
	public SwoopButton reveal(long startNanos, int delayMs) {
		this.revealStart = startNanos;
		this.revealDelay = delayMs;
		return this;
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
		float shown = revealStart == 0 ? 1 : Motion.progress(revealStart, revealDelay, Motion.MEDIUM);
		if (shown <= 0) {
			return;
		}
		hovered = active && shown >= 1 && mouseX >= x && mouseY >= y && mouseX < x + width && mouseY < y + height;
		boolean pressed = hovered && Mouse.isButtonDown(0);
		hover.toggle(hovered, Motion.HOVER);
		// Down fast, back up a little slower, so the press reads as a physical push.
		sink.animateTo(pressed ? DEPTH : 0, pressed ? Motion.PRESS : Motion.RELEASE);

		boolean entering = shown < 1;
		if (entering) {
			Draw.pushAlpha(shown);
			GlStateManager.pushMatrix();
			GlStateManager.translate(0, (1 - shown) * 6, 0);
		}
		// Whole pixels, so the face and its label move together and stay crisp.
		UiStyle.button(x, y, width, height, message, primary, active, hover.get(), Math.round(sink.get()));
		if (entering) {
			GlStateManager.popMatrix();
			Draw.popAlpha();
		}
	}
}
