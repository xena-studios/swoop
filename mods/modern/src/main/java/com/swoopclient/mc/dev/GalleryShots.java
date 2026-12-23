package com.swoopclient.mc.dev;

import com.swoopclient.common.UiTheme;
import com.swoopclient.mc.gui.SwoopSettingsScreen;
import com.swoopclient.mc.gui.Theme;
import com.swoopclient.mc.platform.Mc;
import com.swoopclient.mc.platform.Opts;
import net.minecraft.client.Minecraft;
import net.minecraft.client.gui.screens.Screen;
import net.minecraft.client.gui.screens.TitleScreen;

import java.util.ArrayList;
import java.util.List;
import java.util.function.Supplier;

/**
 * Dev builds only ({@code SWOOP_GALLERY}, or {@code SWOOP_MODERN_SHOTS=gallery}): in a
 * 1280x720 window at GUI scale 2 and then 3, the {@link GalleryScreen} in each interface style,
 * Preferences, the Mods grid and the title screen in the Swoop and Pixel styles, and vanilla's
 * Options and Video Settings as Swoop paints them. Puts the style and GUI scale back at the end.
 */
final class GalleryShots {
	private final List<Object[]> steps = new ArrayList<Object[]>();
	private int at;
	private int sub;
	private final int scaleBefore;

	GalleryShots() {
		scaleBefore = Opts.guiScale();
		for (final int scale : new int[] {2, 3}) {
			final String gui = "gui" + scale;
			step(null, UiTheme.SWOOP, () -> {
				resize(Mc.client(), 1280, 720, scale);
				return null;
			});
			for (final UiTheme style : UiTheme.values()) {
				step("gallery-" + style.id() + "-" + gui, style, GalleryScreen::new);
			}
			for (final UiTheme style : new UiTheme[] {UiTheme.SWOOP, UiTheme.PIXEL}) {
				step("preferences-" + style.id() + "-" + gui, style, () -> new SwoopSettingsScreen(null, SwoopSettingsScreen.Section.PREFERENCES));
				step("mods-" + style.id() + "-" + gui, style, () -> new SwoopSettingsScreen(null, SwoopSettingsScreen.Section.MODS));
				step("title-" + style.id() + "-" + gui, style, TitleScreen::new);
			}
			step("options-swoop-" + gui, UiTheme.SWOOP, () -> options(false));
			step("video-pixel-" + gui, UiTheme.PIXEL, () -> options(true));
		}
	}

	private void step(String shot, UiTheme style, Supplier<Screen> screen) {
		steps.add(new Object[] {shot, style, screen});
	}

	/** Vanilla's Options screen, or its Video Settings (sliders and cycle buttons). */
	private static Screen options(boolean video) {
		// Their package and constructors differ between versions: found by name, each
		// parameter filled from what it asks for (parent, the game, its options, false).
		Minecraft c = Mc.client();
		String name = video ? "VideoSettingsScreen" : "OptionsScreen";
		for (String pkg : new String[] {"net.minecraft.client.gui.screens.options.", "net.minecraft.client.gui.screens."}) {
			try {
				for (java.lang.reflect.Constructor<?> k : Class.forName(pkg + name).getConstructors()) {
					Class<?>[] types = k.getParameterTypes();
					Object[] args = new Object[types.length];
					for (int i = 0; i < types.length; i++) {
						args[i] = types[i] == boolean.class ? Boolean.FALSE : types[i].isInstance(c) ? c
								: types[i].isInstance(c.options) ? c.options : new TitleScreen();
					}
					return (Screen) k.newInstance(args);
				}
			} catch (ReflectiveOperationException | RuntimeException e) {
				// try the other package (only dev shots use this, and only by Mojang's names)
			}
		}
		return null;
	}

	private static void resize(Minecraft client, int w, int h, int scale) {
		Opts.setGuiScale(scale);
		//? if >=1.17 {
		Mc.window().setWindowed(w, h);
		//?}
		//? if >=26 {
		client.resizeGui();
		//?} else if >=1.14 {
		/*client.resizeDisplay();
		*///?}
	}

	/** "" to go on after a few ticks, "." on the next tick, a shot name to capture, null when done. */
	@SuppressWarnings("unchecked")
	String tick(Minecraft client) {
		if (at >= steps.size()) {
			Theme.set(UiTheme.SWOOP);
			resize(client, 854, 480, scaleBefore);
			return null;
		}
		Object[] s = steps.get(at);
		if (sub == 0) {
			Theme.set((UiTheme) s[1]);
			Screen next = ((Supplier<Screen>) s[2]).get();
			if (next != null) {
				Mc.setScreen(next);
			}
		}
		// Long enough for the entrances and the screen transition to finish.
		if (++sub < 30) {
			return ".";
		}
		sub = 0;
		at++;
		return s[0] == null ? "" : (String) s[0];
	}
}
