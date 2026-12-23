package com.swoopclient.mc.fabric;

import com.swoopclient.mc.SwoopMod;
import net.fabricmc.api.ClientModInitializer;

/** Swoop's Fabric entry point. (Forge: forge.) */
public final class SwoopEntrypoint implements ClientModInitializer {
	@Override
	public void onInitializeClient() {
		SwoopMod.init();
	}
}
