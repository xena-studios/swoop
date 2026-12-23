package com.swoopclient.mc.loader;

import com.swoopclient.mc.SwoopMod;
import net.fabricmc.api.ClientModInitializer;

/** Fabric entrypoint for the full Swoop mod (fabric.mod.json, "client"); the HUD is drawn by HudMixin. */
public final class SwoopFabric implements ClientModInitializer {
	@Override
	public void onInitializeClient() {
		SwoopMod.init();
	}
}
