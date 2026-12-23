package com.swoopclient.mc.hud.modules;

import com.swoopclient.common.hud.TextSlot;
import com.swoopclient.common.settings.NumberSetting;
import com.swoopclient.mc.hud.Combat;
import com.swoopclient.mc.hud.TextHudModule;
import net.minecraft.client.MinecraftClient;

import java.util.Locale;

public final class ReachModule extends TextHudModule {
	private final NumberSetting decimals;

	public ReachModule() {
		super("reach", "Reach", false, 0.5, 0.72);
		describe("How far away your last landed hit was. Display only.");
		decimals = add(new NumberSetting("decimals", "Decimals", 2, 1, 3, 1));
	}

	@Override
	protected String value(MinecraftClient client, boolean preview) {
		double r = Combat.lastReach(3000);
		if (r < 0) {
			if (!preview) {
				return "--";
			}
			r = 3.12;
		}
		int d = decimals.getInt();
		if (text.changed(Double.doubleToLongBits(r), d)) {
			text.set(String.format(Locale.ROOT, "%." + d + "f", r) + " blocks");
		}
		return text.get();
	}

	private final TextSlot text = new TextSlot();

	@Override
	protected String unit() {
		return "Reach";
	}
}
