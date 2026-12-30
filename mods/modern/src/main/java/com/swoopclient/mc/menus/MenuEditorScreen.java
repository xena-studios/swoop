package com.swoopclient.mc.menus;

import com.swoopclient.mc.gui.UiText;
import com.swoopclient.common.Brand;
import com.swoopclient.common.menus.MenuBackground;
import com.swoopclient.common.menus.MenuGeometry;
import com.swoopclient.common.menus.MenuItem;
import com.swoopclient.common.menus.MenuLayout;
import com.swoopclient.common.menus.MenuPreset;
import com.swoopclient.common.menus.MenuScreen;
import com.swoopclient.common.menus.Placement;
import com.swoopclient.common.menus.Snap;
import com.swoopclient.common.motion.Ease;
import com.swoopclient.common.motion.Motion;
import com.swoopclient.common.motion.Tween;
import com.swoopclient.mc.gui.Backdrop;
import com.swoopclient.mc.gui.BaseScreen;
import com.swoopclient.mc.gui.Draw;
import com.swoopclient.mc.gui.ScreenTransition;
import com.swoopclient.mc.platform.Mc;
import com.swoopclient.mc.platform.Sounds;
import com.swoopclient.mc.platform.Keys;
import net.minecraft.client.gui.screens.Screen;

import java.util.ArrayList;
import java.util.IdentityHashMap;
import java.util.List;
import java.util.Map;

/**
 * Edit a menu's layout on a live preview of the menu: drag buttons and the logo (they snap to the
 * screen's edges and centre and to each other; hold Shift to place freely), and use the panel on
 * the right to pick a preset, reorder, hide or add buttons, size the logo and panel, and pick a
 * background. Every change is saved for the menu's current preset. Buttons other mods add to the
 * menu are previewed (from the last time the menu opened) but stay where Swoop puts them.
 */
public class MenuEditorScreen extends BaseScreen {
	private static final int TOOLBAR_W = 160;
	private static final int SNAP = 4;
	private static final String LOGO = "logo";
	private static final int MODE_MAIN = 0;
	private static final int MODE_SERVERS = 1;
	private static final int MODE_WORLDS = 2;
	private static final Object[] PRESET_KEYS = new Object[MenuPreset.values().length];

	static {
		for (int i = 0; i < PRESET_KEYS.length; i++) {
			PRESET_KEYS[i] = new Object();
		}
	}

	private final MenuScreen screen;
	private final MenuView view;
	private final List<MenuSlot> preview = new ArrayList<MenuSlot>();
	private String selected;
	private String dragging;
	private float grabX;
	private float grabY;
	private float guideX = Float.NaN;
	private float guideY = Float.NaN;
	private float lastGuideX;
	private float lastGuideY;
	private final Tween guideXAlpha = new Tween(0);
	private final Tween guideYAlpha = new Tween(0);
	private boolean toolbarOpen = true;
	private final Tween toolbar = new Tween(1);
	private int mode = MODE_MAIN;
	private int toolbarScroll;
	private int toolbarContent;
	private boolean confirmReset;
	private final List<Hit> hits = new ArrayList<Hit>();
	private final Map<Object, Tween> hover = new IdentityHashMap<Object, Tween>();

	public MenuEditorScreen(Screen parent, MenuScreen screen) {
		super("Menu layout", parent);
		this.screen = screen;
		this.view = new MenuView(screen);
	}

	private MenuLayout layout() {
		return Menus.layout(screen);
	}

	private MenuPreset preset() {
		return Menus.preset(screen);
	}

	@Override
	protected void init() {
		rebuild(true);
	}

	/** Preview slots for every item (and other mods' buttons); with {@code jump} they start in place. */
	private void rebuild(boolean jump) {
		if (!jump) {
			view.remember();
		}
		MenuLayout shown = MenuRestyle.withExtras(layout(), MenuRestyle.lastExtras(screen), screen);
		preview.clear();
		MenuGeometry.Box zero = new MenuGeometry.Box(width / 2, height / 2, 1, MenuView.BUTTON_H);
		for (MenuItem item : shown.items()) {
			preview.add(new MenuSlot(item, MenuView.label(item), zero));
		}
		view.layout(preset(), shown, preview, width, height, jump);
	}

