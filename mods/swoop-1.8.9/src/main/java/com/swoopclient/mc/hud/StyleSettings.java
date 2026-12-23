package com.swoopclient.mc.hud;

import com.google.gson.JsonElement;
import com.google.gson.JsonObject;
import com.google.gson.JsonPrimitive;
import com.swoopclient.common.Brand;
import com.swoopclient.common.Module;
import com.swoopclient.common.settings.BoolSetting;
import com.swoopclient.common.settings.ColorSetting;
import com.swoopclient.common.settings.EnumSetting;
import com.swoopclient.common.settings.NumberSetting;

import java.util.function.BooleanSupplier;
import java.util.function.Function;

/**
 * A HUD style choice and its few options. The HUD has one shared set ({@link Hud#STYLE}); each
 * element follows it until "Customise this element" is on, which shows its own set.
 * <p>
 * Configs saved with the older, longer list still load: the seven kinds become the nearest of
 * the four, a hidden label stays hidden, chroma and custom colours become the colour choice.
 */
public final class StyleSettings {
	/** Only on elements: "Customise this element", on when it has its own style instead of the HUD's. */
	public final BoolSetting custom;
	public final EnumSetting kind;
	public final BoolSetting showLabel;
	public final NumberSetting opacity;
	/** "theme", "chroma" or "custom" (then {@link #text}). */
	public final EnumSetting color;
	public final ColorSetting text;

	/** @param element true for an element's own settings (adds the customise switch) */
	public StyleSettings(Module m, boolean element) {
		custom = element ? m.add(new BoolSetting("style.custom", "Customise this element", false)
				.<BoolSetting>describe("Give it its own style instead of the HUD style.")
				// Saved before the switch was turned round: "Use HUD style" (style.shared), the opposite.
				.<BoolSetting>migrateFrom(new Function<JsonObject, JsonElement>() {
					@Override
					public JsonElement apply(JsonObject saved) {
						JsonElement e = saved.get("style.shared");
						return e != null && e.isJsonPrimitive() && e.getAsJsonPrimitive().isBoolean() ? new JsonPrimitive(!e.getAsBoolean()) : null;
					}
				})) : null;
		final BooleanSupplier own = element ? new BooleanSupplier() {
			@Override
			public boolean getAsBoolean() {
				return custom.isOn();
			}
		} : null;
		EnumSetting k = new EnumSetting("style.kind", "Style", "panel", StyleKind.ids(), StyleKind.labels());
		for (String old : new String[] {"swoop", "pill", "outline", "classic", "minimal", "bracket"}) {
			k.alias(old, StyleKind.migrated(old));
		}
		kind = shown(m.add(k), own);
		showLabel = shown(m.add(new BoolSetting("style.showLabel", "Show label", true)
				.<BoolSetting>migrateFrom(legacy("style.label", new Function<String, JsonElement>() {
					@Override
					public JsonElement apply(String v) {
						return new JsonPrimitive(!"hidden".equals(v));
					}
				}))), own);
		opacity = shown(m.add(new NumberSetting("style.opacity", "Background opacity", 100, 0, 100, 5).suffix("%")),
				and(own, new BooleanSupplier() {
					@Override
					public boolean getAsBoolean() {
						return StyleKind.of(kind.get()).hasBackground();
					}
				}));
		color = shown(m.add(new EnumSetting("style.color", "Colour", "theme",
				new String[] {"theme", "chroma", "custom"}, new String[] {"Accent", "Chroma", "Custom"})
				.<EnumSetting>migrateFrom(new Function<JsonObject, JsonElement>() {
					@Override
					public JsonElement apply(JsonObject saved) {
						if (isTrue(saved, "style.chroma")) {
							return new JsonPrimitive("chroma");
						}
						return isTrue(saved, "style.customColors") ? new JsonPrimitive("custom") : null;
					}
				})), own);
		text = shown(m.add(new ColorSetting("style.text", "Custom colour", Brand.TEXT, false)), and(own, new BooleanSupplier() {
			@Override
			public boolean getAsBoolean() {
				return color.is("custom");
			}
		}));
	}

	private static boolean isTrue(JsonObject saved, String key) {
		JsonElement e = saved.get(key);
		return e != null && e.isJsonPrimitive() && e.getAsJsonPrimitive().isBoolean() && e.getAsBoolean();
	}

	/** An old string setting {@code key}, turned into the new value by {@code map}. */
	private static Function<JsonObject, JsonElement> legacy(final String key, final Function<String, JsonElement> map) {
		return new Function<JsonObject, JsonElement>() {
			@Override
			public JsonElement apply(JsonObject saved) {
				JsonElement e = saved.get(key);
				return e != null && e.isJsonPrimitive() && e.getAsJsonPrimitive().isString() ? map.apply(e.getAsString()) : null;
			}
		};
	}

	private static <S extends com.swoopclient.common.settings.Setting<?>> S shown(S s, BooleanSupplier c) {
		if (c != null) {
			s.visibleWhen(c);
		}
		return s;
	}

	private static BooleanSupplier and(final BooleanSupplier a, final BooleanSupplier b) {
		if (a == null) {
			return b;
		}
		return new BooleanSupplier() {
			@Override
			public boolean getAsBoolean() {
				return a.getAsBoolean() && b.getAsBoolean();
			}
		};
	}

	/** Reset everything except the customise switch. */
	public void resetStyle() {
		kind.reset();
		showLabel.reset();
		opacity.reset();
		color.reset();
		text.reset();
	}

	/** Copy another set's choices (used by "Apply to all"). */
	public void copyFrom(StyleSettings o) {
		kind.set(o.kind.get());
		showLabel.set(o.showLabel.get());
		opacity.set(o.opacity.get());
		color.set(o.color.get());
		text.set(o.text.get());
	}
}
