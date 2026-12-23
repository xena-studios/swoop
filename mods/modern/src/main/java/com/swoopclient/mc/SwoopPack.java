package com.swoopclient.mc;

import com.swoopclient.mc.core.SwoopCore;
import com.swoopclient.common.PackDefaults;
import net.minecraft.client.Options;

import java.io.File;
import java.util.ArrayList;
import java.util.List;

/**
 * Turning Swoop's own resource pack on by default (the mod installs it itself, so this works
 * without the Swoop launcher too). Same rules as 1.8.9 (PackDefaults): first run only, under
 * every pack the player chose, never touching their packs.
 */
public final class SwoopPack {
	/** The pack's id in options.txt. */
	public static final String ID = "file/" + BuiltinPack.FILE_NAME;

	private static boolean saveOptionsSoon;

	private SwoopPack() {
	}

	/** From the client tick: saves options.txt once the first-run change needs writing. */
	public static void tick(net.minecraft.client.Minecraft client) {
		if (saveOptionsSoon && com.swoopclient.mc.platform.Mc.window() != null) {
			saveOptionsSoon = false;
			client.options.save();
		}
	}

	/** After options are read and before the first resource load, so no reload is needed. */
	public static void applyFirstRun(Options options, File gameDir) {
		BuiltinPack.install(gameDir);
		boolean installed = new File(new File(gameDir, "resourcepacks"), BuiltinPack.FILE_NAME).isFile();
		boolean wasApplied = SwoopCore.config().packDefaultApplied();
		// Built-in packs ("vanilla", mod resources) stay first; the rules apply to file packs,
		// so Swoop's lands just above the built-ins and under everything the player chose.
		List<String> builtIn = new ArrayList<String>();
		List<String> files = new ArrayList<String>();
		for (String id : options.resourcePacks) {
			(id.startsWith("file/") ? files : builtIn).add(id);
		}
		if (PackDefaults.applyFirstRun(SwoopCore.config(), files, ID, installed)) {
			List<String> merged = new ArrayList<String>(builtIn);
			merged.addAll(files);
			options.resourcePacks = merged;
			// Options can't save yet (no window on some versions); save on the first tick.
			saveOptionsSoon = true;
			SwoopCore.LOG.info("Turned on the Swoop resource pack (first run)");
		}
		if (wasApplied != SwoopCore.config().packDefaultApplied()) {
			SwoopCore.saveConfig();
		}
	}
}
