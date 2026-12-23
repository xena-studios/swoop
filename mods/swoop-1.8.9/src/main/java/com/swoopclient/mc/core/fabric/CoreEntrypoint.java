package com.swoopclient.mc.core.fabric;

import com.swoopclient.mc.core.SwoopCore;
import net.fabricmc.api.ClientModInitializer;

/** Swoop Core's Fabric entry point. (Forge: core.forge.) */
public final class CoreEntrypoint implements ClientModInitializer {
	@Override
	public void onInitializeClient() {
		SwoopCore.init();
	}
}
