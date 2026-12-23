package com.swoopclient.mc.hud.modules;

import com.swoopclient.common.hud.TextSlot;
import com.swoopclient.common.settings.EnumSetting;
import com.swoopclient.mc.hud.Clicks;
import com.swoopclient.mc.hud.TextHudModule;
import net.minecraft.client.MinecraftClient;

public final class CpsModule extends TextHudModule {
	private final EnumSetting buttons;

	public CpsModule() {
		super("cps", "CPS", true, 0.5, 0);
		describe("Clicks per second.");
		buttons = add(new EnumSetting("buttons", "Buttons", "both",
				new String[] {"left", "both"}, new String[] {"Left only", "Left | Right"}));
	}

	@Override
	protected String value(MinecraftClient client, boolean preview) {
		int l = preview && Clicks.left() == 0 ? 12 : Clicks.left();
		int r = preview && Clicks.right() == 0 ? 4 : Clicks.right();
		boolean leftOnly = buttons.is("left");
		if (text.changed(l, leftOnly ? -1 : r)) {
			StringBuilder b = text.start().append(l);
			if (!leftOnly) {
				b.append(" | ").append(r);
			}
			text.done();
		}
		return text.get();
	}

	private final TextSlot text = new TextSlot();

	@Override
	protected String unit() {
		return "CPS";
	}
}