	/** Lay the preview out again after a change, gliding to the new places, and save. */
	private void changed() {
		rebuild(false);
		Menus.save();
	}

	@Override
	public void removed() {
		Menus.save();
	}

	// ------------------------------------------------------------------ drawing

	@Override
	protected void drawBackground() {
		if (screen == MenuScreen.PAUSE && client.level == null) {
			// No world behind it right now: show the pause menu over the backdrop, dimmed.
			Backdrop.render(width, height, (int) Mc.mouseX(), (int) Mc.mouseY());
			Draw.rect(0, 0, width, height, 0x66101010);
		} else if (!view.background(width, height, (int) Mc.mouseX(), (int) Mc.mouseY())) {
			vanillaBackground();
		}
	}

	@Override
	protected void renderScreen(int mouseX, int mouseY, float delta) {
		hits.clear();
		float tb = toolbar.toggle(toolbarOpen, Motion.MEDIUM).get();
		int tbX = width - Math.round(TOOLBAR_W * tb);
		boolean overToolbar = tb > 0.05f && mouseX >= tbX;

		view.panel(1, 0);
		view.logo(1, 1);
		view.cards(this, -1000, -1000, 1);
		int pmx = overToolbar || dragging != null ? -1000 : mouseX;
		int pmy = overToolbar || dragging != null ? -1000 : mouseY;
		for (MenuSlot s : preview) {
			s.step();
			boolean hov = s.visible && s.box().contains(pmx, pmy);
			s.draw(hov, false, false);
		}
		view.tileLabels();

		// Outlines: every element faintly, the hovered one brighter, the selected one in swoop.
		String under = overToolbar ? null : elementAt(mouseX, mouseY);
		for (MenuSlot s : preview) {
			if (s.visible) {
				outline(s.box(), s.item.id.equals(selected) ? Brand.ACCENT : s.item.id.equals(under) ? 0xA0FFFFFF : 0x30FFFFFF);
			}
		}
		MenuGeometry.Logo logo = view.result().logo;
		if (logo != null) {
			outline(logo.box, LOGO.equals(selected) ? Brand.ACCENT : LOGO.equals(under) ? 0xA0FFFFFF : 0x30FFFFFF);
		}
		guides();

		if (tb < 0.95f || width - TOOLBAR_W > 260) {
			UiText.text("Drag to move. Shift places freely. Arrows nudge. H hides. Tab shows the panel.", 6, height - 12, 0xB0FFFFFF, true);
		}
		if (tb > 0.01f) {
			toolbar(tbX, mouseX, mouseY);
		} else {
			button(width - 14, height / 2 - 14, 14, 28, "<", false, mouseX, mouseY, () -> toolbarOpen = true);
		}
	}

	private void guides() {
		if (!Float.isNaN(guideX)) {
			lastGuideX = guideX;
		}
		if (!Float.isNaN(guideY)) {
			lastGuideY = guideY;
		}
		float gx = guideXAlpha.animateTo(Float.isNaN(guideX) ? 0 : 1, Float.isNaN(guideX) ? Motion.SMALL : 90).get();
		float gy = guideYAlpha.animateTo(Float.isNaN(guideY) ? 0 : 1, Float.isNaN(guideY) ? Motion.SMALL : 90).get();
		if (gx > 0.01f) {
			Draw.rect(Math.round(lastGuideX), 0, 1, height, Brand.withAlpha(Brand.ACCENT, gx));
		}
		if (gy > 0.01f) {
			Draw.rect(0, Math.round(lastGuideY), width, 1, Brand.withAlpha(Brand.ACCENT, gy));
		}
	}

