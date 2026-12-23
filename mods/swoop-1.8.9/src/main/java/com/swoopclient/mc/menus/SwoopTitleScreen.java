package com.swoopclient.mc.menus;

import com.swoopclient.mc.gui.*;

import com.swoopclient.common.Brand;
import com.swoopclient.common.UiTheme;
import com.swoopclient.common.menus.SwoopIn;
import com.swoopclient.common.menus.MenuGeometry;
import com.swoopclient.common.menus.MenuItem;
import com.swoopclient.common.menus.MenuLayout;
import com.swoopclient.common.menus.MenuPreset;
import com.swoopclient.common.menus.MenuScreen;
import com.swoopclient.common.motion.Motion;
import com.swoopclient.mc.SwoopMod;
import net.minecraft.client.gui.screen.ConfirmScreen;
import net.minecraft.client.gui.screen.Screen;
import net.minecraft.client.gui.screen.SettingsScreen;
import net.minecraft.client.gui.screen.multiplayer.MultiplayerScreen;
import net.minecraft.client.gui.screen.world.SelectWorldScreen;
import net.minecraft.client.gui.widget.ButtonWidget;

import java.util.ArrayList;
import java.util.List;

/**
 * Swoop's home screen, replacing the vanilla title screen. Its arrangement comes from the
 * player's menu layout (Swoop settings, "Menus"): a preset plus whatever they moved, hid or added.
 */
//? if <1.8 {
/*public class SwoopTitleScreen extends Screen implements net.minecraft.client.gui.widget.IdentifiableBooleanConsumer {
*///?} else {
public class SwoopTitleScreen extends Screen {
//?}
	private static final int SINGLEPLAYER = 0;
	private static final int MULTIPLAYER = 1;
	private static final int SWOOP = 2;
	private static final int OPTIONS = 3;
	private static final int QUIT = 4;
	private static final int MODS = 5;
	private static final int SHORTCUT = 1000;
	private static final int OFFER_CLASSIC = 100;

	// The entrance, played once per session when the game first reaches this screen: the bird
	// swooping in, then the wordmark, then the panel rising with its buttons one after another, then the
	// footer. Later visits rely on the screen-to-screen fade instead.
	private static boolean introPlayed;
	private static final int MARK_DELAY = 60;
	private static final int WORD_DELAY = 150;
	private static final int PANEL_DELAY = 230;
	private static final int BUTTONS_DELAY = 290;
	private static final int FOOTER_DELAY = 520;
	private static final int INTRO_LONG = 520;
	/** When the entrance started, or 0 for none. */
	private long intro;

	private final MenuView view = new MenuView(MenuScreen.TITLE);
	private MenuPreset shownPreset;
	/** When the preset last changed while open: the new panel, logo and cards fade in. */
	private long switchedAt;
	private int lastMouseX = -1;
	private int lastMouseY = -1;

	@Override
	public void init() {
		if (!introPlayed && !Motion.reduced()) {
			introPlayed = true;
			intro = Motion.nanos();
		}
		build(false);
	}

	/** (Re)create the buttons for the current layout; {@code glide} animates from the old places. */
	private void build(boolean glide) {
		if (glide) {
			view.remember();
		}
		buttons.clear();
		MenuPreset preset = Menus.preset(MenuScreen.TITLE);
		MenuLayout layout = Menus.layout(MenuScreen.TITLE);
		shownPreset = preset;
		List<MenuButton> made = new ArrayList<MenuButton>();
		int shortcuts = 0;
		MenuGeometry.Box zero = new MenuGeometry.Box(width / 2, height / 2, 1, MenuView.BUTTON_H);
		for (MenuItem item : layout.items()) {
			int id = item.isShortcut() ? SHORTCUT + shortcuts++ : idOf(item.id);
			if (id < 0) {
				continue;
			}
			made.add(new MenuButton(id, item, MenuView.label(item, true), zero, MenuGeometry.Style.CENTER));
		}
		view.layout(preset, layout, made, width, height, !glide);
		buttons.addAll(made);
		if (intro != 0) {
			int i = 0;
			for (MenuButton b : made) {
				if (b.visible) {
					b.reveal(intro, BUTTONS_DELAY + Motion.STAGGER * i++);
				}
			}
		}
	}

	private static int idOf(String item) {
		if ("singleplayer".equals(item)) {
			return SINGLEPLAYER;
		} else if ("multiplayer".equals(item)) {
			return MULTIPLAYER;
		} else if ("swoop".equals(item)) {
			return SWOOP;
		} else if ("options".equals(item)) {
			return OPTIONS;
		} else if ("quit".equals(item)) {
			return QUIT;
		} else if ("mods".equals(item)) {
			return MODS;
		}
		return -1;
	}

	/** Eased entrance progress for a part that starts {@code delay}ms in (1 when there's no entrance). */
	private float in(int delay, int duration) {
		return intro == 0 ? 1 : Motion.progress(intro, delay, duration);
	}

