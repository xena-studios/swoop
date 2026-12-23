package com.swoopclient.mc.platform;

import net.minecraft.client.Options;

/**
 * The game's options Swoop reads or changes. From 1.19 each is an OptionInstance
 * ({@code options.toggleSprint().get()}); before that a plain field. 1.14 has no Sprint and
 * Sneak toggles ({@link #hasToggles}).
 */
public final class Opts {
	private Opts() {
	}

	private static Options o() {
		return Mc.client().options;
	}

	/** Vanilla's Sprint/Sneak "Toggle" options exist (1.15+). */
	public static boolean hasToggles() {
		//? if >=1.15 {
		return true;
		//?} else {
		/*return false;
		*///?}
	}

	public static boolean toggleSprint() {
		//? if >=1.19 {
		return o().toggleSprint().get();
		//?} else if >=1.15 {
		/*return o().toggleSprint;
		*///?} else {
		/*return false;
		*///?}
	}

	public static boolean toggleCrouch() {
		//? if >=1.19 {
		return o().toggleCrouch().get();
		//?} else if >=1.15 {
		/*return o().toggleCrouch;
		*///?} else {
		/*return false;
		*///?}
	}

	public static void setToggles(boolean sprint, boolean crouch) {
		//? if >=1.19 {
		o().toggleSprint().set(sprint);
		o().toggleCrouch().set(crouch);
		//?} else if >=1.15 {
		/*o().toggleSprint = sprint;
		o().toggleCrouch = crouch;
		*///?}
	}

	public static boolean forceUnicodeFont() {
		//? if >=1.19 {
		return o().forceUnicodeFont().get();
		//?} else {
		/*return o().forceUnicodeFont;
		*///?}
	}

	public static int renderDistance() {
		//? if >=1.19 {
		return o().renderDistance().get();
		//?} else {
		/*return o().renderDistance;
		*///?}
	}

	public static void setRenderDistance(int chunks) {
		//? if >=1.19 {
		o().renderDistance().set(chunks);
		//?} else {
		/*o().renderDistance = chunks;
		Mc.client().levelRenderer.needsUpdate();
		*///?}
	}

	/** The GUI scale setting (0: auto). */
	public static int guiScale() {
		//? if >=1.19 {
		return o().guiScale().get();
		//?} else {
		/*return o().guiScale;
		*///?}
	}

	public static void setGuiScale(int scale) {
		//? if >=1.19 {
		o().guiScale().set(scale);
		//?} else {
		/*o().guiScale = scale;
		*///?}
	}

	public static void setReducedDebugInfo(boolean on) {
		//? if >=1.19 {
		o().reducedDebugInfo().set(on);
		//?} else {
		/*o().reducedDebugInfo = on;
		*///?}
	}

	public static void setVsync(boolean on) {
		//? if >=1.19 {
		o().enableVsync().set(on);
		//?} else {
		/*o().enableVsync = on;
		//? if >=1.14 {
		/^Mc.window().updateVsync(on);
		^///?} else {
		/^Mc.window().updateVsync();
		^///?}
		*///?}
	}

	public static void setFramerateLimit(int fps) {
		//? if >=1.19 {
		o().framerateLimit().set(fps);
		//?} else {
		/*o().framerateLimit = fps;
		//? if >=1.14 {
		/^Mc.window().setFramerateLimit(fps);
		^///?}
		*///?}
	}

	//? if <1.19 {
	/*/^* Brightness before 1.19: a plain field with no slider limits. ^/
	public static double gamma() {
		return o().gamma;
	}

	public static void setGamma(double g) {
		o().gamma = g;
	}
	*///?}
}