	private void toolbar(int x, int mx, int my) {
		Draw.rect(x, 0, TOOLBAR_W, height, 0xF2141414);
		Draw.rect(x, 0, 1, height, Brand.RULE);
		int pad = 8;
		int w = TOOLBAR_W - pad * 2;
		int left = x + pad;
		int y = 8 - toolbarScroll;
		int top = y;

		UiText.text("Menu layout", left, y + 2, Brand.TEXT, false);
		button(x + TOOLBAR_W - pad - 14, y, 14, 12, ">", false, mx, my, () -> toolbarOpen = false);
		y += 16;
		int half = (w - 4) / 2;
		for (final MenuScreen s : MenuScreen.values()) {
			int bx = left + (s == MenuScreen.TITLE ? 0 : half + 4);
			button(bx, y, half, 14, s == MenuScreen.TITLE ? "Title" : "Pause", s == screen, mx, my, () -> {
				if (s != screen) {
					switchScreen(s);
				}
			});
		}
		y += 20;

		if (mode == MODE_SERVERS || mode == MODE_WORLDS) {
			y = picker(left, y, w, mx, my);
		} else {
			y = presets(left, y, w, mx, my);
			y = items(left, y, w, mx, my);
			y = add(left, y, w, mx, my);
			y = logoAndPanel(left, y, w, mx, my);
			y = background(left, y, w, mx, my);
			y += 4;
			button(left, y, half, 16, confirmReset ? "Reset?" : "Reset", false, mx, my, () -> {
				if (!confirmReset) {
					confirmReset = true;
					return;
				}
				confirmReset = false;
				Menus.layouts().reset(screen, preset());
				selected = null;
				changed();
			});
			button(left + half + 4, y, half, 16, "Done", true, mx, my, this::close);
			y += 22;
		}
		toolbarContent = y - top + 8;
		int max = Math.max(0, toolbarContent - height);
		toolbarScroll = Math.max(0, Math.min(max, toolbarScroll));
	}

	private int presets(int left, int y, int w, int mx, int my) {
		y = heading("Layout", left, y);
		int gap = 4;
		int tw = (w - gap) / 2;
		int th = tw * 9 / 16;
		int i = 0;
		for (final MenuPreset p : MenuPreset.values()) {
			int tx = left + (i % 2) * (tw + gap);
			int ty = y + (i / 2) * (th + 14);
			boolean hov = mx >= tx && mx < tx + tw && my >= ty && my < ty + th + 12;
			float hv = tween(PRESET_KEYS[p.ordinal()]).toggle(hov, Motion.HOVER).get();
			MenuThumbs.draw(screen, p, tx + 2, ty + 2, tw - 4, th - 4, p == preset(), hv);
			int lw = UiText.width(p.label());
			UiText.text(p.label(), tx + (tw - lw) / 2f, ty + th + 2, p == preset() ? Brand.ACCENT : Ease.lerpColor(Brand.TEXT_MUTED, Brand.TEXT, hv), false);
			hits.add(new Hit(tx, ty, tw, th + 12, () -> {
				if (p != preset()) {
					Menus.setPreset(screen, p);
					selected = null;
					rebuild(false);
				}
			}));
			i++;
		}
		return y + ((MenuPreset.values().length + 1) / 2) * (th + 14) + 2;
	}

