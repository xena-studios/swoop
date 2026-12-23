package com.swoopclient.mc.hud.modules;

import com.swoopclient.common.hud.TextSlot;
import com.swoopclient.mc.hud.TextHudModule;
import net.minecraft.client.MinecraftClient;
//? if >=1.8 {
import net.minecraft.client.network.PlayerListEntry;
//?}

public final class PingModule extends TextHudModule {
	public PingModule() {
		super("ping", "Ping", false, 1, 1);
		describe("Your latency to the server, as the server reports it.");
	}

	@Override
	protected String value(MinecraftClient client, boolean preview) {
		if (client.player == null || client.getNetworkHandler() == null) {
			return preview ? "42 ms" : "0 ms";
		}
		//? if <1.8 {
		/*String name = client.player.getGameProfile().getName();
		for (Object o : client.getNetworkHandler().field_7911) {
			net.minecraft.client.class_482 entry = (net.minecraft.client.class_482) o;
			if (entry.field_1679.equals(name)) {
				return text.of(entry.field_1680, " ms");
			}
		}
		return text.of(preview ? 42 : 0, " ms");
		*///?} else {
		PlayerListEntry me = client.getNetworkHandler().getPlayerListEntry(client.player.getUuid());
		return text.of(me == null ? (preview ? 42 : 0) : me.getLatency(), " ms");
		//?}
	}

	private final TextSlot text = new TextSlot();

	@Override
	protected String unit() {
		return "Ping";
	}
}
