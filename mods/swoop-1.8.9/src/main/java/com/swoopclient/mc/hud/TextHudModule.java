package com.swoopclient.mc.hud;

import net.minecraft.client.MinecraftClient;

/**
 * A labelled value, e.g. "FPS 144", drawn in the element's style. Its size is worked out when
 * the value, the style or the font changes, not every frame: {@link #value} should hand back the
 * same {@code String} while the value is the same (see {@link com.swoopclient.common.hud.TextSlot}).
 */
public abstract class TextHudModule extends HudModule {
	private final int[] size = new int[2];
	private String sizedValue;
	private String sizedUnit;
	private Style sizedStyle;
	private Object sizedFont;
	private boolean sizedUnicode;

	protected TextHudModule(String id, String name, boolean enabledByDefault, double x, double y) {
		super(id, name, enabledByDefault, x, y);
	}

	/** The number or text, e.g. "144". */
	protected abstract String value(MinecraftClient client, boolean preview);

	/** The label, e.g. "FPS". Empty for none. */
	protected abstract String unit();

	private int[] size(MinecraftClient client, boolean preview) {
		Style s = style();
		String unit = unit();
		String value = value(client, preview);
		boolean unicode = client.textRenderer.isUnicode();
		if (value != sizedValue || unit != sizedUnit || s != sizedStyle || client.textRenderer != sizedFont || unicode != sizedUnicode) {
			HudPainter.measure(client, s, unit, value, size);
			sizedValue = value;
			sizedUnit = unit;
			sizedStyle = s;
			sizedFont = client.textRenderer;
			sizedUnicode = unicode;
		}
		return size;
	}

	@Override
	public int width(MinecraftClient client, boolean preview) {
		return size(client, preview)[0];
	}

	@Override
	public int height(MinecraftClient client, boolean preview) {
		return size(client, preview)[1];
	}

	@Override
	public void draw(MinecraftClient client, boolean preview) {
		HudPainter.labeled(client, style(), unit(), value(client, preview));
	}
}