	private int items(int left, int y, int w, int mx, int my) {
		y = heading("Buttons", left, y);
		final MenuLayout layout = layout();
		// Other mods' buttons are listed where they're shown; moving or hiding one adopts them into
		// the saved layout (MenuLayout.adopt), so they keep their place from then on.
		final MenuLayout shown = MenuRestyle.withExtras(layout, MenuRestyle.lastExtras(screen), screen);
		List<MenuItem> items = shown.items();
		for (int i = 0; i < items.size(); i++) {
			final MenuItem shownItem = items.get(i);
			final MenuItem item = layout.get(shownItem.id) != null ? layout.get(shownItem.id) : shownItem;
			int h = 14;
			boolean sel = item.id.equals(selected);
			if (sel) {
				Draw.rounded(left - 2, y - 1, w + 4, h + 2, Brand.ACCENT_WASH);
			}
			String label = MenuView.label(item);
			int textColour = item.hidden ? Brand.withAlpha(Brand.TEXT_MUTED, 0.6f) : sel ? Brand.ACCENT_STRONG : Brand.TEXT;
			iconButton(left, y + 1, item.hidden ? "hidden" : "shown", mx, my, () -> {
				layout.adopt(shown);
				MenuItem it = layout.get(item.id);
				it.hidden = !it.hidden;
				changed();
			});
			UiText.text(MenuView.ellipsize(label, w - 58), left + 14, y + 3, textColour, false);
			hits.add(new Hit(left + 12, y, w - 56, h, () -> selected = item.id));
			int bx = left + w - 42;
			iconButton(bx, y + 1, "up", mx, my, () -> {
				layout.adopt(shown);
				if (layout.move(item.id, -1)) {
					changed();
				}
			});
			iconButton(bx + 14, y + 1, "down", mx, my, () -> {
				layout.adopt(shown);
				if (layout.move(item.id, 1)) {
					changed();
				}
			});
			if (item.isShortcut()) {
				iconButton(bx + 28, y + 1, "remove", mx, my, () -> {
					layout.remove(item.id);
					if (item.id.equals(selected)) {
						selected = null;
					}
					changed();
				});
			} else if (item.placement != null) {
				iconButton(bx + 28, y + 1, "unpin", mx, my, () -> {
					item.placement = null;
					changed();
				});
			}
			y += h + 2;
		}
		return y + 4;
	}

	private int add(int left, int y, int w, int mx, int my) {
		y = heading("Add a shortcut", left, y);
		int half = (w - 4) / 2;
		if (screen == MenuScreen.TITLE) {
			button(left, y, half, 14, "Server", false, mx, my, () -> {
				mode = MODE_SERVERS;
				toolbarScroll = 0;
			});
			button(left + half + 4, y, half, 14, "World", false, mx, my, () -> {
				mode = MODE_WORLDS;
				toolbarScroll = 0;
			});
			y += 18;
		}
		button(left, y, half, 14, "Settings", false, mx, my, () -> addShortcut(MenuItem.Kind.SWOOP_SETTINGS, "", "Swoop settings"));
		button(left + half + 4, y, half, 14, "Screenshots", false, mx, my, () -> addShortcut(MenuItem.Kind.SCREENSHOTS, "", "Screenshots"));
		return y + 22;
	}

	private void addShortcut(MenuItem.Kind kind, String arg, String label) {
		MenuItem item = layout().addShortcut(kind, arg, label);
		selected = item.id;
		mode = MODE_MAIN;
		changed();
	}

	private int picker(int left, int y, int w, int mx, int my) {
		boolean servers = mode == MODE_SERVERS;
		y = heading(servers ? "Pick a server" : "Pick a world", left, y);
		List<String[]> entries = servers ? Shortcuts.servers() : Shortcuts.worlds();
		if (entries.isEmpty()) {
			UiText.text(servers ? "No saved servers yet." : "No worlds yet.", left, y + 2, Brand.TEXT_MUTED, false);
			y += 14;
		}
		for (final String[] e : entries) {
			int h = 22;
			boolean hov = mx >= left && mx < left + w && my >= y && my < y + h;
			Draw.rounded(left, y, w, h, hov ? Brand.LIFT : Brand.MUTED);
			MenuIcons.draw(servers ? "server" : "world", left + 5, y + 7, 1, Brand.ACCENT);
			UiText.text(MenuView.ellipsize(e[0], w - 22), left + 18, y + 3, hov ? Brand.ACCENT_STRONG : Brand.TEXT, false);
			UiText.text(MenuView.ellipsize(e[1], w - 22), left + 18, y + 12, Brand.TEXT_MUTED, false);
			final boolean isServer = servers;
			hits.add(new Hit(left, y, w, h, () -> addShortcut(isServer ? MenuItem.Kind.JOIN_SERVER : MenuItem.Kind.OPEN_WORLD, e[1], e[0])));
			y += h + 3;
		}
		y += 4;
		button(left, y, w, 16, "Back", false, mx, my, () -> mode = MODE_MAIN);
		return y + 22;
	}

