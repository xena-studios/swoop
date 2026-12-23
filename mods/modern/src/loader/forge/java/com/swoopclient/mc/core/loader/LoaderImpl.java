package com.swoopclient.mc.core.loader;

import com.swoopclient.mc.core.loader.forge.SwoopCoreForge;
import net.minecraftforge.fml.loading.FMLPaths;

import java.nio.file.Path;

/** Forge: what shared code needs from the mod loader (the parts that change by version are in SwoopCoreForge). */
public final class LoaderImpl {
	private LoaderImpl() {
	}

	public static String name() {
		return "Forge";
	}

	public static Path configDir() {
		return FMLPaths.CONFIGDIR.get();
	}

	public static boolean isModLoaded(String id) {
		return SwoopCoreForge.isLoaded(id);
	}


	/** Lines Forge writes at the title screen's bottom left (its version, Minecraft's, the mod count, ...). */
	public static int titleCornerLines() {
		return 4;
	}

	/** Forge leaves plugin channels it doesn't know alone: Swoop registers its own. */
	public static boolean registersChannels() {
		return false;
	}
}
