package com.swoopclient.mc.tweaks;

import com.swoopclient.mc.hud.TextHudModule;
import net.minecraft.client.MinecraftClient;

/** HUD: "Sprinting (toggled)" while Toggle Sprint holds sprint or sneak for you. */
public final class SprintStatusModule extends TextHudModule {
	public SprintStatusModule() {
		// Left column, between Coordinates and Keystrokes: clear of the hotbar (which reaches the
		// bottom-left corner on narrow windows), the chat and the edit-mode bar.
		super("sprintstatus", "Toggle Sprint status", true, 0, 0.37);
		describe("Shows when Toggle Sprint is holding sprint or sneak for you.");
		notServerBlockable();
	}

	@Override
	public boolean hasContent(MinecraftClient client) {
		return Tweaks.status(client) != null;
	}

	@Override
	protected String value(MinecraftClient client, boolean preview) {
		String s = Tweaks.status(client);
		return s != null ? s : "Sprinting (toggled)";
	}

	@Override
	protected String unit() {
		return "";
	}
}