	private int logoAndPanel(int left, int y, int w, int mx, int my) {
		final MenuLayout layout = layout();
		y = heading("Logo", left, y);
		int third = (w - 8) / 3;
		button(left, y, third, 14, layout.logo ? "Shown" : "Hidden", layout.logo, mx, my, () -> {
			layout.logo = !layout.logo;
			changed();
		});
		button(left + third + 4, y, third, 14, "Smaller", false, mx, my, () -> {
			layout.setLogoStep(layout.logoStep - 1);
			changed();
		});
		button(left + 2 * (third + 4), y, third, 14, "Bigger", false, mx, my, () -> {
			layout.setLogoStep(layout.logoStep + 1);
			changed();
		});
		y += 20;
		if (preset() == MenuPreset.DOCK || preset() == MenuPreset.CLASSIC) {
			return y;
		}
		y = heading(preset() == MenuPreset.SIDEBAR ? "Column width" : "Panel width", left, y);
		button(left, y, third, 14, "Narrower", false, mx, my, () -> {
			layout.setPanelWidth(currentPanelWidth() - 16);
			changed();
		});
		button(left + third + 4, y, third, 14, "Wider", false, mx, my, () -> {
			layout.setPanelWidth(currentPanelWidth() + 16);
			changed();
		});
		button(left + 2 * (third + 4), y, third, 14, "Auto", layout.panelWidth == 0, mx, my, () -> {
			layout.setPanelWidth(0);
			changed();
		});
		return y + 20;
	}

	/** The width the panel or column has now (the preset's own when the player hasn't set one). */
	private int currentPanelWidth() {
		MenuLayout layout = layout();
		if (layout.panelWidth > 0) {
			return layout.panelWidth;
		}
		MenuGeometry.Result r = view.result();
		for (MenuGeometry.ButtonBox b : r.buttons) {
			if (b.style != MenuGeometry.Style.TILE) {
				return preset() == MenuPreset.CENTRED && r.panel != null ? r.panel.w : b.box.w;
			}
		}
		return 200;
	}

	private int background(int left, int y, int w, int mx, int my) {
		final MenuLayout layout = layout();
		y = heading("Background", left, y);
		button(left, y, w, 14, layout.background.label(), false, mx, my, () -> {
			layout.background = layout.background.next();
			if (layout.background == MenuBackground.IMAGE && layout.image.isEmpty()) {
				List<String> pics = MenuBackgrounds.pictures();
				layout.image = pics.isEmpty() ? "" : pics.get(0);
			}
			changed();
		});
		y += 18;
		if (layout.background == MenuBackground.SOLID) {
			int n = MenuLayout.SOLID_COLOURS.length;
			int sw = (w - (n - 1) * 3) / n;
			for (int i = 0; i < n; i++) {
				final int c = MenuLayout.SOLID_COLOURS[i];
				int sx = left + i * (sw + 3);
				Draw.rounded(sx - 1, y - 1, sw + 2, 14, c == layout.solidColour ? Brand.ACCENT : Brand.LIFT_STRONG);
				Draw.rect(sx + 1, y + 1, sw - 2, 10, c);
				hits.add(new Hit(sx, y, sw, 12, () -> {
					layout.solidColour = c;
					changed();
				}));
			}
			y += 18;
		} else if (layout.background == MenuBackground.IMAGE) {
			final List<String> pics = MenuBackgrounds.pictures();
			if (pics.isEmpty()) {
				UiText.text("Put pictures in", left, y + 1, Brand.TEXT_MUTED, false);
				UiText.text("config/swoop/backgrounds.", left, y + 10, Brand.TEXT_MUTED, false);
				y += 22;
			} else {
				button(left, y, w, 14, MenuView.ellipsize(layout.image, w - 10), false, mx, my, () -> {
					int at = pics.indexOf(layout.image);
					layout.image = pics.get((at + 1) % pics.size());
					changed();
				});
				y += 18;
			}
			button(left, y, w, 14, "Open the folder", false, mx, my, () -> Shortcuts.openFolder(MenuBackgrounds.folder()));
			y += 18;
		} else if (layout.background == MenuBackground.WORLD) {
			UiText.text(screen == MenuScreen.TITLE ? "The last world you played." : "The world, blurred.", left, y + 1, Brand.TEXT_MUTED, false);
			y += 12;
		}
		return y + 2;
	}

