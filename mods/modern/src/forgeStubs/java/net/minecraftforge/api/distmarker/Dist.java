package net.minecraftforge.api.distmarker;

/**
 * Compile-time stand-in (build.forge-loom.gradle.kts): Forge 1.15-1.16 adds this enum to the game
 * jar through its binary patches, which those nodes don't apply. Never packaged.
 */
public enum Dist {
	CLIENT,
	DEDICATED_SERVER
}
