package com.swoopclient.mc.core.loader;

import net.neoforged.fml.ModList;
import net.neoforged.fml.loading.FMLPaths;

import java.nio.file.Path;

/** NeoForge: what shared code needs from the mod loader. */
public final class LoaderImpl {
	private LoaderImpl() {
	}

	/** Lines NeoForge writes at the title screen's bottom left (its version, Minecraft's, the mod count). */
	public static int titleCornerLines() {
		return 4;
	}

	public static String name() {
		return "NeoForge";
	}

	public static Path configDir() {
		return FMLPaths.CONFIGDIR.get();
	}

	public static boolean isModLoaded(String id) {
		ModList mods = ModList.get();
		return mods != null && mods.isLoaded(id);
	}


	/** NeoForge sends "minecraft:register" for the payloads Swoop registered with it. */
	public static boolean registersChannels() {
		return true;
	}
	//? if >=1.20.3 && <1.20.5 {
	/*
	/^*
	 * NeoForge 20.4 on a server without NeoForge registers only its configuration channels, and
	 * lets no plugin message through that isn't its own register payload or a channel the server
	 * agreed to: so Swoop's play channels go out in NeoForge's own register payload, on join.
	 ^/
	public static void registerPlayChannels(net.minecraft.client.multiplayer.ClientPacketListener connection) {
		java.util.Set<net.minecraft.resources.ResourceLocation> ids = new java.util.LinkedHashSet<>();
		for (String channel : com.swoopclient.mc.platform.Payloads.channels()) {
			ids.add(new net.minecraft.resources.ResourceLocation(channel));
		}
		connection.send(new net.minecraft.network.protocol.common.ServerboundCustomPayloadPacket(
				new net.neoforged.neoforge.network.payload.MinecraftRegisterPayload(ids)));
	}
	*///?}
}