	// ------------------------------------------------------------------ small widgets

	private int heading(String text, int left, int y) {
		UiText.text(text, left, y + 2, Brand.TEXT_MUTED, false);
		return y + 13;
	}

	private void button(int x, int y, int w, int h, String label, boolean on, int mx, int my, Runnable action) {
		boolean hov = mx >= x && mx < x + w && my >= y && my < y + h;
		float hv = hov ? 1 : 0;
		int face = on ? (hov ? Brand.ACCENT_STRONG : Brand.ACCENT) : (hov ? Brand.LIFT : Brand.MUTED);
		int edge = on ? Brand.ACCENT_EDGE : Brand.EDGE;
		Draw.block(x, y, w, h, 2, face, edge);
		int tw = UiText.width(label);
		UiText.text(label, x + (w - tw) / 2f, y + (h - 2 - 7) / 2, on ? Brand.ON_ACCENT : Ease.lerpColor(Brand.TEXT, Brand.ACCENT_STRONG, hv * 0.6f), false);
		hits.add(new Hit(x, y, w, h, action));
	}

	/** A 12x12 icon button: shown/hidden eye, up, down, remove, unpin. */
	private void iconButton(int x, int y, String icon, int mx, int my, Runnable action) {
		boolean hov = mx >= x && mx < x + 12 && my >= y && my < y + 12;
		int c = hov ? Brand.ACCENT_STRONG : Brand.TEXT_MUTED;
		if (hov) {
			Draw.rounded(x - 1, y - 1, 14, 14, Brand.LIFT);
		}
		if ("shown".equals(icon) || "hidden".equals(icon)) {
			Draw.rect(x + 2, y + 4, 8, 1, c);
			Draw.rect(x + 1, y + 5, 10, 2, c);
			Draw.rect(x + 2, y + 7, 8, 1, c);
			Draw.rect(x + 5, y + 5, 2, 2, hov ? Brand.LIFT : Brand.SUNKEN);
			if ("hidden".equals(icon)) {
				for (int i = 0; i < 10; i++) {
					Draw.rect(x + 1 + i, y + 1 + i, 1, 1, Brand.ACCENT);
				}
			}
		} else if ("up".equals(icon)) {
			Draw.rect(x + 5, y + 3, 2, 1, c);
			Draw.rect(x + 4, y + 4, 4, 1, c);
			Draw.rect(x + 3, y + 5, 6, 1, c);
			Draw.rect(x + 5, y + 6, 2, 3, c);
		} else if ("down".equals(icon)) {
			Draw.rect(x + 5, y + 3, 2, 3, c);
			Draw.rect(x + 3, y + 6, 6, 1, c);
			Draw.rect(x + 4, y + 7, 4, 1, c);
			Draw.rect(x + 5, y + 8, 2, 1, c);
		} else if ("remove".equals(icon)) {
			for (int i = 0; i < 6; i++) {
				Draw.rect(x + 3 + i, y + 3 + i, 1, 1, c);
				Draw.rect(x + 8 - i, y + 3 + i, 1, 1, c);
			}
		} else if ("unpin".equals(icon)) {
			Draw.rect(x + 3, y + 5, 6, 1, c);
			Draw.rect(x + 4, y + 4, 1, 3, c);
			Draw.rect(x + 8, y + 5, 1, 4, c);
		}
		hits.add(new Hit(x - 1, y - 1, 14, 14, action));
	}

	private static void outline(MenuGeometry.Box b, int c) {
		Draw.rect(b.x - 1, b.y - 1, b.w + 2, 1, c);
		Draw.rect(b.x - 1, b.y + b.h, b.w + 2, 1, c);
		Draw.rect(b.x - 1, b.y, 1, b.h, c);
		Draw.rect(b.x + b.w, b.y, 1, b.h, c);
	}

