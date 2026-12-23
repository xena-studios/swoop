package com.swoopclient.mc.platform;

import net.minecraft.client.gui.components.toasts.Toast;
//? if >=1.21.2 {
import net.minecraft.client.gui.Font;
import net.minecraft.client.gui.components.toasts.ToastManager;
//?} else if <1.16 {
/*import net.minecraft.client.gui.components.toasts.ToastComponent;
*///?} else if <1.20 {
/*import com.mojang.blaze3d.vertex.PoseStack;
import net.minecraft.client.gui.components.toasts.ToastComponent;
*///?} else {
/*import net.minecraft.client.gui.components.toasts.ToastComponent;
*///?}
//? if >=26 {
import net.minecraft.client.gui.GuiGraphicsExtractor;
//?} else if >=1.20 {
/*import net.minecraft.client.gui.GuiGraphics;
*///?}

/**
 * A Swoop notice shown through the game's own toast list, so it stacks with vanilla toasts
 * (and other mods' toasts) instead of drawing over them. The game slides it in and out; Swoop
 * only draws the body.
 */
public final class VanillaToast implements Toast {
	/** What's inside the toast, drawn with its top-left at 0, 0. */
	public interface Body {
		int width();

		int height();

		void draw();
	}

	/**
	 * Before 1.19.4 the toast list stacks toasts in fixed 32-pixel slots whatever their height:
	 * a taller one would cover the next. Notices fit one slot there.
	 */
	//? if >=1.19.4 {
	public static final int MAX_HEIGHT = Integer.MAX_VALUE;
	//?} else {
	/*public static final int MAX_HEIGHT = 32;
	*///?}

	/**
	 * Swoop's toasts the game hasn't finished with (queued or on screen). The game's own list
	 * has no limit, so Swoop keeps count and can take its toasts back when the player leaves.
	 */
	private static final java.util.List<VanillaToast> LIVE = new java.util.ArrayList<VanillaToast>();
	/** A toast still counted this long after its time is up was dropped by the game unseen. */
	private static final long STALE_MS = 30000;

	private final Body body;
	private final long durationMs;
	private final long created = System.currentTimeMillis();
	private volatile boolean cancelled;
	/** Where the game drew it last (its top-left, GUI pixels) and when (System.nanoTime; 0: not yet). */
	private volatile float drawnX;
	private volatile float drawnY;
	private volatile long drawnAt;
	//? if >=1.21.2 {
	private Visibility visibility = Visibility.SHOW;
	//?}

	private VanillaToast(Body body, long durationMs) {
		this.body = body;
		this.durationMs = durationMs;
	}

	public static void show(Body body, long durationMs) {
		VanillaToast t = new VanillaToast(body, durationMs);
		synchronized (LIVE) {
			LIVE.add(t);
		}
		Mc.addToast(t);
	}

	/** How many of Swoop's toasts are waiting or showing. */
	public static int live() {
		long now = System.currentTimeMillis();
		synchronized (LIVE) {
			for (int i = LIVE.size() - 1; i >= 0; i--) {
				VanillaToast t = LIVE.get(i);
				if (now - t.created > t.durationMs + STALE_MS) {
					LIVE.remove(i);
				}
			}
			return LIVE.size();
		}
	}

	/** Hide every Swoop toast, queued or showing (the player left the server). Others' toasts stay. */
	public static void cancelAll() {
		synchronized (LIVE) {
			for (VanillaToast t : LIVE) {
				t.cancelled = true;
			}
			LIVE.clear();
		}
	}

	/** What it draws. */
	public Body body() {
		return body;
	}

	/** Its top-left where it was drawn last, in GUI pixels. */
	public float x() {
		return drawnX;
	}

	public float y() {
		return drawnY;
	}

	/** Takes it off the screen early (it was clicked). */
	public void dismiss() {
		cancelled = true;
	}

