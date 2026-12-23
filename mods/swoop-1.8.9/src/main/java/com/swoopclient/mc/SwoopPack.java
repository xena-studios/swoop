package com.swoopclient.mc;

import com.swoopclient.common.PackDefaults;
import net.minecraft.client.MinecraftClient;
import net.minecraft.client.option.GameOptions;
import net.minecraft.client.resource.ResourcePackLoader;

import java.io.File;
import java.util.ArrayList;
import java.util.List;

/** Turning Swoop's own resource pack on by default, and off again when asked. */
public final class SwoopPack {
	public static final String NAME = BuiltinPack.FILE_NAME;

	private SwoopPack() {
	}

	/**
	 * Runs at startup, after options are read and before the first resource load, so the pack is
	 * part of that load with no reload. First run only (tracked in swoop.json).
	 */
	public static void applyFirstRun(MinecraftClient client, GameOptions options) {
		BuiltinPack.install(client.runDirectory);
		boolean installed = new File(new File(client.runDirectory, "resourcepacks"), NAME).isFile();
		boolean wasApplied = SwoopMod.config().packDefaultApplied();
		if (PackDefaults.applyFirstRun(SwoopMod.config(), options.resourcePacks, NAME, installed)) {
			options.save();
			SwoopMod.LOGGER.info("Turned on the Swoop resource pack (first run)");
		}
		if (wasApplied != SwoopMod.config().packDefaultApplied()) {
			SwoopMod.saveConfig();
		}
	}

	public static boolean shouldOfferDisable(MinecraftClient client) {
		return PackDefaults.shouldOfferDisable(SwoopMod.config(), client.options.resourcePacks, NAME);
	}

	/** Turn off the pack Swoop turned on, then reload resources. Player-enabled packs are left alone. */
	public static void disable(MinecraftClient client) {
		if (PackDefaults.disable(SwoopMod.config(), client.options.resourcePacks, NAME)) {
			// The loader keeps its own list of active packs; drop ours there too.
			ResourcePackLoader loader = client.getResourcePackLoader();
			//? if <1.8.2 {
			/*List<net.minecraft.client.class_1659> active = new ArrayList<>();
			for (Object o : loader.getSelectedResourcePacks()) active.add((net.minecraft.client.class_1659) o);
			active.removeIf(e -> NAME.equals(e.method_5914()));
			*///?} else {
			List<ResourcePackLoader.Entry> active = new ArrayList<>(loader.getSelectedResourcePacks());
			active.removeIf(e -> NAME.equals(e.getName()));
			//?}
			loader.setSelectedResourcePacks(active);
			client.options.save();
			client.reloadResources();
		}
		SwoopMod.saveConfig();
	}
}
