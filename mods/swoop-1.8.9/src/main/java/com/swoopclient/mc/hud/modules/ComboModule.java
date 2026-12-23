package com.swoopclient.mc.hud.modules;

import com.swoopclient.common.hud.TextSlot;
import com.swoopclient.mc.hud.Combat;
import com.swoopclient.mc.hud.TextHudModule;
import net.minecraft.client.MinecraftClient;

public final class ComboModule extends TextHudModule {
	/** A combo ends this long after your last hit. */
	public static final int TIMEOUT_MS = 2000;

	public ComboModule() {
		super("combo", "Combo", false, 0.5, 0.62);
		describe("Hits in a row on the same target. Taking a hit resets it.");
	}

	@Override
	protected String value(MinecraftClient client, boolean preview) {
		int c = Combat.combo();
		return text.of(preview && c == 0 ? 3 : c);
	}

	private final TextSlot text = new TextSlot();

	@Override
	protected String unit() {
		return "Combo";
	}
}