	private Tween tween(Object key) {
		Tween t = hover.get(key);
		if (t == null) {
			t = new Tween(0);
			hover.put(key, t);
		}
		return t;
	}

	// ------------------------------------------------------------------ editing

	private void switchScreen(MenuScreen s) {
		Menus.save();
		MenuEditorScreen next = new MenuEditorScreen(parent, s);
		next.toolbarOpen = toolbarOpen;
		next.toolbar.snap(toolbarOpen ? 1 : 0);
		Mc.setScreen(next);
	}

	/** The element (item id, or "logo") under the pointer, topmost first. */
	private String elementAt(int mx, int my) {
		for (int i = preview.size() - 1; i >= 0; i--) {
			MenuSlot s = preview.get(i);
			if (s.visible && s.box().contains(mx, my)) {
				return s.item.id;
			}
		}
		MenuGeometry.Logo logo = view.result().logo;
		return logo != null && logo.box.contains(mx, my) ? LOGO : null;
	}

	private MenuGeometry.Box boxOf(String id) {
		if (LOGO.equals(id)) {
			MenuGeometry.Logo logo = view.result().logo;
			return logo == null ? null : logo.box;
		}
		MenuGeometry.ButtonBox b = view.result().find(id);
		return b == null ? null : b.box;
	}

	@Override
	protected void onClick(int mouseX, int mouseY, int button) {
		for (int i = hits.size() - 1; i >= 0; i--) {
			Hit h = hits.get(i);
			if (button == 0 && mouseX >= h.x && mouseX < h.x + h.w && mouseY >= h.y && mouseY < h.y + h.h) {
				Sounds.click();
				h.action.run();
				return;
			}
		}
		float tb = toolbar.get();
		if (tb > 0.05f && mouseX >= width - TOOLBAR_W * tb) {
			return;
		}
		String id = elementAt(mouseX, mouseY);
		// Other mods' buttons stay where Swoop puts them.
		if (id != null && !LOGO.equals(id) && layout().get(id) == null) {
			id = null;
		}
		selected = id;
		confirmReset = false;
		if (id != null && button == 0) {
			MenuGeometry.Box b = boxOf(id);
			if (b != null) {
				dragging = id;
				grabX = mouseX - b.x;
				grabY = mouseY - b.y;
			}
		}
	}

	@Override
	protected void onDrag(int mouseX, int mouseY, int button) {
		if (dragging == null || button != 0) {
			return;
		}
		dragTo(mouseX, mouseY, !Mc.shiftDown());
	}

	/** Move what's being dragged so its grab point is at (mx, my), snapping if asked. */
	private void dragTo(int mx, int my, boolean snap) {
		MenuGeometry.Box b = boxOf(dragging);
		if (b == null) {
			return;
		}
		float l = mx - grabX;
		float t = my - grabY;
		guideX = Float.NaN;
		guideY = Float.NaN;
		if (snap) {
			float[] sx = Snap.snap(l, b.w, lines(true), SNAP);
			l = sx[0];
			guideX = sx[1];
			float[] sy = Snap.snap(t, b.h, lines(false), SNAP);
			t = sy[0];
			guideY = sy[1];
		}
		Placement p = Placement.of(Math.round(l), Math.round(t), b.w, b.h, width, height);
		if (LOGO.equals(dragging)) {
			layout().logoAt = p;
		} else {
			MenuItem item = layout().get(dragging);
			if (item != null) {
				item.placement = p;
			}
		}
		rebuild(false);
	}

