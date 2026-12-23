package com.swoopclient.mc.perf;

/**
 * OptiFine (common on Forge 1.8.9) replaces terrain and entity rendering, so Swoop's
 * performance modules and renderer stand aside when it's installed: their mixins are skipped
 * ({@link PerfMixinPlugin}) and the modules read "Provided by OptiFine". Detected by its classes'
 * presence, without loading them.
 */
public final class OptiFine {
	public static final boolean PRESENT = present();
	/**
	 * Angelica (Forge 1.7.10, GTNewHorizons) replaces terrain, entity and text rendering the same
	 * way, so Swoop's stand aside for it too. Only the benchmark's own hooks stay.
	 */
	public static final boolean ANGELICA = has("com/gtnewhorizons/angelica/AngelicaMod.class");
	/**
	 * Forge 1.12.2's renderer replacements (Celeritas, Nothirium, Vintagium and its forks) and the
	 * 1.8.9 Nothirium port draw terrain their own way too: Swoop's stand aside for them
	 * as for OptiFine (the renderer hooks the classes they replace).
	 */
	public static final String RENDERER = has("org/taumc/celeritas/CeleritasVintage.class") ? "Celeritas"
			: has("meldexun/nothirium/mc/Nothirium.class") ? "Nothirium"
			: has("io/themade4/relictium/Relictium.class") || has("me/jellysquid/mods/sodium/client/SodiumMixinTweaker.class") ? "Vintagium"
			: null;
	/**
	 * VintageFix (Forge 1.12.2) removes the same per-call Direction array copy in the section flood
	 * fill that perf.memory does, in a method Mixin won't let a second mod redirect into: that one
	 * hook stands aside.
	 */
	public static final boolean VINTAGEFIX = has("org/embeddedt/vintagefix/VintageFix.class");
	/** Entity Culling (tr7zw's, or meldexun's 1.8.9 port) culls entities the same way: perf.entityculling stands aside. */
	public static final String ENTITY_CULLING = has("dev/tr7zw/entityculling/EntityCullingModBase.class")
			|| has("meldexun/entityculling/EntityCulling.class") ? "Entity Culling" : null;

	private OptiFine() {}

	/** What replaces the performance modules here, or null. */
	public static String replacement() {
		return PRESENT ? "OptiFine" : ANGELICA ? "Angelica" : RENDERER;
	}

	private static boolean has(String resource) {
		ClassLoader loader = OptiFine.class.getClassLoader();
		return loader != null && loader.getResource(resource) != null;
	}

	private static boolean present() {
		ClassLoader loader = OptiFine.class.getClassLoader();
		return loader != null && (loader.getResource("optifine/OptiFineForgeTweaker.class") != null
				|| loader.getResource("optifine/OptiFineTweaker.class") != null);
	}
}
