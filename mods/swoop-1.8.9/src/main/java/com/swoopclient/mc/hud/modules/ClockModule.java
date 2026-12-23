package com.swoopclient.mc.hud.modules;

import com.swoopclient.common.hud.ClockText;
import com.swoopclient.common.settings.BoolSetting;
import com.swoopclient.common.settings.EnumSetting;
import com.swoopclient.mc.hud.TextHudModule;
import net.minecraft.client.MinecraftClient;

public final class ClockModule extends TextHudModule {
	private final EnumSetting hours;
	private final BoolSetting seconds;

	public ClockModule() {
		super("clock", "Clock", false, 1, 0);
		describe("Your computer's time.");
		notServerBlockable();
		hours = add(new EnumSetting("hours", "Hours", "24h", new String[] {"24h", "12h"}, new String[] {"24-hour", "12-hour"}));
		seconds = add(new BoolSetting("seconds", "Show seconds", false));
	}

	private final ClockText text = new ClockText();

	@Override
	protected String value(MinecraftClient client, boolean preview) {
		return text.get(System.currentTimeMillis(), hours.is("12h"), seconds.isOn());
	}

	@Override
	protected String unit() {
		return "";
	}
}
