package com.swoopclient.mc.hud;

import com.swoopclient.common.Category;
import com.swoopclient.common.Module;
import com.swoopclient.common.settings.NumberSetting;
import net.minecraft.client.Minecraft;

/**
 * A HUD element: something drawn on screen during play, placed and scaled in the HUD editor.
 * <p>
 * Position is saved as a fraction of the free space on each axis (0 = left/top edge, 1 =
 * right/bottom edge), so elements keep their place across window sizes and GUI scales.
 */
public abstract class HudModule extends Module {
	/** Gap kept between elements and the screen edge, in GUI pixels. */
	public static final int MARGIN = 2;

	public final NumberSetting x;
	public final NumberSetting y;
	public final NumberSetting scale;
	/** This element's own style, used when "Customise this element" is on. Added after its other settings. */
	private StyleSettings ownStyle;

	protected HudModule(String id, String name, boolean enabledByDefault, double defaultX, double defaultY) {
		super(id, name, Category.HUD, enabledByDefault);
		x = add(new NumberSetting("x", "X", defaultX, 0, 1, 0).<NumberSetting>hide());
		y = add(new NumberSetting("y", "Y", defaultY, 0, 1, 0).<NumberSetting>hide());
		scale = add(new NumberSetting("scale", "Size", 1, 0.5, 2, 0.05).suffix("x"));
	}

	/** Called once the element's own settings are added, so the style options list last. */
	void initStyle() {
		if (ownStyle == null) {
			ownStyle = new StyleSettings(this, true);
		}
	}

	public StyleSettings ownStyle() {
		return ownStyle;
	}

	private Style style;

	/** The style to draw with this frame (the same object until a style setting changes). */
	public Style style() {
		style = Style.of(style, ownStyle, Hud.STYLE.settings);
		return style;
	}

	/** Unscaled size of the element as it would draw right now (or as its preview). */
	public abstract int width(Minecraft client, boolean preview);

	public abstract int height(Minecraft client, boolean preview);

	/** Draw at (0, 0), unscaled; the caller has translated and scaled. */
	public abstract void draw(Minecraft client, boolean preview);

	/** Whether there is anything to show in play (e.g. potions with no effects: no). */
	public boolean hasContent(Minecraft client) {
		return true;
	}

	// ---- layout, in GUI pixels ----

	public float scaledWidth(Minecraft client, boolean preview) {
		return width(client, preview) * scale.getFloat();
	}

	public float scaledHeight(Minecraft client, boolean preview) {
		return height(client, preview) * scale.getFloat();
	}

	public float left(Minecraft client, int screenWidth, boolean preview) {
		float free = screenWidth - 2 * MARGIN - scaledWidth(client, preview);
		return MARGIN + (float) x.get().doubleValue() * Math.max(0, free);
	}

	public float top(Minecraft client, int screenHeight, boolean preview) {
		float free = screenHeight - 2 * MARGIN - scaledHeight(client, preview);
		return MARGIN + (float) y.get().doubleValue() * Math.max(0, free);
	}

	/** Move so the element's top-left corner is at (left, top). */
	public void moveTo(Minecraft client, int screenWidth, int screenHeight, float left, float top) {
		float freeX = screenWidth - 2 * MARGIN - scaledWidth(client, true);
		float freeY = screenHeight - 2 * MARGIN - scaledHeight(client, true);
		x.set(freeX <= 0 ? 0 : (double) clamp01((left - MARGIN) / freeX));
		y.set(freeY <= 0 ? 0 : (double) clamp01((top - MARGIN) / freeY));
	}

	public void resetLayout() {
		x.reset();
		y.reset();
		scale.reset();
	}

	private static float clamp01(float f) {
		return Math.max(0, Math.min(1, f));
	}
}
