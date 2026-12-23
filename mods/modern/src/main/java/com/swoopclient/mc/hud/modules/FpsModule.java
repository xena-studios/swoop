package com.swoopclient.mc.hud.modules;

import com.swoopclient.common.hud.TextSlot;
import com.swoopclient.mc.hud.TextHudModule;
import com.swoopclient.mc.platform.Mc;
import net.minecraft.client.Minecraft;

public final class FpsModule extends TextHudModule {
	public FpsModule() {
		super("fps", "FPS", true, 0, 0);
		describe("Frames per second.");
		notServerBlockable();
	}

	private final TextSlot text = new TextSlot();

	@Override
	protected String value(Minecraft client, boolean preview) {
		return text.of(Mc.fps());
	}

	@Override
	protected String unit() {
		return "FPS";
	}
}
