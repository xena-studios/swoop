package com.swoopclient.mc.perf;

/**
 * OptiFine replaces terrain and entity rendering, so the performance modules stand aside when it's
 * installed: their mixins are skipped ({@link PerfMixinPlugin}) and the modules read "Provided by
 * OptiFine". On Forge OptiFine is found by its classes' presence (without loading them); on Fabric
 * it runs through OptiFabric, which is found by its mod id.
 */
public final class OptiFine {
	public static final boolean PRESENT = present();

	private OptiFine() {}

	private static boolean present() {
		if (PerfPlatform.fabricModLoaded("optifabric")) {
			return true;
		}
		ClassLoader loader = OptiFine.class.getClassLoader();
		return loader != null && (loader.getResource("net/optifine/Config.class") != null
				|| loader.getResource("optifine/OptiFineTransformationService.class") != null
				|| loader.getResource("optifine/Installer.class") != null);
	}
}
