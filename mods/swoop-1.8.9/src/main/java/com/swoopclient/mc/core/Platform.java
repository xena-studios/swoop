package com.swoopclient.mc.core;

import java.io.File;

/**
 * The few things Swoop needs from the mod loader, found without depending on any loader's
 * classes, so the same code runs on Legacy Fabric and Forge 1.8.9. Entry points live in
 * {@code core.fabric}/{@code fabric} (Fabric) and {@code core.forge}/{@code forge} (Forge).
 */
public final class Platform {
	private static File gameDir;

	private Platform() {}

	/** The game folder (.minecraft or the instance folder). */
	public static synchronized File gameDir() {
		if (gameDir == null) {
			gameDir = find();
		}
		return gameDir;
	}

	/** The config folder inside the game folder. */
	public static File configDir() {
		return new File(gameDir(), "config");
	}

	private static String minecraftVersion;

	/**
	 * The running Minecraft version ("1.8.8"). One jar runs on several 1.8.x releases, so it's
	 * read from the game (Realms' version constant, read reflectively so javac can't inline the
	 * version it compiled against).
	 */
	public static synchronized String minecraftVersion() {
		if (minecraftVersion == null) {
			try {
				minecraftVersion = (String) Class.forName("net.minecraft.realms.RealmsSharedConstants")
						.getField("VERSION_STRING").get(null);
			} catch (Throwable e) {
				minecraftVersion = "";
			}
		}
		return minecraftVersion;
	}

	/** "fabric" or "forge". */
	public static String loader() {
		return has("net.fabricmc.loader.api.FabricLoader") ? "fabric" : "forge";
	}

	/**
	 * Whether a mod with this id is loaded (Fabric's mod list, or FML's on Forge). Call it once
	 * the game runs: on Forge the list is filled while FML loads mods.
	 */
	public static boolean isModLoaded(String id) {
		try { // Fabric
			Class<?> c = Class.forName("net.fabricmc.loader.api.FabricLoader");
			Object loader = c.getMethod("getInstance").invoke(null);
			return (Boolean) c.getMethod("isModLoaded", String.class).invoke(loader, id);
		} catch (Throwable ignored) {
			// not Fabric
		}
		for (String loader : new String[] {"net.minecraftforge.fml.common.Loader", "cpw.mods.fml.common.Loader"}) {
			try { // Forge 1.8+, Forge 1.7.10
				return (Boolean) Class.forName(loader).getMethod("isModLoaded", String.class).invoke(null, id);
			} catch (Throwable ignored) {
				// not this Forge
			}
		}
		return false;
	}

	/** Whether OptiFine is installed (on Forge, or through OptiFabric). */
	public static boolean optiFine() {
		ClassLoader loader = Platform.class.getClassLoader();
		return loader != null && (loader.getResource("optifine/OptiFineForgeTweaker.class") != null
				|| loader.getResource("optifine/OptiFineTweaker.class") != null);
	}

	private static File find() {
		try { // Fabric
			Class<?> c = Class.forName("net.fabricmc.loader.api.FabricLoader");
			Object loader = c.getMethod("getInstance").invoke(null);
			Object path = c.getMethod("getGameDir").invoke(loader);
			return (File) path.getClass().getMethod("toFile").invoke(path);
		} catch (Throwable ignored) {
			// not Fabric
		}
		try { // Forge (LaunchWrapper)
			Object home = Class.forName("net.minecraft.launchwrapper.Launch").getField("minecraftHome").get(null);
			if (home instanceof File) {
				return (File) home;
			}
		} catch (Throwable ignored) {
			// not LaunchWrapper
		}
		return new File(".");
	}

	private static boolean has(String name) {
		try {
			Class.forName(name, false, Platform.class.getClassLoader());
			return true;
		} catch (Throwable e) {
			return false;
		}
	}
}
