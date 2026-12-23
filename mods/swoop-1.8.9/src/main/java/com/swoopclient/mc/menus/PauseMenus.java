package com.swoopclient.mc.menus;

import com.swoopclient.common.menus.MenuGeometry;
import com.swoopclient.common.menus.MenuItem;
import com.swoopclient.common.menus.MenuLayout;
import com.swoopclient.common.menus.MenuScreen;
import com.swoopclient.common.motion.Motion;
import net.minecraft.client.MinecraftClient;
import net.minecraft.client.gui.widget.ButtonWidget;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

/**
 * The pause menu in the Swoop theme. Vanilla builds its buttons; they're swapped for Swoop's,
 * keeping vanilla's ids, labels and enabled states, so vanilla's own code still runs every action
 * (disconnecting, opening to LAN). Buttons other mods add are kept and laid out at the end.
 */
public final class PauseMenus {
	/** Swoop's own pause-menu button, added by GameMenuScreenMixin. */
	public static final int SWOOP_BUTTON = 0x414D4252;
	private static final int SHORTCUT = 0x4D4E0000;
	private static final Map<Integer, String> VANILLA = new HashMap<Integer, String>();

	static {
		VANILLA.put(4, "resume");
		VANILLA.put(5, "achievements");
		VANILLA.put(6, "stats");
		VANILLA.put(0, "options");
		VANILLA.put(7, "lan");
		VANILLA.put(SWOOP_BUTTON, "swoop");
		VANILLA.put(1, "disconnect");
	}

	private PauseMenus() {
	}

	/**
	 * After vanilla's init: replace its buttons with Swoop's, laid out by the player's pause-menu
	 * layout. Returns the view that draws the menu.
	 */
	public static MenuView install(MinecraftClient client, List<ButtonWidget> buttons, int width, int height) {
		MenuView view = new MenuView(MenuScreen.PAUSE);
		MenuLayout saved = Menus.layout(MenuScreen.PAUSE);
		// Joining a server or opening a world from inside one isn't offered.
		Set<String> skip = new HashSet<String>();
		for (MenuItem i : saved.items()) {
			if (i.isShortcut() && !Shortcuts.usableInWorld(i)) {
				skip.add(i.id);
			}
		}
		List<MenuItem> extras = new ArrayList<MenuItem>();
		for (ButtonWidget b : buttons) {
			if (!VANILLA.containsKey(b.id)) {
				extras.add(MenuItem.builtin("btn-" + b.id, false, false, "dot"));
			}
		}
		MenuLayout layout = saved.without(skip).plus(extras);
		long start = Motion.reduced() ? 0 : Motion.nanos();
		MenuGeometry.Box zero = new MenuGeometry.Box(width / 2, height / 2, 1, MenuView.BUTTON_H);
		List<MenuButton> made = new ArrayList<MenuButton>();
		for (ButtonWidget b : buttons) {
			String id = VANILLA.containsKey(b.id) ? VANILLA.get(b.id) : "btn-" + b.id;
			MenuItem item = layout.get(id);
			if (item == null) {
				continue;
			}
			// Swoop's buttons drop vanilla's trailing "..." ("Options..."), like the title screen.
			MenuButton m = new MenuButton(b.id, item, b.message.replace("...", ""), zero, MenuGeometry.Style.CENTER);
			m.active = b.active;
			made.add(m);
		}
		int n = 0;
		for (MenuItem i : layout.items()) {
			if (i.isShortcut()) {
				made.add(new MenuButton(SHORTCUT + n++, i, i.label, zero, MenuGeometry.Style.CENTER));
			}
		}
		view.layout(Menus.preset(MenuScreen.PAUSE), layout, made, width, height, true);
		buttons.clear();
		buttons.addAll(made);
		if (start != 0) {
			int k = 0;
			for (MenuButton m : made) {
				if (m.visible) {
					m.reveal(start, 40 + 25 * k++);
				}
			}
		}
		return view;
	}
}