	/**
	 * Swoop's toasts on screen now (drawn in the last few frames, not dismissed), top first.
	 * Clicks find theirs here.
	 */
	public static java.util.List<VanillaToast> onScreen() {
		long now = System.nanoTime();
		java.util.List<VanillaToast> out = new java.util.ArrayList<VanillaToast>();
		synchronized (LIVE) {
			for (VanillaToast t : LIVE) {
				if (!t.cancelled && t.drawnAt != 0 && now - t.drawnAt < 250000000L) {
					out.add(t);
				}
			}
		}
		return out;
	}

	/** Swoop's toast at ({@code x}, {@code y}) in GUI pixels, or null. */
	public static VanillaToast at(double x, double y) {
		for (VanillaToast t : onScreen()) {
			if (x >= t.drawnX && y >= t.drawnY && x < t.drawnX + t.body.width() && y < t.drawnY + t.body.height()) {
				return t;
			}
		}
		return null;
	}

	/** Called while it's drawn: where the game put it this frame. */
	private void drawn() {
		float[] o = Gfx.origin();
		drawnX = o[0];
		drawnY = o[1];
		drawnAt = System.nanoTime();
	}

	/** HIDE once its time is up or it was cancelled; then it no longer counts as live. */
	private Visibility visibility(boolean timeUp) {
		if (cancelled || timeUp) {
			synchronized (LIVE) {
				LIVE.remove(this);
			}
			return Visibility.HIDE;
		}
		return Visibility.SHOW;
	}

	//? if >=1.16 {
	@Override
	//?}
	public int width() {
		return body.width();
	}

	//? if >=1.16 {
	@Override
	//?}
	public int height() {
		return body.height();
	}

	//? if >=1.21.2 {
	@Override
	public Visibility getWantedVisibility() {
		return visibility;
	}

	/**
	 * Top of the toast's first slot. The game's default multiplies the slot index by the
	 * toast's own height, which only works for 32-high toasts: a taller one would sit below its
	 * slots, over the next toast or past the bottom of the screen.
	 */
	//? if >=1.21.6 {
	@Override
	public float yPos(int firstSlotIndex) {
		return firstSlotIndex * SLOT_HEIGHT;
	}
	//?}

	@Override
	public void update(ToastManager manager, long visibleMs) {
		visibility = visibility(visibleMs >= durationMs * manager.getNotificationDisplayTimeMultiplier());
	}

	//? if >=26 {
	@Override
	public void extractRenderState(GuiGraphicsExtractor graphics, Font font, long visibleMs) {
	//?} else {
	/*@Override
	public void render(GuiGraphics graphics, Font font, long visibleMs) {
	*///?}
		Object saved = Gfx.save();
		Gfx.begin(graphics);
		try {
			drawn();
			body.draw();
		} finally {
			Gfx.restore(saved);
		}
	}
	//?} else if <1.16 {
	/*@Override
	public Visibility render(ToastComponent toasts, long visibleMs) {
		Object saved = Gfx.save();
		Gfx.begin(Gfx.GL);
		try {
			drawn();
			body.draw();
		} finally {
			Gfx.restore(saved);
		}
		return visibility(visibleMs >= durationMs);
	}
	*///?} else if <1.20 {
	/*@Override
	public Visibility render(PoseStack graphics, ToastComponent toasts, long visibleMs) {
		Object saved = Gfx.save();
		Gfx.begin(graphics);
		try {
			drawn();
			body.draw();
		} finally {
			Gfx.restore(saved);
		}
		//? if >=1.19.4 {
		return visibility(visibleMs >= durationMs * toasts.getNotificationDisplayTimeMultiplier());
		//?} else {
		/^return visibility(visibleMs >= durationMs);
		^///?}
	}
	*///?} else {
	/*@Override
	public Visibility render(GuiGraphics graphics, ToastComponent toasts, long visibleMs) {
		Object saved = Gfx.save();
		Gfx.begin(graphics);
		try {
			drawn();
			body.draw();
		} finally {
			Gfx.restore(saved);
		}
		return visibility(visibleMs >= durationMs * toasts.getNotificationDisplayTimeMultiplier());
	}
	*///?}
}
