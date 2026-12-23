package com.swoopclient.mc.core.loader;

import com.swoopclient.mc.core.SwoopCore;
import net.fabricmc.api.ClientModInitializer;

/** Fabric entrypoint for Swoop Core (fabric.mod.json, "client"). */
public final class SwoopCoreFabric implements ClientModInitializer {
	@Override
	public void onInitializeClient() {
		SwoopCore.init();
	}
}
