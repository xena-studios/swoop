package com.swoopclient.mc.gui;

/**
 * Direction hints for screen-to-screen motion. On 1.8.9 Swoop crossfades whole screens; on
 * modern versions each Swoop screen plays its own entrance, and this only remembers whether
 * the last change went back, so entrances can come from the matching side.
 */
public final class ScreenTransition {
	private static boolean back;

	private ScreenTransition() {
	}

	public static void markBack() {
		back = true;
	}

	/** True once after {@link #markBack}. */
	public static boolean takeBack() {
		boolean b = back;
		back = false;
		return b;
	}
}
