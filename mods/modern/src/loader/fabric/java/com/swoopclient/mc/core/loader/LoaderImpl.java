package com.swoopclient.mc.core.loader;

import net.fabricmc.loader.api.FabricLoader;

import java.nio.file.Path;

/** Fabric (and Quilt, which runs Fabric mods): what shared code needs from the mod loader. */
public final class LoaderImpl {
	private LoaderImpl() {
	}

	public static String name() {
		return FabricLoader.getInstance().isModLoaded("quilt_loader") ? "Quilt" : "Fabric";
	}

	public static Path configDir() {
		return FabricLoader.getInstance().getConfigDir();
	}

	public static boolean isModLoaded(String id) {
		return FabricLoader.getInstance().isModLoaded(id);
	}


	/** Lines the loader writes at the title screen's bottom left (Forge's and NeoForge's versions): none on Fabric. */
	public static int titleCornerLines() {
		return 0;
	}

	/** Whether the loader sends "minecraft:register" for Swoop's channels itself. */
	public static boolean registersChannels() {
		return false;
	}
}
