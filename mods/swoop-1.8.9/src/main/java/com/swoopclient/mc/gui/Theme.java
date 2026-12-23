package com.swoopclient.mc.gui;

import com.swoopclient.common.UiTheme;
import com.swoopclient.mc.core.SwoopCore;
import com.swoopclient.mc.core.Features;
import net.minecraft.client.MinecraftClient;
import net.minecraft.client.gui.screen.Screen;
import net.minecraft.client.gui.screen.TitleScreen;
import net.minecraft.client.gui.widget.ButtonWidget;
import net.minecraft.client.resource.ResourcePackLoader;
import net.minecraft.util.Identifier;

/**
 * The one place that decides how Swoop's UI is drawn. Everything else asks here, so switching
 * between the Swoop and Classic themes never needs changes elsewhere.
 */
public final class Theme {
	/** The Swoop resource pack's file name in resourcepacks/ (installed by the full mod). */
	public static final String SWOOP_PACK = "Swoop.zip";

	/** The vanilla texture a GUI resource pack is sure to replace. */
	private static final Identifier WIDGETS = new Identifier("textures/gui/widgets.png");

	private Theme() {
	}

	public static UiTheme current() {
		return SwoopCore.config().theme();
	}

	/** Swoop's own screens (the Swoop or Pixel style), rather than Minecraft's. */
	public static boolean swoop() {
		return current().ownScreens();
	}

	/** The Swoop style: the launcher's typefaces and smooth panels (Pixel keeps the chunky look). */
	public static boolean smooth() {
		return current() == UiTheme.SWOOP;
	}

	public static void set(UiTheme theme) {
		SwoopCore.config().setTheme(theme);
		SwoopCore.saveConfig();
	}

	/** The home screen for the current theme. */
	public static Screen titleScreen() {
		Features f = SwoopCore.features();
		return swoop() && f != null ? f.swoopTitleScreen() : new TitleScreen();
	}

	/** Either title screen: vanilla's or the full mod's Swoop one. */
	public static boolean isTitleScreen(Screen screen) {
		Features f = SwoopCore.features();
		return screen instanceof TitleScreen || (f != null && f.isSwoopTitleScreen(screen));
	}

	/** A button: Swoop's chunky one, or the vanilla widget (drawn with the resource pack). */
	public static ButtonWidget button(int id, int x, int y, int width, String text, boolean primary) {
		if (swoop()) {
			return new SwoopButton(id, x, y, width, text, primary);
		}
		return new ButtonWidget(id, x, y, width, 20, text);
	}

	public static int buttonHeight() {
		return swoop() ? SwoopButton.HEIGHT : 20;
	}

	/** The screen background: Swoop's animated backdrop, or vanilla's (dirt, or the dimmed world). */
	public static void background(Screen screen, int width, int height) {
		background(screen, width, height, width / 2, height / 2);
	}

	/** As {@link #background(Screen, int, int)}, with the pointer for the backdrop's parallax. */
	public static void background(Screen screen, int width, int height, int mouseX, int mouseY) {
		if (swoop()) {
			Backdrop.render(width, height, mouseX, mouseY);
		} else {
			screen.renderBackground();
		}
	}

	/** True when an enabled resource pack restyles the vanilla GUI. */
	public static boolean guiPackEnabled(MinecraftClient client) {
		//? if <1.8.2 {
		/*try {
			for (Object o : client.getResourcePackLoader().getSelectedResourcePacks()) {
				net.minecraft.client.class_1659 entry = (net.minecraft.client.class_1659) o;
				// Swoop's own pack matches the Swoop theme, so it doesn't count.
				if (!SWOOP_PACK.equals(entry.method_5914()) && entry.method_5913().contains(WIDGETS)) {
					return true;
				}
			}
		} catch (Exception ignored) {
			// Never let a broken pack stop the menu from opening.
		}
		*///?} else {
		try {
			for (ResourcePackLoader.Entry entry : client.getResourcePackLoader().getSelectedResourcePacks()) {
				// Swoop's own pack matches the Swoop theme, so it doesn't count.
				if (!SWOOP_PACK.equals(entry.getName()) && entry.getResourcePack().contains(WIDGETS)) {
					return true;
				}
			}
		} catch (Exception ignored) {
			// Never let a broken pack stop the menu from opening.
		}
		//?}
		return false;
	}
}
