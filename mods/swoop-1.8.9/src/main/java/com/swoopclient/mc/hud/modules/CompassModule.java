package com.swoopclient.mc.hud.modules;

import com.swoopclient.common.Brand;
import com.swoopclient.common.hud.CompassStrip;
import com.swoopclient.mc.gui.Draw;
import com.swoopclient.mc.hud.HudModule;
import com.swoopclient.mc.hud.HudPainter;
import com.swoopclient.mc.hud.Style;
import com.swoopclient.mc.core.Mc;
import net.minecraft.client.MinecraftClient;
import net.minecraft.entity.Entity;

/** A strip of the horizon with the compass points, what you're facing in the middle. */
public final class CompassModule extends HudModule {
	/** Marks fade out over this many pixels at both ends. */
	private static final float FADE = 22;

	public CompassModule() {
		super("compass", "Compass", false, 0.5, 0.08);
		describe("The compass points across a strip, with the way you're facing in the middle.");
	}

	@Override
	public boolean hasContent(MinecraftClient client) {
		return client.player != null && !Mc.positionHidden(client);
	}

	@Override
	public int width(MinecraftClient client, boolean preview) {
		return CompassStrip.WIDTH + 2 * style().padX;
	}

	@Override
	public int height(MinecraftClient client, boolean preview) {
		Style s = style();
		return 10 + 2 * s.padY + s.edgeDepth();
	}

	@Override
	public void draw(MinecraftClient client, boolean preview) {
		Style s = style();
		HudPainter.panel(s, width(client, preview), height(client, preview) - s.edgeDepth());
		Entity camera = Mc.cameraEntity(client) != null ? Mc.cameraEntity(client) : client.player;
		float yaw = camera == null || Mc.positionHidden(client) ? 180 : camera.yaw;
		for (int mark = 0; mark < CompassStrip.MARKS; mark++) {
			float x = CompassStrip.x(mark, yaw);
			if (Float.isNaN(x)) {
				continue;
			}
			float shown = Math.min(1, Math.min(x, CompassStrip.WIDTH - x) / FADE);
			String name = CompassStrip.name(mark);
			int color = fade(name != null && name.length() == 1 ? s.valueColor(0) : s.panelLabel(), shown);
			if (color >>> 24 < 16) {
				continue; // the game draws nearly clear text solid
			}
			if (name != null) {
				HudPainter.text(client, s, name, s.padX + x - HudPainter.width(client, s, name) / 2f, s.padY + 2, color);
			} else {
				Draw.rect(s.padX + Math.round(x), s.padY + 4, 1, 4, color);
			}
		}
		int middle = s.padX + CompassStrip.WIDTH / 2;
		Draw.rect(middle - 1, 0, 3, 1, Brand.ACCENT);
		Draw.rect(middle, 1, 1, 1, Brand.ACCENT);
	}

	private static int fade(int argb, float by) {
		return Math.round((argb >>> 24) * Math.max(0, by)) << 24 | (argb & 0xFFFFFF);
	}
}
