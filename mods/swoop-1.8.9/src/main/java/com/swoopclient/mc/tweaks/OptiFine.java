package com.swoopclient.mc.tweaks;

/**
 * OptiFine has its own zoom on the same key, so Swoop's zoom stands aside when it's installed.
 * Detected by its classes' presence, without loading them. (Swoop Core's performance
 * modules have their own check, perf.OptiFine: Core runs without Swoop.)
 */
public final class OptiFine {
	public static final boolean PRESENT = present();

	private OptiFine() {}

	private static boolean present() {
		ClassLoader loader = OptiFine.class.getClassLoader();
		return loader != null && (loader.getResource("optifine/OptiFineForgeTweaker.class") != null
				|| loader.getResource("optifine/OptiFineTweaker.class") != null);
	}
}
