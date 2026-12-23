package com.swoopclient.mc.hud.modules;

import com.swoopclient.common.hud.TextSlot;
import com.swoopclient.mc.hud.TextHudModule;
import net.minecraft.client.Minecraft;
import net.minecraft.client.multiplayer.PlayerInfo;

public final class PingModule extends TextHudModule {
	public PingModule() {
		super("ping", "Ping", false, 1, 1);
		describe("Your latency to the server, as the server reports it.");
	}

	private final TextSlot text = new TextSlot();

	@Override
	protected String value(Minecraft client, boolean preview) {
		if (client.player == null || client.getConnection() == null) {
			return preview ? "42 ms" : "0 ms";
		}
		PlayerInfo me = client.getConnection().getPlayerInfo(client.player.getUUID());
		return text.of(me == null ? (preview ? 42 : 0) : me.getLatency(), " ms");
	}

	@Override
	protected String unit() {
		return "Ping";
	}
}