	@Override
	protected void buttonClicked(ButtonWidget button) {
		if (button instanceof MenuButton && ((MenuButton) button).item.isShortcut()) {
			Shortcuts.run(client, this, ((MenuButton) button).item);
			return;
		}
		switch (button.id) {
			case SINGLEPLAYER:
				client.setScreen(new SelectWorldScreen(this));
				break;
			case MULTIPLAYER:
				client.setScreen(new MultiplayerScreen(this));
				break;
			case SWOOP:
				client.setScreen(new SwoopSettingsScreen(this));
				break;
			case OPTIONS:
				client.setScreen(new SettingsScreen(this, client.options));
				break;
			case QUIT:
				client.scheduleStop();
				break;
			case MODS:
				openModList();
				break;
			default:
				break;
		}
	}

	/** Forge's mod list (the "Mods" button its own title menu has); only shown on Forge. */
	private void openModList() {
		try {
			Object screen = Class.forName(com.swoopclient.mc.core.Mc.FML + ".client.GuiModList")
					.getConstructor(net.minecraft.client.gui.screen.Screen.class).newInstance(this);
			client.setScreen((net.minecraft.client.gui.screen.Screen) screen);
		} catch (ReflectiveOperationException e) {
			com.swoopclient.mc.core.SwoopCore.LOGGER.warn("Couldn't open the mod list", e);
		}
	}

	/** Development: press the button for a layout item, as a click would. */
	public void debugActivate(String itemId) {
		for (ButtonWidget b : com.swoopclient.mc.core.Mc.buttons(buttons)) {
			if (b instanceof MenuButton && ((MenuButton) b).item.id.equals(itemId)) {
				buttonClicked(b);
				return;
			}
		}
	}

	@Override
	public void render(int mouseX, int mouseY, float delta) {
		// The layout changed elsewhere (settings, the editor): glide into the new arrangement.
		if (shownPreset != Menus.preset(MenuScreen.TITLE)) {
			build(true);
			switchedAt = Motion.reduced() ? 0 : Motion.nanos();
		}
		float swap = switchedAt == 0 ? 1 : Motion.progress(switchedAt, 60, Motion.MEDIUM);
		if (mouseX != lastMouseX || mouseY != lastMouseY) {
			if (lastMouseX != -1) {
				view.pointerMoved();
			}
			lastMouseX = mouseX;
			lastMouseY = mouseY;
		}
		view.background(this, width, height, mouseX, mouseY);
		if (intro != 0 && Motion.millisSince(intro) > BUTTONS_DELAY + Motion.STAGGER * 6 + Motion.MEDIUM + 200) {
			intro = 0; // finished: stop doing the arithmetic
		}
		view.panel(width, height, in(PANEL_DELAY, Motion.MEDIUM + 80) * swap, 12);
		float flight = intro == 0 ? 1 : SwoopIn.progress(Motion.millisSince(intro) - MARK_DELAY);
		view.logo(in(MARK_DELAY, INTRO_LONG) * swap, in(WORD_DELAY, INTRO_LONG) * swap, flight);
		view.cards(client, this, mouseX, mouseY, in(PANEL_DELAY + 60, Motion.MEDIUM) * swap);

		// Footer: the version.
		float footer = in(FOOTER_DELAY, Motion.MEDIUM);
		Draw.pushAlpha(footer);
		UiText.text(textRenderer, Brand.footer(com.swoopclient.mc.core.Platform.minecraftVersion()), 6, height - 13, Brand.TEXT_MUTED, false);
		Draw.popAlpha();

		super.render(mouseX, mouseY, delta);
		view.tileLabels(textRenderer);
	}

	@Override
	protected void mouseClicked(int mouseX, int mouseY, int button) {
		if (button == 0 && view.click(mouseX, mouseY)) {
			return;
		}
		super.mouseClicked(mouseX, mouseY, button);
	}

	/**
	 * Once only: if a resource pack restyles the vanilla GUI, offer the Classic theme so the
	 * player sees their pack's menus.
	 */
	@Override
	public void tick() {
		if (SwoopMod.config() == null || SwoopMod.config().classicOffered() || !Theme.guiPackEnabled(client)) {
			return;
		}
		SwoopMod.config().setClassicOffered(true);
		SwoopMod.saveConfig();
		client.setScreen(new ConfirmScreen(this,
				"Use your resource pack's menus?",
				"A resource pack you use changes Minecraft's menus. Switch Swoop to the Minecraft style to see them? You can change it any time in Swoop's Preferences.",
				"Use Minecraft style", "Keep Swoop", OFFER_CLASSIC));
	}

	@Override
	public void confirmResult(boolean yes, int id) {
		if (id == OFFER_CLASSIC && yes) {
			Theme.set(UiTheme.CLASSIC);
			client.setScreen(null); // rebuilt as the vanilla title screen
			return;
		}
		client.setScreen(this);
	}

	@Override
	public void removed() {
		view.remember();
	}

	@Override
	public boolean shouldPauseGame() {
		return false;
	}

	@Override
	protected void keyPressed(char character, int code) {
		// The title screen has nothing to close; arrows, Tab and Enter move around the buttons.
		MenuButton press = view.key(code);
		if (press != null) {
			press.playDownSound(client.getSoundManager());
			buttonClicked(press);
		}
	}
}