	/** Snap lines: the screen's edges (with a margin) and centre, and every other element's edges and centre. */
	private List<Float> lines(boolean horizontal) {
		int span = horizontal ? width : height;
		List<Float> out = new ArrayList<Float>();
		out.add(6f);
		out.add(span - 6f);
		out.add(span / 2f);
		List<MenuGeometry.Box> others = new ArrayList<MenuGeometry.Box>();
		for (MenuGeometry.ButtonBox bb : view.result().buttons) {
			if (!bb.item.id.equals(dragging)) {
				others.add(bb.box);
			}
		}
		MenuGeometry.Logo logo = view.result().logo;
		if (logo != null && !LOGO.equals(dragging)) {
			others.add(logo.box);
		}
		for (MenuGeometry.Box o : others) {
			float s = horizontal ? o.x : o.y;
			float z = horizontal ? o.w : o.h;
			out.add(s);
			out.add(s + z);
			out.add(s + z / 2);
			out.add(s + z + MenuGeometry.GAP);
			out.add(s - MenuGeometry.GAP);
		}
		return out;
	}

	@Override
	protected void onRelease(int mouseX, int mouseY, int button) {
		if (dragging != null) {
			dragging = null;
			guideX = Float.NaN;
			guideY = Float.NaN;
			Menus.save();
		}
	}

	@Override
	protected void onScroll(int mouseX, int mouseY, double dir) {
		if (mouseX >= width - TOOLBAR_W * toolbar.get()) {
			toolbarScroll -= (int) Math.signum(dir) * 20;
		}
	}

	@Override
	protected boolean onKey(int key) {
		if (key == Keys.ESCAPE) {
			if (mode != MODE_MAIN) {
				mode = MODE_MAIN;
				return true;
			}
			close();
			return true;
		}
		if (key == Keys.TAB) {
			toolbarOpen = !toolbarOpen;
			return true;
		}
		if (selected == null) {
			return false;
		}
		int dx = key == Keys.LEFT ? -1 : key == Keys.RIGHT ? 1 : 0;
		int dy = key == Keys.UP ? -1 : key == Keys.DOWN ? 1 : 0;
		if (dx != 0 || dy != 0) {
			MenuGeometry.Box b = boxOf(selected);
			if (b != null) {
				int step = Mc.shiftDown() ? 10 : 1;
				Placement p = Placement.of(b.x + dx * step, b.y + dy * step, b.w, b.h, width, height);
				if (LOGO.equals(selected)) {
					layout().logoAt = p;
				} else if (layout().get(selected) != null) {
					layout().get(selected).placement = p;
				}
				changed();
			}
			return true;
		} else if (key == Keys.H || key == Keys.DELETE || key == Keys.BACKSPACE) {
			if (LOGO.equals(selected)) {
				layout().logo = !layout().logo;
			} else {
				MenuItem item = layout().get(selected);
				if (item != null) {
					item.hidden = !item.hidden;
				}
			}
			changed();
			return true;
		}
		return false;
	}

	private void close() {
		Menus.save();
		ScreenTransition.markBack();
		Mc.setScreen(parent);
	}

	@Override
	public boolean shouldCloseOnEsc() {
		return false; // Escape is handled above (back out of a picker first)
	}

	// ------------------------------------------------------------------ development

	/** Development: press at (x, y) as a click would. */
	public void debugPress(int x, int y) {
		onClick(x, y, 0);
	}

	/** Development: drag to (x, y) with snapping. */
	public void debugDrag(int x, int y) {
		onDrag(x, y, 0);
	}

	public void debugRelease(int x, int y) {
		onRelease(x, y, 0);
	}

	/** Development: the box of an element (item id or "logo") on screen now. */
	public MenuGeometry.Box debugBox(String id) {
		if (LOGO.equals(id)) {
			return boxOf(id);
		}
		for (MenuSlot s : preview) {
			if (s.item.id.equals(id)) {
				return s.box();
			}
		}
		return null;
	}

	public void debugPanel(boolean open) {
		toolbarOpen = open;
	}

	/** A clickable area from the last frame. */
	private static final class Hit {
		final int x;
		final int y;
		final int w;
		final int h;
		final Runnable action;

		Hit(int x, int y, int w, int h, Runnable action) {
			this.x = x;
			this.y = y;
			this.w = w;
			this.h = h;
			this.action = action;
		}
	}
}
