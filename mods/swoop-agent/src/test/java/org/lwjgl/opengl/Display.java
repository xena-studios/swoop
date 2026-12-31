package org.lwjgl.opengl;

import java.awt.Canvas;

/** Stand-in for LWJGL 2's Display, with the two methods the agent changes. */
public final class Display {
	public static Canvas parent;
	public static boolean fullscreen;

	public static void setParent(Canvas canvas) {
		if (canvas != null) {
			parent = canvas;
		}
	}

	public static void setFullscreen(boolean on) {
		throw new IllegalStateException("replaced");
	}

	public static Object getDisplayMode() {
		return "mode";
	}

	private static void setDisplayModeAndFullscreenInternal(boolean on, Object mode) {
		fullscreen = on;
	}
}
