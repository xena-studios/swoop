package com.swoopclient.mc.hud;

import com.swoopclient.mc.platform.Gfx;
import net.minecraft.client.Minecraft;

/**
 * A labelled value, e.g. "FPS 144", drawn in the element's style. Its size is worked out when
 * the value or the style changes, not every frame: {@link #value} should hand back the same
 * {@code String} while the value is the same (see {@link com.swoopclient.common.hud.TextSlot}).
 */
public abstract class TextHudModule extends HudModule {
	private final int[] size = new int[2];
	private String sizedValue;
	private String sizedUnit;
	private Style sizedStyle;
	private int sizedGen;

	protected TextHudModule(String id, String name, boolean enabledByDefault, double x, double y) {
		super(id, name, enabledByDefault, x, y);
	}

	/** The number or text, e.g. "144". */
	protected abstract String value(Minecraft client, boolean preview);

	/** The label, e.g. "FPS". Empty for none. */
	protected abstract String unit();

	private int[] size(Minecraft client, boolean preview) {
		Style s = style();
		String unit = unit();
		String value = value(client, preview);
		int gen = Gfx.fontGeneration();
		if (value != sizedValue || unit != sizedUnit || s != sizedStyle || gen != sizedGen) {
			HudPainter.measure(client, s, unit, value, size);
			sizedValue = value;
			sizedUnit = unit;
			sizedStyle = s;
			sizedGen = gen;
		}
		return size;
	}

	@Override
	public int width(Minecraft client, boolean preview) {
		return size(client, preview)[0];
	}

	@Override
	public int height(Minecraft client, boolean preview) {
		return size(client, preview)[1];
	}

	@Override
	public void draw(Minecraft client, boolean preview) {
		HudPainter.labeled(client, style(), unit(), value(client, preview));
	}
}
