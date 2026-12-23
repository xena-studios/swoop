package com.swoopclient.mc.serverapi;

/**
 * 1.12's own toasts (advancements, recipes, tutorial hints) stack down the top-right corner in
 * 32-pixel slots. Swoop's notices go below the lowest slot in use, so the two never overlap.
 * {@code mixin.VanillaToastSlotMixin} notes each slot vanilla draws.
 */
public final class VanillaToasts {
	private VanillaToasts() {
	}

	/** Slots drawn this frame and last frame, one bit each (vanilla has five). */
	private static int thisFrame;
	private static int lastFrame;

	/** Vanilla is drawing a toast in slot {@code slot} this frame. */
	public static void slotDrawn(int slot) {
		if (slot >= 0 && slot < 31) {
			thisFrame |= 1 << slot;
		}
	}

	/** Vanilla's toast pass is done for this frame. */
	public static void frameDone() {
		lastFrame = thisFrame;
		thisFrame = 0;
	}

	/** The y just below vanilla's lowest toast in use, or 0 when there's none. */
	public static int bottom() {
		int slots = lastFrame | thisFrame;
		return slots == 0 ? 0 : 32 * (32 - Integer.numberOfLeadingZeros(slots));
	}
}
