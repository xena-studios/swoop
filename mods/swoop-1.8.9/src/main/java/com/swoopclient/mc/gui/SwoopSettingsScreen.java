package com.swoopclient.mc.gui;

import com.swoopclient.mc.core.Mc;

import com.mojang.blaze3d.platform.GlStateManager;
import com.swoopclient.common.Brand;
import com.swoopclient.common.Category;
import com.swoopclient.common.Module;
import com.swoopclient.common.UiTheme;
import com.swoopclient.common.motion.Ease;
import com.swoopclient.common.motion.Motion;
import com.swoopclient.common.motion.Tween;
import com.swoopclient.common.settings.BoolSetting;
import com.swoopclient.common.settings.ColorSetting;
import com.swoopclient.common.settings.EnumSetting;
import com.swoopclient.common.settings.KeySetting;
import com.swoopclient.common.settings.NumberSetting;
import com.swoopclient.common.settings.Setting;
import com.swoopclient.mc.core.SwoopCore;
import com.swoopclient.mc.core.Features;
import com.swoopclient.mc.core.Profiles;
import com.swoopclient.mc.social.Social;
import com.swoopclient.common.profiles.Profile;
import com.swoopclient.common.profiles.ProfileStore;
import com.google.gson.JsonArray;
import com.google.gson.JsonElement;
import com.google.gson.JsonObject;
import net.minecraft.client.gui.screen.ConfirmScreen;
import net.minecraft.client.gui.screen.Screen;
import net.minecraft.client.gui.screen.TitleScreen;
import net.minecraft.client.gui.widget.TextFieldWidget;
import net.minecraft.client.option.GameOptions;
import net.minecraft.client.util.Window;
import org.lwjgl.input.Keyboard;
import org.lwjgl.input.Mouse;
import org.lwjgl.opengl.GL11;

import java.awt.Color;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.IdentityHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;

/**
 * Swoop's panel (Right Shift), in the spirit of Lunar's and OneConfig's: a sidebar of sections
 * (Mods, HUD, Profiles, Preferences), search across modules and their settings, category chips,
 * favourites pinned first, and a grid of module cards with pixel icons, switches and a way into
 * each module's own page (breadcrumb back). Settings are drawn from their types (switch, slider,
 * colour picker, option cycler, key capture). Modules a server blocked show a lock and why;
 * modules another mod provides say so. Over a world the game is blurred behind it. Drawn in the
 * Swoop or Classic theme; Classic uses the resource pack's vanilla widgets. Spec:
 * docs/rshift-menu.md.
 */
//? if <1.8 {
/*public class SwoopSettingsScreen extends Screen implements Blur.Wanted, net.minecraft.client.gui.widget.IdentifiableBooleanConsumer {
*///?} else {
public class SwoopSettingsScreen extends Screen implements Blur.Wanted {
//?}
	private static final int OFFER_PACK_OFF = 1001;
	private static final int SIDEBAR_W = 88;
	private static final int CONTROL_W = 112;

	/** The panel's sections, in the sidebar. */
	public enum Section {
		MODS("Mods"),
		HUD("HUD"),
		PROFILES("Profiles"),
		FRIENDS("Friends"),
		PREFERENCES("Preferences");

		private final String label;

		Section(String label) {
			this.label = label;
		}

		public String label() {
			return label;
		}
	}

	private final Screen parent;
	/** Scroll this module into view on the next frame. */
	private String focusId;
	private Section section = Section.MODS;
	/** Mods: the category chip picked, or null for all. */
	private Category chip;
	private final Set<String> favourites = loadFavourites();
	/** Keyboard focus among the cards drawn last frame (-1: none). */
	private int focusCard = -1;
	private final List<Module> cardOrder = new ArrayList<Module>();
	/** Profiles: the text field being edited ("name:<id>" or "servers:<id>"), or null. */
	private String editing;
	private TextFieldWidget editField;
	/** Profiles: the profile whose delete was clicked once (clicked again: deleted). */
	private String confirmDelete;
	private final Set<String> expanded = new HashSet<String>();
	private TextFieldWidget search;
	private int scroll;
	private int contentHeight;

	/** Areas clicked in the last frame, topmost last. */
	private final List<Hit> hits = new ArrayList<Hit>();
	/** Set while drawing the scrolling list: its controls only count where the list is visible. */
	private boolean drawingList;
	private NumberSetting draggingSlider;
	private int sliderX;
	private int sliderW;
	private ColorSetting openColor;
	/** What part of the colour picker is being dragged: 0 none, 1 shade square, 2 hue, 3 alpha. */
	private int pickerDrag;
	private int pickerX;
	private int pickerY;
	private float hue;
	private float sat;
	private float val;
	private KeySetting capturing;

	// Panel geometry, computed each frame.
	private int px;
	private int py;
	private int pw;
	private int ph;
	private int listX;
	private int listY;
	private int listW;
	private int listH;
	/** Top of the search box: under the header, or under the tab bar when tabs are on top. */
	private int searchY;
	/** Tabs-on-top layout when last laid out, to rebuild if the setting changes while open. */
	private boolean laidOutTop;
	/** Cards view: the module whose settings are shown on their own, or null. */
	private String peek;
	private final Tween topTabX = new Tween(Float.NaN);
	private final Tween topTabW = new Tween(0);
	private static final Object[][] THUMB_KEYS = new Object[com.swoopclient.common.menus.MenuScreen.values().length][com.swoopclient.common.menus.MenuPreset.values().length];
	static {
		for (Object[] row : THUMB_KEYS) {
			for (int i = 0; i < row.length; i++) {
				row[i] = new Object();
			}
		}
	}

	// Motion. Each animated part keeps its own tween, created the first time it's drawn and
	// started at its current state, so nothing animates just because the screen opened.
	private final long openedAt = Motion.nanos();
	private final Map<Object, Tween> openAnim = new IdentityHashMap<Object, Tween>();
	private final Map<Object, Tween> switchAnim = new IdentityHashMap<Object, Tween>();
	private final Map<Object, Tween> hoverAnim = new IdentityHashMap<Object, Tween>();
	private final Map<Object, Tween> controlHover = new IdentityHashMap<Object, Tween>();
	private final Map<Object, Tween> sliderAnim = new IdentityHashMap<Object, Tween>();
	private final Map<Object, Tween> pickerAnim = new IdentityHashMap<Object, Tween>();
	/** The accent highlight behind the active tab, gliding between tabs. */
	private final Tween tabIndicator = new Tween(Float.NaN);
	private final Tween scrollAnim = new Tween(0);
	private long tabChangedAt;
	/** How far the panel is still below its place while the screen opens (for clipping). */
	private float enterOffset;
	private int tabDirection;
	private String lastQuery = "";

	public SwoopSettingsScreen(Screen parent) {
		this.parent = parent;
	}

	/** Open on one section. */
	public SwoopSettingsScreen(Screen parent, Section section) {
		this(parent);
		this.section = section;
	}

	private static Tween anim(Map<Object, Tween> map, Object key, boolean initiallyOn) {
		Tween t = map.get(key);
		if (t == null) {
			t = new Tween(initiallyOn ? 1 : 0);
			map.put(key, t);
		}
		return t;
	}

	/** Open on one category: its section, and its chip under Mods. */
	public SwoopSettingsScreen(Screen parent, Category category) {
		this(parent);
		this.section = sectionFor(category);
		this.chip = section == Section.MODS ? category : null;
	}

	/** Open on one module's page. */
	public SwoopSettingsScreen(Screen parent, Module focus) {
		this(parent);
		this.section = focus.isAlwaysOn() && focus.category() != Category.HUD ? Section.PREFERENCES : sectionFor(focus.category());
		expanded.add(focus.id());
		peek = focus.id();
	}

	private static Section sectionFor(Category c) {
		return c == Category.HUD ? Section.HUD : c == Category.MENUS ? Section.PREFERENCES : Section.MODS;
	}

	private static Set<String> loadFavourites() {
		Set<String> out = new java.util.LinkedHashSet<String>();
		JsonObject panel = SwoopCore.config().section("panel");
		JsonElement f = panel == null ? null : panel.get("favourites");
		if (f != null && f.isJsonArray()) {
			for (JsonElement e : f.getAsJsonArray()) {
				if (e.isJsonPrimitive()) {
					out.add(e.getAsString());
				}
			}
		}
		return out;
	}

	private void toggleFavourite(Module m) {
		if (!favourites.remove(m.id())) {
			favourites.add(m.id());
		}
		JsonObject panel = SwoopCore.config().section("panel");
		panel = panel == null ? new JsonObject() : panel;
		JsonArray a = new JsonArray();
		for (String id : favourites) {
			a.add(new com.google.gson.JsonPrimitive(id));
		}
		panel.add("favourites", a);
		SwoopCore.config().putSection("panel", panel);
		SwoopCore.saveConfig();
	}

	private static boolean swoop() {
		return Theme.swoop();
	}

	private int controlH() {
		return swoop() ? 12 : ClassicUi.BUTTON_H;
	}

	@Override
	public void init() {
		Keyboard.enableRepeatEvents(true);
		String text = search == null ? "" : search.getText();
		layout();
		search = Mc.textField(0, textRenderer, listX + (swoop() ? 18 : 2), searchY + (swoop() ? 4 : 2),
				listW - (swoop() ? 24 : 4), swoop() ? 10 : 16);
		search.setHasBorder(!swoop());
		search.setMaxLength(40);
		search.setText(text);
		search.setFocused(true);
		search.setEditableColor(swoop() ? Brand.TEXT : 0xE0E0E0);
	}

	private void layout() {
		// With Swoop Core alone there's no HUD: those sections aren't shown.
		if (!shown(section)) {
			section = Section.PREFERENCES;
		}
		pw = Math.min(width - 16, 440);
		ph = Math.min(height - 16, 300);
		px = (width - pw) / 2;
		py = (height - ph) / 2;
		laidOutTop = features() != null && features().settingsTabsOnTop();
		if (laidOutTop) {
			listX = px + 8;
			listW = pw - 16;
			searchY = py + 32 + (swoop() ? 22 : 24);
		} else {
			listX = px + 8 + SIDEBAR_W + 8;
			listW = px + pw - 8 - listX;
			searchY = py + 32;
		}
		listY = searchY + (swoop() ? 18 : 20) + 6;
		listH = py + ph - 8 - listY;
	}

	@Override
	public void removed() {
		Keyboard.enableRepeatEvents(false);
		SwoopCore.saveConfig();
	}

	@Override
	public void tick() {
		if (search != null) {
			search.tick();
		}
		if (editField != null) {
			editField.tick();
		}
	}

	// ---------------------------------------------------------------- rendering

	@Override
	public void render(int mouseX, int mouseY, float delta) {
		if (laidOutTop != (features() != null && features().settingsTabsOnTop())) {
			init(); // the tabs moved (changed under Menus): put the search box back in step
		}
		layout();
		hits.clear();
		if (client.world != null && swoop()) {
			// Over a world: the game stays visible behind, blurred (Blur) and dimmed as it opens.
			float dim = Motion.progress(openedAt, 0, Motion.MEDIUM);
			Draw.rect(0, 0, width, height, Brand.withAlpha(0xFF000000, (Blur.active() ? 0.35f : 0.55f) * dim));
		} else {
			Theme.background(this, width, height, mouseX, mouseY);
		}
		// The panel rises into place as the screen opens.
		float enter = swoop() ? Motion.progress(openedAt, 0, Motion.MEDIUM + 40) : 1;
		boolean entering = enter < 1;
		enterOffset = entering ? (1 - enter) * 10 : 0;
		if (entering) {
			Draw.pushAlpha(enter);
			GlStateManager.pushMatrix();
			GlStateManager.translate(0, enterOffset, 0);
		}
		if (swoop()) {
			Draw.block(px, py, pw, ph, 3, Brand.RAISED, Brand.EDGE);
			SwoopMark.drawSmooth(px + 10, py + 8, 16, 0, Brand.TEXT);
			UiText.drawOrVanilla("Swoop", px + 32, py + 9, 13, UiText.Face.HEADING, Brand.TEXT);
			Draw.rect(px + 8, py + 28, pw - 16, 1, Brand.RULE);
		} else {
			Draw.rect(px, py, pw, ph, 0x90000000);
			UiText.text(textRenderer, "Swoop", px + 10, py + 11, 0xFFFFFF, true);
		}
		headerButtons(mouseX, mouseY);
		if (laidOutTop) {
			topTabs(mouseX, mouseY);
		} else {
			sidebar(mouseX, mouseY);
		}
		searchBox();
		list(mouseX, mouseY);
		super.render(mouseX, mouseY, delta);
		if (entering) {
			GlStateManager.popMatrix();
			Draw.popAlpha();
		}
	}

	private void headerButtons(int mx, int my) {
		int h = swoop() ? 16 : ClassicUi.BUTTON_H;
		int y = py + (swoop() ? 6 : 4);
		int x = px + pw - 8;
		// The HUD editor is the full Swoop mod's; with Swoop Core alone it's left out.
		final Features features = features();
		if (features != null) {
			String label = "Edit HUD";
			int ew = UiText.width(textRenderer, label) + 16;
			x -= ew;
			button(x, y, ew, h, label, !laidOutTop, mx, my, new Runnable() {
				@Override
				public void run() {
					features.openHudEditor(client.world != null && parent == null ? null : SwoopSettingsScreen.this);
				}
			});
			x -= 6;
		}
		if (laidOutTop) {
			// No sidebar to hold Done: it moves up here.
			int dw = UiText.width(textRenderer, "Done") + 20;
			x -= dw;
			if (x > px + 32 + UiText.width(textRenderer, "Swoop") + 8) {
				button(x, y, dw, h, "Done", true, mx, my, new Runnable() {
					@Override
					public void run() {
						close();
					}
				});
			}
		}
	}

	/** Sections shown: HUD and Mods only when there are such modules (not with Swoop Core alone). */
	private boolean shown(Section s) {
		if (s == Section.HUD) {
			return !SwoopCore.MODULES.in(Category.HUD).isEmpty();
		}
		if (s == Section.MODS) {
			return !modsIn(null).isEmpty();
		}
		return true;
	}

	private List<Section> sections() {
		List<Section> out = new ArrayList<Section>();
		for (Section s : Section.values()) {
			if (shown(s)) {
				out.add(s);
			}
		}
		return out;
	}

	/** Switch to a section while open (a friend toast clicked over the panel). */
	public void showSection(Section s) {
		go(s);
	}

	private void go(Section s) {
		if (s != section) {
			tabDirection = s.ordinal() > section.ordinal() ? 1 : -1;
			tabChangedAt = Motion.nanos();
		}
		section = s;
		chip = null;
		peek = null;
		focusCard = -1;
		stopEditing(false);
		scroll = 0;
		scrollAnim.snap(0);
		search.setText("");
	}

	/** Sections along the top: a highlight glides to the active one and stretches to its width. */
	private void topTabs(int mx, int my) {
		int x = px + 8;
		int y = py + 32;
		int h = swoop() ? 18 : ClassicUi.BUTTON_H;
		boolean searching = !query().isEmpty();
		List<Section> secs = sections();
		int gap = 3;
		int natural = 0;
		for (Section c : secs) {
			natural += UiText.width(textRenderer, c.label()) + 16;
		}
		natural += gap * (secs.size() - 1);
		int extra = (pw - 16 - natural) / Math.max(1, secs.size());
		int tx = x;
		float targetX = Float.NaN;
		float targetW = 0;
		int[] xs = new int[secs.size()];
		int[] ws = new int[secs.size()];
		for (int i = 0; i < secs.size(); i++) {
			Section c = secs.get(i);
			int w = Math.max(UiText.width(textRenderer, c.label()) + 8, UiText.width(textRenderer, c.label()) + 16 + extra);
			xs[i] = tx;
			ws[i] = w;
			if (c == section) {
				targetX = tx;
				targetW = w;
			}
			tx += w + gap;
		}
		if (swoop()) {
			if (Float.isNaN(topTabX.target()) && !Float.isNaN(targetX)) {
				topTabX.snap(targetX);
				topTabW.snap(targetW);
			} else if (!Float.isNaN(targetX)) {
				topTabX.animateTo(targetX, Motion.MEDIUM);
				topTabW.animateTo(targetW, Motion.MEDIUM);
			}
			Draw.rounded(x, y, pw - 16, h, Brand.SUNKEN);
			if (!searching && !Float.isNaN(targetX)) {
				Draw.rounded(Math.round(topTabX.get()), y, Math.round(topTabW.get()), h, Brand.ACCENT);
			}
		}
		for (int i = 0; i < secs.size(); i++) {
			final Section c = secs.get(i);
			boolean active = !searching && c == section;
			int cx = xs[i];
			int w = ws[i];
			int lw = UiText.width(textRenderer, c.label());
			if (swoop()) {
				boolean hov = in(mx, my, cx, y, w, h);
				Tween hv = anim(hoverAnim, c, false).toggle(hov && !active, Motion.HOVER);
				float under = active ? 1 - Math.min(1, Math.abs(topTabX.get() - cx) / Math.max(1f, w * 0.5f)) : 0;
				int color = under > 0.5f ? Brand.ON_ACCENT : Ease.lerpColor(Brand.TEXT_MUTED, Brand.TEXT, hv.get());
				UiText.text(textRenderer, c.label(), cx + (w - lw) / 2, y + 5, color, false);
			} else {
				ClassicUi.button(client, cx, y, w, c.label(), active ? 0 : in(mx, my, cx, y, w, h) ? 2 : 1);
			}
			hits.add(new Hit(cx, y, w, h, new Runnable() {
				@Override
				public void run() {
					go(c);
				}
			}));
		}
	}

	private void sidebar(int mx, int my) {
		int x = px + 8;
		int y = py + 34;
		int h = swoop() ? 18 : ClassicUi.BUTTON_H;
		boolean searching = !query().isEmpty();
		List<Section> secs = sections();
		if (swoop()) {
			// The highlight glides to the active section (and fades away while searching).
			int ty = y;
			float target = Float.NaN;
			for (Section c : secs) {
				if (c == section) {
					target = ty;
				}
				ty += h + 3;
			}
			if (Float.isNaN(tabIndicator.target()) && !Float.isNaN(target)) {
				tabIndicator.snap(target);
			} else if (!Float.isNaN(target)) {
				tabIndicator.animateTo(target, Motion.MEDIUM);
			}
			if (!searching && !Float.isNaN(target)) {
				Draw.rounded(x, Math.round(tabIndicator.get()), SIDEBAR_W, h, Brand.ACCENT);
			}
		}
		for (final Section c : secs) {
			boolean active = !searching && c == section;
			if (swoop()) {
				boolean hov = in(mx, my, x, y, SIDEBAR_W, h);
				Tween hv = anim(hoverAnim, c, false).toggle(hov && !active, Motion.HOVER);
				if (hv.get() > 0.01f) {
					Draw.rounded(x, y, SIDEBAR_W, h, Brand.withAlpha(Brand.MUTED, hv.get()));
				}
				tabLabel(c, x, y, Ease.lerpColor(Brand.TEXT_MUTED, Brand.TEXT, hv.get()), Brand.withAlpha(Brand.TEXT_MUTED, 0.6f));
			} else {
				ClassicUi.button(client, x, y, SIDEBAR_W, c.label(), active ? 0 : in(mx, my, x, y, SIDEBAR_W, h) ? 2 : 1);
			}
			hits.add(new Hit(x, y, SIDEBAR_W, h, new Runnable() {
				@Override
				public void run() {
					go(c);
				}
			}));
			y += h + 3;
		}
		if (swoop() && !searching && !Float.isNaN(tabIndicator.target())) {
			// Two-tone labels: inside the gliding highlight they're drawn dark, outside light,
			// split exactly at its edge, so every label stays readable while it moves.
			int iy = Math.round(tabIndicator.get());
			scissor(x, Math.round(iy + enterOffset), SIDEBAR_W, h);
			int ly = py + 34;
			for (Section c : secs) {
				tabLabel(c, x, ly, Brand.ON_ACCENT, Brand.withAlpha(Brand.ON_ACCENT, 0.6f));
				ly += h + 3;
			}
			GL11.glDisable(GL11.GL_SCISSOR_TEST);
		}
		// The active profile, one click from switching.
		Profile active = Profiles.cached().active();
		String pl = active == null ? "No profile" : active.name();
		int dh = swoop() ? SwoopButton.HEIGHT : ClassicUi.BUTTON_H;
		int profileY = py + ph - 8 - dh - 4 - 22;
		if (swoop()) {
			boolean hov = in(mx, my, x, profileY, SIDEBAR_W, 22);
			Draw.rounded(x, profileY, SIDEBAR_W, 22, hov ? 0xFF262626 : Brand.SUNKEN);
			UiText.text(textRenderer, "PROFILE", x + 6, profileY + 3, Brand.withAlpha(Brand.TEXT_MUTED, 0.7f), false);
			UiText.text(textRenderer, ellipsize(pl, SIDEBAR_W - 12), x + 6, profileY + 12, active == null ? Brand.TEXT_MUTED : Brand.ACCENT, false);
		} else {
			ClassicUi.button(client, x, profileY, SIDEBAR_W, ellipsize(pl, SIDEBAR_W - 8), in(mx, my, x, profileY, SIDEBAR_W, 20) ? 2 : 1);
		}
		hits.add(new Hit(x, profileY, SIDEBAR_W, 22, new Runnable() {
			@Override
			public void run() {
				go(Section.PROFILES);
			}
		}));
		button(x, py + ph - 8 - dh, SIDEBAR_W, dh, "Done", true, mx, my, new Runnable() {
			@Override
			public void run() {
				close();
			}
		});
	}

	private void searchBox() {
		int y = searchY;
		if (swoop()) {
			Draw.rounded(listX, y, listW, 18, Brand.SUNKEN);
			// A small pixel magnifier.
			Draw.rect(listX + 6, y + 5, 5, 1, Brand.TEXT_MUTED);
			Draw.rect(listX + 6, y + 9, 5, 1, Brand.TEXT_MUTED);
			Draw.rect(listX + 5, y + 6, 1, 3, Brand.TEXT_MUTED);
			Draw.rect(listX + 11, y + 6, 1, 3, Brand.TEXT_MUTED);
			Draw.rect(listX + 11, y + 10, 2, 2, Brand.TEXT_MUTED);
		}
		search.render();
		if (search.getText().isEmpty()) {
			UiText.text(textRenderer, "Search modules and settings", Mc.fieldX(search) + (swoop() ? 0 : 4), Mc.fieldY(search) + (swoop() ? 1 : 4),
					swoop() ? Brand.withAlpha(Brand.TEXT_MUTED, 0.7f) : 0x707070, false);
		}
	}

	private void tabLabel(Section c, int x, int y, int color, int countColor) {
		UiText.text(textRenderer, c.label(), x + 7, y + 5, color, false);
		int count = c == Section.MODS ? modsIn(null).size() : c == Section.HUD ? SwoopCore.MODULES.in(Category.HUD).size()
				: c == Section.PROFILES ? Profiles.cached().all().size() : c == Section.FRIENDS ? onlineFriends() : -1;
		if (count < 0) {
			return;
		}
		String n = Integer.toString(count);
		// The count only where it fits beside the name.
		if (UiText.width(textRenderer, c.label()) + UiText.width(textRenderer, n) + 20 <= SIDEBAR_W) {
			UiText.text(textRenderer, n, x + SIDEBAR_W - 7 - UiText.width(textRenderer, n), y + 5, countColor, false);
		}
	}

	private String query() {
		return search == null ? "" : search.getText().trim().toLowerCase(Locale.ROOT);
	}

	/** Mods: switchable modules outside HUD and Menus, in {@code category} (null: all). */
	private List<Module> modsIn(Category category) {
		List<Module> out = new ArrayList<Module>();
		for (Module m : SwoopCore.MODULES.all()) {
			if (!m.isAlwaysOn() && m.category() != Category.HUD && m.category() != Category.MENUS
					&& (category == null || m.category() == category)) {
				out.add(m);
			}
		}
		return out;
	}

	private List<Module> visibleModules() {
		String q = query();
		List<Module> out = new ArrayList<Module>();
		if (!q.isEmpty()) {
			for (Module m : SwoopCore.MODULES.all()) {
				if (matches(m, q)) {
					out.add(m);
				}
			}
			return out;
		}
		if (section == Section.MODS) {
			out = modsIn(chip);
		} else if (section == Section.HUD) {
			out = SwoopCore.MODULES.in(Category.HUD);
			out = new ArrayList<Module>(out);
		} else if (section == Section.PREFERENCES) {
			for (Module m : SwoopCore.MODULES.all()) {
				if ((m.isAlwaysOn() && m.category() != Category.HUD) || m.category() == Category.MENUS) {
					out.add(m);
				}
			}
		}
		// Favourites first, otherwise in registration order.
		List<Module> fav = new ArrayList<Module>();
		List<Module> rest = new ArrayList<Module>();
		for (Module m : out) {
			(favourites.contains(m.id()) ? fav : rest).add(m);
		}
		fav.addAll(rest);
		return fav;
	}

	private static boolean matches(Module m, String q) {
		if (fuzzy(m.name(), q) || m.description().toLowerCase(Locale.ROOT).contains(q) || m.id().contains(q)) {
			return true;
		}
		for (Setting<?> s : m.settings()) {
			if (s.isShown() && fuzzy(s.name(), q)) {
				return true;
			}
		}
		return false;
	}

	/** Substring, or every letter of {@code q} in order at word starts or in sequence ("tgs" finds Toggle Sprint). */
	private static boolean fuzzy(String text, String q) {
		String t = text.toLowerCase(Locale.ROOT);
		if (t.contains(q)) {
			return true;
		}
		if (q.length() < 2) {
			return false;
		}
		int j = 0;
		for (int i = 0; i < t.length() && j < q.length(); i++) {
			if (t.charAt(i) == q.charAt(j)) {
				j++;
			}
		}
		return j == q.length() && q.length() >= 3;
	}

	private void list(int mx, int my) {
		List<Module> modules = visibleModules();
		String q = query();
		boolean searching = !q.isEmpty();
		// Typing jumps straight to results: no sections sliding open on every key.
		boolean typed = !q.equals(lastQuery);
		lastQuery = q;
		int maxScroll = Math.max(0, contentHeight - listH);
		scroll = Math.max(0, Math.min(maxScroll, scroll));
		int shownScroll = Math.round(scrollAnim.animateTo(scroll, Motion.MEDIUM).get());

		scissor(listX, listY, listW, listH);
		drawingList = true;
		// A new tab's list slides in from the side it lies on, and fades up.
		float tabIn = swoop() && tabChangedAt != 0 ? Motion.progress(tabChangedAt, 0, Motion.MEDIUM) : 1;
		boolean sliding = tabIn < 1;
		if (sliding) {
			Draw.pushAlpha(tabIn);
			GlStateManager.pushMatrix();
			GlStateManager.translate(tabDirection * (1 - tabIn) * 12, 0, 0);
		}
		int y = listY - shownScroll;
		int start = y;
		boolean inList = in(mx, my, listX, listY, listW, listH);
		int listMy = inList ? my : -1000;
		if (section == Section.PREFERENCES && !searching && peek == null) {
			y = preferencesBlock(y, mx, listMy);
		}
		if (section == Section.PROFILES && !searching) {
			y = profilesPage(y, mx, listMy);
			modules = new ArrayList<Module>();
		}
		if (section == Section.FRIENDS && !searching) {
			y = friendsPage(y, mx, listMy);
			modules = new ArrayList<Module>();
		}
		if (section == Section.MODS && !searching && peek == null) {
			y = chipsRow(y, mx, listMy);
		}
		if (peek != null && !searching) {
			// Cards view, one module's settings on their own, with a way back.
			Module only = SwoopCore.MODULES.get(peek);
			modules = new ArrayList<Module>();
			if (only != null) {
				modules.add(only);
				expanded.add(only.id());
			}
			y = backRow(y, mx, inList ? my : -1000);
		}
		boolean cards = (features() == null || features().settingsAsCards()) && !searching && peek == null
				&& (section == Section.MODS || section == Section.HUD);
		cardOrder.clear();
		if (modules.isEmpty() && (searching || section != Section.PROFILES && section != Section.FRIENDS)) {
			UiText.text(textRenderer, searching ? "Nothing matches \"" + search.getText().trim() + "\"." : "No modules here yet.",
					listX + 8, y + 8, UiStyle.muted(), false);
			y += 24;
		}
		if (cards) {
			y = cardGrid(modules, y, mx, inList ? my : -1000);
			modules = new ArrayList<Module>();
		}
		for (Module m : modules) {
			if (m.id().equals(focusId)) {
				scroll += y - listY;
				scrollAnim.snap(scroll);
				focusId = null;
			}
			boolean open = expanded.contains(m.id()) || (searching && hasVisibleSettings(m));
			y = moduleRow(m, y, open, mx, inList ? my : -1000);
			// Settings slide open under their module: the section grows while its rows fade in.
			Tween oa = anim(openAnim, m, open);
			if (typed || searching) {
				oa.snap(open ? 1 : 0);
			} else {
				oa.toggle(open, Motion.MEDIUM);
			}
			float f = oa.get();
			if (f > 0.001f) {
				int top = y;
				int hitsBefore = hits.size();
				boolean partial = f < 0.999f;
				int[] full = sectionHeight(m);
				if (full[0] == 0) {
					// Never drawn yet: start from the rows' usual heights.
					int rows = 0;
					for (Setting<?> s : m.settings()) {
						if (s.isShown()) {
							rows++;
						}
					}
					full[0] = rows * (swoop() ? 20 : 22) + 4;
				}
				if (partial) {
					Draw.pushAlpha(f);
					clipInList(top, Math.round(full[0] * f));
				}
				for (Setting<?> s : m.settings()) {
					if (s.isShown()) {
						y = settingRow(m, s, y, mx, inList ? my : -1000);
					}
				}
				y += 4;
				full[0] = y - top;
				if (partial) {
					restoreListClip();
					Draw.popAlpha();
					// Half-open controls can't be clicked; the module row above still can.
					hits.subList(hitsBefore, hits.size()).clear();
					y = top + Math.round(full[0] * f);
				}
			}
			y += swoop() ? 4 : 2;
		}
		contentHeight = y - start;
		drawingList = false;
		if (sliding) {
			GlStateManager.popMatrix();
			Draw.popAlpha();
		}
		GL11.glDisable(GL11.GL_SCISSOR_TEST);

		// Scrollbar.
		if (contentHeight > listH) {
			int bar = Math.max(16, listH * listH / contentHeight);
			int by = listY + (listH - bar) * Math.min(shownScroll, contentHeight - listH) / Math.max(1, contentHeight - listH);
			Draw.rect(listX + listW - 2, listY, 2, listH, swoop() ? Brand.SUNKEN : 0x40000000);
			Draw.rect(listX + listW - 2, by, 2, bar, swoop() ? Brand.ACCENT : 0xFFC0C0C0);
		}
	}

	/** Preferences: the interface theme and (with the full mod) the menu layouts. */
	private int preferencesBlock(int y, int mx, int my) {
		int x = listX;
		int w = listW - 6;
		text("Style", x + 2, y, UiStyle.text());
		y += 12;
		// One card per style; picking one redraws this screen in it straight away.
		UiTheme[] styles = UiTheme.values();
		int gap = 6;
		int cw = (w - gap * (styles.length - 1)) / styles.length;
		// Descriptions wrap (up to three lines); every card is as tall as the longest needs.
		int lines = 1;
		for (UiTheme t : styles) {
			lines = Math.max(lines, wrap(t.description(), cw - 16, 3).size());
		}
		int h = 22 + lines * 10;
		for (int i = 0; i < styles.length; i++) {
			final UiTheme t = styles[i];
			int cx = x + i * (cw + gap);
			boolean on = t == Theme.current();
			boolean hov = in(mx, my, cx, y, cw, h);
			int nameColor;
			int descColor;
			if (swoop()) {
				float hv = anim(hoverAnim, t, false).toggle(hov && !on, Motion.HOVER).get();
				Draw.block(cx, y, cw, h, 2, on ? Brand.ACCENT : Ease.lerpColor(Brand.SUNKEN, Brand.MUTED, hv), on ? Brand.ACCENT_EDGE : Brand.EDGE);
				nameColor = on ? Brand.ON_ACCENT : Brand.TEXT;
				descColor = on ? Brand.withAlpha(Brand.ON_ACCENT, 0.75f) : Brand.TEXT_MUTED;
			} else {
				Draw.rect(cx, y, cw, h, on ? 0x80FFFFFF : hov ? 0x50000000 : 0x30000000);
				nameColor = on ? 0x202020 : 0xFFFFFF;
				descColor = on ? 0x404040 : 0xA0A0A0;
			}
			strong(t.label(), cx + 8, y + 6, nameColor);
			int ly = y + 18;
			for (String line : wrap(t.description(), cw - 16, 3)) {
				text(line, cx + 8, ly, descColor);
				ly += 10;
			}
			hits.add(new Hit(cx, y, cw, h, new Runnable() {
				@Override
				public void run() {
					switchTheme(t);
				}
			}));
		}
		y += h + 8;
		return menusBlock(y, mx, my);
	}

	/** Mods: a row of category chips; the picked one filters the grid. */
	private int chipsRow(int y, int mx, int my) {
		int x = listX;
		int h = 14;
		List<Category> cats = new ArrayList<Category>();
		cats.add(null);
		for (Category c : Category.values()) {
			if (!modsIn(c).isEmpty()) {
				cats.add(c);
			}
		}
		for (final Category c : cats) {
			String label = c == null ? "All" : c.label();
			int w = UiText.width(textRenderer, label) + 14;
			if (x + w > listX + listW - 6) {
				break;
			}
			boolean on = c == chip;
			boolean hov = in(mx, my, x, y, w, h);
			float hv = anim(hoverAnim, c == null ? (Object) "chip:all" : c, false).toggle(hov && !on, Motion.HOVER).get();
			UiStyle.tab(x, y, w, h, label, on, hv);
			hits.add(new Hit(x, y, w, h, new Runnable() {
				@Override
				public void run() {
					if (c != chip) {
						tabDirection = c == null || (chip != null && c.ordinal() < chip.ordinal()) ? -1 : 1;
						tabChangedAt = Motion.nanos();
					}
					chip = c;
					focusCard = -1;
					scroll = 0;
					scrollAnim.snap(0);
				}
			}));
			x += w + 4;
		}
		return y + h + 8;
	}

	/** Friends: the reply line's edit key, and what was typed in it. */
	private static final String REPLY = "reply";
	private String replyDraft = "";

	/** Friends online, for the sidebar's count (-1 without the launcher: no count). */
	private static int onlineFriends() {
		com.swoopclient.common.social.SwoopSocial s = Social.get();
		return s == null || !s.bridged() ? -1 : s.friends().online().size();
	}

	/**
	 * Friends: an invite waiting, a reply to the last message, and who's online with where they
	 * are, each with an invite to this server. Everything goes through the launcher's bridge
	 * (docs/core-social.md); a server that turned off {@code friendtoasts} turns this off too.
	 */
	private int friendsPage(int y, int mx, int my) {
		int x = listX;
		int w = listW - 6;
		com.swoopclient.common.social.SwoopSocial s = Social.get();
		String note = null;
		if (Social.toasts != null && Social.toasts.isBlockedByServer()) {
			note = "This server turned off friend toasts and invites.";
		} else if (s == null || !s.bridged()) {
			note = "Your friends show here when the game is started from the Swoop launcher.";
		} else if (s.friends().me() == null) {
			note = "Sign in to Swoop in the launcher to see your friends here.";
		}
		if (note != null) {
			for (String line : wrap(note, w - 4, 3)) {
				text(line, x + 2, y + 6, UiStyle.muted());
				y += 10;
			}
			return y + 14;
		}
		int bh = swoop() ? 14 : ClassicUi.BUTTON_H;
		int rowH = bh + 12;
		// An invite waiting (its toast is still up).
		com.swoopclient.common.social.Toast invite = Social.pendingInvite();
		if (invite != null) {
			card(x, y, w, rowH, mx, my);
			strong(ellipsize(invite.title(), w - 80), x + 10, y + rowH / 2 - 8, UiStyle.text());
			text(ellipsize(invite.body() == null ? "their server" : invite.body(), w - 80), x + 10, y + rowH / 2 + 2, UiStyle.muted());
			int jw = UiText.width(textRenderer, "Join") + 20;
			button(x + w - 8 - jw, y + (rowH - bh) / 2, jw, bh, "Join", true, mx, my, new Runnable() {
				@Override
				public void run() {
					Social.promptInvite();
				}
			});
			y += rowH + 6;
		}
		// The last message, with one line to answer it.
		final com.swoopclient.common.social.Friends.Message msg = s.friends().lastMessage();
		if (msg != null) {
			int h = 20 + bh + 8;
			card(x, y, w, h, mx, my);
			String from = msg.name() + ": ";
			strong(from, x + 10, y + 6, UiStyle.text());
			text(ellipsize(msg.text(), w - 20 - UiText.width(textRenderer, from)), x + 10 + UiText.width(textRenderer, from), y + 6, UiStyle.muted());
			int sw = UiText.width(textRenderer, "Send") + 20;
			int fy = y + 18;
			int fw = w - 20 - sw - 6;
			if (REPLY.equals(editing)) {
				placeField(x + 10, fy + (swoop() ? 2 : 0), fw);
				if (swoop()) {
					Draw.rounded(x + 6, fy - 2, fw + 6, bh, Brand.SUNKEN);
				}
				editField.render();
			} else {
				if (swoop()) {
					Draw.rounded(x + 6, fy - 2, fw + 6, bh, Brand.SUNKEN);
				} else {
					Draw.rect(x + 10, fy, fw, bh, 0xFF000000);
				}
				boolean empty = replyDraft.isEmpty();
				text(ellipsize(empty ? "Reply to " + msg.name() : replyDraft, fw - 8), x + 12, fy + (swoop() ? 2 : 6),
						empty ? Brand.withAlpha(Brand.TEXT_MUTED, 0.7f) : UiStyle.text());
				hits.add(new Hit(x + 6, fy - 2, fw + 6, bh, new Runnable() {
					@Override
					public void run() {
						startEditing(REPLY, replyDraft);
					}
				}));
			}
			button(x + w - 8 - sw, fy - 2, sw, bh, "Send", true, mx, my, new Runnable() {
				@Override
				public void run() {
					sendReply(replyDraft);
				}
			});
			y += h + 6;
		}
		String status = Social.status();
		if (status != null) {
			text(ellipsize(status, w - 4), x + 2, y, UiStyle.highlight());
			y += 12;
		}
		// Who's online, and where.
		List<com.swoopclient.common.social.Friend> online = s.friends().online();
		text(online.isEmpty() ? "None of your friends are online." : "Online", x + 2, y + 2, UiStyle.muted());
		y += 14;
		final String here = Social.server();
		for (final com.swoopclient.common.social.Friend f : online) {
			card(x, y, w, rowH, mx, my);
			String name = f.name() == null ? "A friend" : f.name();
			strong(ellipsize(name, w - 90), x + 10, y + rowH / 2 - 8, UiStyle.text());
			text(ellipsize(f.where(), w - 90), x + 10, y + rowH / 2 + 2, UiStyle.muted());
			// Invite to the server the game is on (not to one they're already on).
			if (here != null && !here.equalsIgnoreCase(f.server())) {
				int iw = UiText.width(textRenderer, "Invite") + 20;
				button(x + w - 8 - iw, y + (rowH - bh) / 2, iw, bh, "Invite", false, mx, my, new Runnable() {
					@Override
					public void run() {
						inviteFriend(f);
					}
				});
			}
			y += rowH + 4;
		}
		return y + 6;
	}

	/** A row's background on the Friends page. */
	private void card(int x, int y, int w, int h, int mx, int my) {
		boolean hov = in(mx, my, x, y, w, h);
		if (swoop()) {
			Draw.block(x, y, w, h, 2, hov ? 0xFF262626 : 0xFF202020, Brand.EDGE);
		} else {
			Draw.rect(x, y, w, h, hov ? 0x50000000 : 0x30000000);
		}
	}

	/** Friends: sends the reply line to whoever sent the last message (Send, Enter, the dev walk). */
	public void sendReply(String text) {
		com.swoopclient.common.social.SwoopSocial s = Social.get();
		com.swoopclient.common.social.Friends.Message msg = s == null ? null : s.friends().lastMessage();
		if (REPLY.equals(editing)) {
			editing = null;
			editField = null;
			search.setFocused(true);
		}
		if (msg == null || text == null || text.trim().isEmpty()) {
			return;
		}
		Social.reply(msg.from(), msg.name(), text);
		replyDraft = "";
	}

	/** Friends: invites a friend to the server the game is on (Invite, the dev walk). */
	public void inviteFriend(com.swoopclient.common.social.Friend f) {
		Social.invite(f.uuid(), f.name() == null ? "your friend" : f.name());
	}

	/**
	 * Profiles: saved sets of Swoop settings, switched by hand or by server. Each row: name
	 * (click to rename), where it's used, and actions. Shared by every instance.
	 */
	private int profilesPage(int y, int mx, int my) {
		final ProfileStore store = Profiles.cached();
		int x = listX;
		int w = listW - 6;
		for (String line : wrap("Saved sets of Swoop settings: modules, HUD layout, crosshair, style and menus.", w - 4, 2)) {
			text(line, x + 2, y + 2, UiStyle.muted());
			y += 10;
		}
		y += 4;
		int bh = swoop() ? 16 : ClassicUi.BUTTON_H;
		int nw = UiText.width(textRenderer, "New profile") + 16;
		button(x, y, nw, bh, "New profile", true, mx, my, new Runnable() {
			@Override
			public void run() {
				Profile p = Profiles.store().create("Profile", SwoopCore.MODULES, SwoopCore.config());
				Profiles.save();
				startEditing("name:" + p.id(), p.name());
			}
		});
		int iw = UiText.width(textRenderer, "Import from clipboard") + 16;
		button(x + nw + 6, y, iw, bh, "Import from clipboard", false, mx, my, new Runnable() {
			@Override
			public void run() {
				Profile p = Profiles.store().importJson(getClipboard());
				if (p != null) {
					Profiles.save();
				}
				status = p != null ? "Imported \"" + p.name() + "\"." : "The clipboard doesn't hold a Swoop profile.";
			}
		});
		Profile active = store.active();
		String offLabel = "Use none";
		int ow = UiText.width(textRenderer, offLabel) + 16;
		if (active != null) {
			button(x + w - ow, y, ow, bh, offLabel, false, mx, my, new Runnable() {
				@Override
				public void run() {
					Profiles.use(null, null);
				}
			});
		}
		y += bh + 6;
		if (status != null) {
			text(ellipsize(status, w - 4), x + 2, y, UiStyle.highlight());
			y += 12;
		}
		if (store.all().isEmpty()) {
			text("No profiles yet. \"New profile\" saves your current settings as one.", x + 2, y + 6,
					UiStyle.muted());
			return y + 24;
		}
		Profile def = store.defaultProfile();
		int ah = swoop() ? 14 : ClassicUi.BUTTON_H;
		for (final Profile p : store.all()) {
			boolean on = p == active;
			List<Action> acts = profileActions(p, on, def);
			int rows = actionRows(acts, w - 18);
			int h = 34 + rows * (ah + 4);
			boolean hov = in(mx, my, x, y, w, h);
			if (swoop()) {
				float hv = anim(hoverAnim, "profile:" + p.id(), false).toggle(hov, Motion.HOVER).get();
				Draw.block(x, y, w, h, 2, Ease.lerpColor(0xFF202020, 0xFF262626, hv), Brand.EDGE);
				if (on) {
					Draw.rect(x, y + 6, 2, h - 14, Brand.ACCENT);
				}
			} else {
				Draw.rect(x, y, w, h, hov ? 0x50000000 : 0x30000000);
			}
			// Name: click to rename.
			String nameKey = "name:" + p.id();
			if (nameKey.equals(editing)) {
				placeField(x + 10, y + 6, Math.min(160, w - 140));
				editField.render();
			} else {
				String nm = ellipsize(p.name(), w - 150);
				text(nm, x + 10, y + 7, UiStyle.text());
				int nmw = UiText.width(textRenderer, nm);
				if (on) {
					UiStyle.chip("In use", x + 16 + nmw, y + 7, UiStyle.Tone.ON);
				} else if (p == def) {
					UiStyle.chip("Default", x + 16 + nmw, y + 7, UiStyle.Tone.OFF);
				}
				hits.add(new Hit(x + 8, y + 4, nmw + 4, 12, new Runnable() {
					@Override
					public void run() {
						startEditing("name:" + p.id(), p.name());
					}
				}));
			}
			// Where it's used.
			String serversKey = "servers:" + p.id();
			if (serversKey.equals(editing)) {
				placeField(x + 10, y + 20, w - 20);
				editField.render();
				if (editField.getText().isEmpty()) {
					text("*.hypixel.net, play.example.net", Mc.fieldX(editField) + (swoop() ? 0 : 4), Mc.fieldY(editField) + (swoop() ? 1 : 4), 0xFF707070);
				}
			} else {
				String where = where(p, def);
				String shownWhere = ellipsize(where, w - 20);
				text(shownWhere, x + 10, y + 21, UiStyle.muted());
				hits.add(new Hit(x + 8, y + 18, UiText.width(textRenderer, shownWhere) + 4, 12, new Runnable() {
					@Override
					public void run() {
						startEditing("servers:" + p.id(), join(p.servers()));
					}
				}));
			}
			// Actions along the bottom, wrapping to another row when the panel is narrow.
			int ax = x + 10;
			int ay = y + 32;
			for (Action a : acts) {
				int aw = a.width();
				if (ax + aw > x + w - 8 && ax > x + 10) {
					ax = x + 10;
					ay += ah + 4;
				}
				if (a.on != null) {
					toggleButton(ax, ay, aw, ah, a.label, a.on, mx, my, a.run);
				} else {
					button(ax, ay, aw, ah, a.label, a.primary, mx, my, a.run);
				}
				ax += aw + 4;
			}
			y += h + 6;
		}
		return y;
	}

	/** "Used on *.hypixel.net, play.x.net · singleplayer · default", or how to set it up. */
	private static String where(Profile p, Profile def) {
		List<String> parts = new ArrayList<String>();
		if (!p.servers().isEmpty()) {
			parts.add("On " + join(p.servers()));
		}
		if (p.singleplayer()) {
			parts.add("in singleplayer");
		}
		if (p == def) {
			parts.add("everywhere else");
		}
		if (parts.isEmpty()) {
			return "Used when you pick it. Click to add servers (*.hypixel.net)";
		}
		StringBuilder sb = new StringBuilder();
		for (int i = 0; i < parts.size(); i++) {
			sb.append(i == 0 ? "" : ", ").append(parts.get(i));
		}
		return sb.toString();
	}

	private static String join(List<String> list) {
		StringBuilder sb = new StringBuilder();
		for (int i = 0; i < list.size(); i++) {
			sb.append(i == 0 ? "" : ", ").append(list.get(i));
		}
		return sb.toString();
	}

	/** A button on a profile's card. */
	private static final class Action {
		final String label;
		final boolean primary;
		/** For a switch, whether it's on (shown as a chip); null for a plain button. */
		final Boolean on;
		final Runnable run;

		Action(String label, boolean primary, Runnable run) {
			this(label, primary, null, run);
		}

		private Action(String label, boolean primary, Boolean on, Runnable run) {
			this.label = label;
			this.primary = primary;
			this.on = on;
			this.run = run;
		}

		/** A switch: its label, and its state in a chip. */
		static Action toggle(String label, boolean on, Runnable run) {
			return new Action(label, false, on, run);
		}

		/** Its label, as wide as it's drawn. */
		int width() {
			return on == null ? UiText.width(net.minecraft.client.MinecraftClient.getInstance().textRenderer, label) + 12 : UiStyle.toggleButtonWidth(label, on);
		}
	}

	/** How many rows {@code acts} take in {@code width}. */
	private int actionRows(List<Action> acts, int width) {
		int rows = 1;
		int used = 0;
		for (Action a : acts) {
			int aw = a.width();
			if (used > 0 && used + aw > width) {
				rows++;
				used = 0;
			}
			used += aw + 4;
		}
		return rows;
	}

	/** A profile card's buttons: Use first, then where it applies, then managing it. */
	private List<Action> profileActions(final Profile p, boolean on, Profile def) {
		List<Action> acts = new ArrayList<Action>();
		if (!on) {
			acts.add(new Action("Use", true, new Runnable() {
				@Override
				public void run() {
					Profile fresh = Profiles.store().get(p.id());
					Profiles.use(fresh, "Switched by you");
				}
			}));
		}
		acts.add(Action.toggle("Singleplayer", p.singleplayer(), new Runnable() {
			@Override
			public void run() {
				ProfileStore st = Profiles.store();
				Profile fresh = st.get(p.id());
				st.setSingleplayer(p.id(), fresh != null && !fresh.singleplayer());
				Profiles.save();
			}
		}));
		acts.add(Action.toggle("Default", p == def, new Runnable() {
			@Override
			public void run() {
				ProfileStore st = Profiles.store();
				st.setDefault(st.defaultProfile() != null && st.defaultProfile().id().equals(p.id()) ? null : p.id());
				Profiles.save();
			}
		}));
		acts.add(new Action("Duplicate", false, new Runnable() {
			@Override
			public void run() {
				Profiles.store().duplicate(p.id());
				Profiles.save();
			}
		}));
		acts.add(new Action("Export", false, new Runnable() {
			@Override
			public void run() {
				String json = Profiles.store().export(p.id());
				if (json != null) {
					setClipboard(json);
					status = "\"" + p.name() + "\" is on the clipboard. Share it; others use \"Import from clipboard\".";
				}
			}
		}));
		acts.add(new Action(confirmDelete != null && confirmDelete.equals(p.id()) ? "Delete?" : "Delete", false, new Runnable() {
			@Override
			public void run() {
				if (p.id().equals(confirmDelete)) {
					Profiles.store().delete(p.id());
					Profiles.save();
					confirmDelete = null;
					status = "Deleted \"" + p.name() + "\".";
				} else {
					confirmDelete = p.id();
				}
			}
		}));
		return acts;
	}


	/** A message under the Profiles buttons (what Import or Export just did). */
	private String status;

	/** Put the edit field at (x, y), {@code w} wide (1.8.9 fields can't change width: rebuilt). */
	private void placeField(int x, int y, int w) {
		if (editField.getInnerWidth() != (swoop() ? w : w - 8)) {
			String text = editField.getText();
			editField = Mc.textField(1, textRenderer, x, y, w, swoop() ? 10 : 16);
			editField.setHasBorder(!swoop());
			editField.setMaxLength(maxLength(editing));
			editField.setText(text);
			editField.setFocused(true);
			editField.setEditableColor(swoop() ? Brand.TEXT : 0xE0E0E0);
		}
		editField = Mc.moveField(editField, x, y);
	}

	private static int maxLength(String key) {
		return key == null ? 32 : key.startsWith("servers:") ? 300 : key.equals(REPLY) ? 200 : 32;
	}

	private void startEditing(String key, String text) {
		stopEditing(true);
		editing = key;
		editField = Mc.textField(1, textRenderer, 0, 0, 120, swoop() ? 10 : 16);
		editField.setHasBorder(!swoop());
		editField.setMaxLength(maxLength(key));
		editField.setText(text == null ? "" : text);
		editField.setFocused(true);
		editField.setEditableColor(swoop() ? Brand.TEXT : 0xE0E0E0);
		search.setFocused(false);
	}

	/** Finish editing a profile's name or servers; {@code commit} keeps what was typed. */
	private void stopEditing(boolean commit) {
		if (editing == null) {
			return;
		}
		String key = editing;
		String text = editField.getText();
		editing = null;
		editField = null;
		if (search != null) {
			search.setFocused(true);
		}
		if (key.equals(REPLY)) {
			replyDraft = text; // kept while the page is open; sent with Enter or Send
			return;
		}
		if (!commit) {
			return;
		}
		ProfileStore st = Profiles.store();
		if (key.startsWith("name:")) {
			if (!st.rename(key.substring(5), text)) {
				status = text.trim().isEmpty() ? null : "Another profile is called \"" + text.trim() + "\".";
			}
		} else if (key.startsWith("servers:")) {
			st.setServers(key.substring(8), java.util.Arrays.asList(text.split("[,\\s]+")));
		}
		Profiles.save();
	}

	/**
	 * The Menus tab: for the title screen and the pause menu, a live thumbnail of every preset
	 * (click to use it) and a way into the layout editor.
	 */
	private int menusBlock(int y, int mx, int my) {
		final Features features = features();
		if (features == null) {
			return y;
		}
		int x = listX;
		int w = listW - 6;
		int gap = 6;
		int count = com.swoopclient.common.menus.MenuPreset.values().length;
		int tw = (w - gap * (count - 1)) / count;
		int th = Math.max(24, tw * 9 / 16);
		for (final com.swoopclient.common.menus.MenuScreen screen : com.swoopclient.common.menus.MenuScreen.values()) {
			text(screen.label(), x + 2, y + 3, UiStyle.text());
			String edit = "Edit layout";
			int ew = UiText.width(textRenderer, edit) + 14;
			button(x + w - ew, y - 1, ew, swoop() ? 14 : ClassicUi.BUTTON_H, edit, false, mx, my, new Runnable() {
				@Override
				public void run() {
					features.openMenuEditor(SwoopSettingsScreen.this, screen);
				}
			});
			y += swoop() ? 18 : 24;
			com.swoopclient.common.menus.MenuPreset current = features.preset(screen);
			int i = 0;
			for (final com.swoopclient.common.menus.MenuPreset p : com.swoopclient.common.menus.MenuPreset.values()) {
				int tx = x + i * (tw + gap);
				boolean hov = in(mx, my, tx, y, tw, th + 12);
				float hv = anim(hoverAnim, THUMB_KEYS[screen.ordinal()][p.ordinal()], false).toggle(hov, Motion.HOVER).get();
				features.drawMenuThumb(screen, p, tx + 2, y + 2, tw - 4, th - 4, p == current, hv);
				String label = p.label();
				int lw = UiText.width(textRenderer, label);
				int lc = p == current ? UiStyle.highlight() : swoop() ? Ease.lerpColor(Brand.TEXT_MUTED, Brand.TEXT, hv) : 0xA0A0A0;
				text(label, tx + (tw - lw) / 2, y + th + 3, lc);
				hits.add(new Hit(tx, y, tw, th + 12, new Runnable() {
					@Override
					public void run() {
						features.setPreset(screen, p);
					}
				}));
				i++;
			}
			y += th + 18;
		}
		Draw.rect(x, y, w, 1, swoop() ? Brand.RULE : 0x40FFFFFF);
		return y + 8;
	}

	/** Cards view, showing one module's settings: a row that goes back to all the cards. */
	private int backRow(int y, int mx, int my) {
		int x = listX;
		int w = listW - 6;
		int h = 16;
		boolean hov = in(mx, my, x, y, w, h);
		int c = hov ? UiStyle.hover() : UiStyle.muted();
		// A small left-pointing arrow.
		for (int i = 0; i < 3; i++) {
			Draw.rect(x + 3 + i, y + 7 - i, 2, 1, c);
			Draw.rect(x + 3 + i, y + 7 + i, 2, 1, c);
		}
		Module m = peek == null ? null : SwoopCore.MODULES.get(peek);
		String crumb = section.label() + (chip != null && section == Section.MODS ? " / " + chip.label() : "");
		text(crumb, x + 12, y + 4, c);
		if (m != null) {
			int cw = UiText.width(textRenderer, crumb);
			text("/", x + 16 + cw, y + 4, swoop() ? Brand.withAlpha(Brand.TEXT_MUTED, 0.5f) : 0x707070);
			text(m.name(), x + 24 + cw, y + 4, UiStyle.text());
		}
		hits.add(new Hit(x, y, w, h, new Runnable() {
			@Override
			public void run() {
				back();
			}
		}));
		return y + h + 4;
	}

	/**
	 * Cards view: modules as a grid of cards. The switch toggles; a card with settings opens them
	 * on their own (with a row to come back).
	 */
	private int cardGrid(List<Module> modules, int y, int mx, int my) {
		int w = listW - 6;
		int gap = 6;
		int cols = w >= 330 ? 3 : 2;
		int cw = (w - gap * (cols - 1)) / cols;
		// Room for the name, the description (up to three lines: the grid is as tall as its
		// longest needs), then the controls row.
		int lines = 2;
		for (Module m : modules) {
			lines = Math.max(lines, wrap(cardText(m), cw - 16, 3).size());
		}
		int ch = 34 + lines * 9 + controlH();
		long since = tabChangedAt != 0 ? tabChangedAt : openedAt;
		for (int i = 0; i < modules.size(); i++) {
			final Module m = modules.get(i);
			cardOrder.add(m);
			int cx = listX + (i % cols) * (cw + gap);
			int cy = y + (i / cols) * (ch + gap);
			// Cards rise in one after another when a page opens (instant with Reduce motion).
			float in = swoop() ? Motion.progress(since, Math.min(i, 12) * 22, Motion.MEDIUM) : 1;
			boolean staggering = in < 0.999f;
			if (staggering) {
				Draw.pushAlpha(in);
				GlStateManager.pushMatrix();
				GlStateManager.translate(0, (1 - in) * 6, 0);
			}
			boolean hov = in(mx, my, cx, cy, cw, ch);
			boolean focused = i == focusCard;
			boolean blocked = m.isBlockedByServer();
			String provider = m.providedBy();
			boolean fav = favourites.contains(m.id());
			UiStyle.card(cx, cy, cw, ch, anim(hoverAnim, m, false).toggle(hov || focused, Motion.HOVER).get());
			if (swoop()) {
				float on = anim(switchAnim, m.id(), m.isActive()).toggle(m.isActive() && !m.isAlwaysOn(), Motion.SMALL).get();
				UiStyle.activeBar(cx, cy, cw, on);
				if (focused) {
					outlineRect(cx - 1, cy - 1, cw + 2, ch, Brand.ACCENT_STRONG);
				}
			}
			int iconTint = blocked || provider != null || !m.isActive() && !m.isAlwaysOn() ? 0x99FFFFFF : 0xFFFFFFFF;
			ModuleIcons.draw(m, cx + 8, cy + 8, 16, iconTint);
			int nameColor = blocked || provider != null ? UiStyle.muted() : UiStyle.text();
			strong(ellipsize(m.name(), cw - 44), cx + 30, cy + 12, nameColor);
			int line = 0;
			for (String part : wrap(cardText(m), cw - 16, 3)) {
				text(part, cx + 8, cy + 26 + line++ * 9, blocked ? UiStyle.danger() : UiStyle.muted());
			}
			int controlW = 34;
			int ctrlY = cy + ch - controlH() - 5;
			// The card opens the module's page; the star and the switch are their own targets.
			hits.add(new Hit(cx, cy, cw, ch, new Runnable() {
				@Override
				public void run() {
					openPage(m);
				}
			}));
			if (hasVisibleSettings(m)) {
				gear(cx + 8, ctrlY + (controlH() - 7) / 2, hov ? UiStyle.hover() : UiStyle.muted());
			}
			int sx = cx + cw - 16;
			boolean starHov = in(mx, my, sx - 2, cy + 6, 12, 11);
			star(sx, cy + 8, fav ? UiStyle.highlight() : starHov ? UiStyle.text() : (swoop() ? 0xFF4A4A4A : 0xFF606060), fav);
			hits.add(new Hit(sx - 3, cy + 5, 13, 12, new Runnable() {
				@Override
				public void run() {
					toggleFavourite(m);
				}
			}));
			int tx = cx + cw - 8 - controlW;
			if (m.isAlwaysOn() || provider != null) {
				// Settings only, or another mod does this job: nothing to switch.
			} else if (blocked) {
				lock(tx + controlW - 10, ctrlY + 1, UiStyle.muted());
			} else {
				toggle(m, tx, ctrlY, controlW, m.isUserEnabled(), mx, my, new Runnable() {
					@Override
					public void run() {
						m.setUserEnabled(!m.isUserEnabled());
						SwoopCore.saveConfig();
					}
				});
			}
			if (staggering) {
				GlStateManager.popMatrix();
				Draw.popAlpha();
			}
		}
		int rows = (modules.size() + cols - 1) / cols;
		return y + rows * (ch + gap);
	}

	/** What a card says under its name: the module's description, or why it can't be switched. */
	private static String cardText(Module m) {
		return m.isBlockedByServer() ? blockedReason(m) : m.providedBy() != null ? "Provided by " + m.providedBy() : m.description();
	}

	private void openPage(Module m) {
		peek = m.id();
		expanded.add(m.id());
		scroll = 0;
		scrollAnim.snap(0);
		tabDirection = 1;
		tabChangedAt = Motion.nanos();
	}

	/** Leave a module's page (Escape, Backspace, or the breadcrumb). */
	private void back() {
		if (peek != null) {
			expanded.remove(peek);
		}
		peek = null;
		tabDirection = -1;
		tabChangedAt = Motion.nanos();
	}

	/** A small pixel star; filled for favourites. */
	private static void star(int x, int y, int c, boolean filled) {
		Draw.rect(x + 3, y, 1, 2, c);
		Draw.rect(x, y + 2, 7, 1, c);
		Draw.rect(x + 1, y + 3, 5, 1, c);
		Draw.rect(x + 2, y + 4, 3, 1, c);
		Draw.rect(x + 1, y + 5, 2, 1, c);
		Draw.rect(x + 4, y + 5, 2, 1, c);
		Draw.rect(x, y + 6, 2, 1, c);
		Draw.rect(x + 5, y + 6, 2, 1, c);
		if (!filled) {
			Draw.rect(x + 3, y + 3, 1, 1, 0xFF202020);
		}
	}

	/** A small pixel gear: this module has settings. */
	private static void gear(int x, int y, int c) {
		Draw.rect(x + 2, y, 3, 7, c);
		Draw.rect(x, y + 2, 7, 3, c);
		Draw.rect(x + 1, y + 1, 5, 5, c);
		Draw.rect(x + 3, y + 3, 1, 1, 0xFF202020);
	}

	private static void outlineRect(int x, int y, int w, int h, int c) {
		Draw.rect(x, y, w, 1, c);
		Draw.rect(x, y + h - 1, w, 1, c);
		Draw.rect(x, y, 1, h, c);
		Draw.rect(x + w - 1, y, 1, h, c);
	}

	/** Break {@code s} into at most {@code lines} lines of {@code width}, ellipsizing the last. */
	private List<String> wrap(String s, int width, int lines) {
		List<String> out = new ArrayList<String>();
		if (s == null || s.isEmpty()) {
			return out;
		}
		String[] words = s.split(" ");
		StringBuilder line = new StringBuilder();
		int i = 0;
		while (i < words.length && out.size() < lines - 1) {
			String next = line.length() == 0 ? words[i] : line + " " + words[i];
			if (UiText.width(textRenderer, next) > width && line.length() > 0) {
				out.add(line.toString());
				line = new StringBuilder();
			} else {
				line = new StringBuilder(next);
				i++;
			}
		}
		StringBuilder rest = new StringBuilder(line);
		for (; i < words.length; i++) {
			rest.append(rest.length() == 0 ? "" : " ").append(words[i]);
		}
		if (rest.length() > 0) {
			out.add(ellipsize(rest.toString(), width));
		}
		return out;
	}

	/** Last measured height of a module's settings section (a one-element array, reused). */
	private final Map<Object, int[]> sectionHeights = new IdentityHashMap<Object, int[]>();

	private int[] sectionHeight(Object key) {
		int[] h = sectionHeights.get(key);
		if (h == null) {
			h = new int[] {0};
			sectionHeights.put(key, h);
		}
		return h;
	}

	/** Narrow the list's clip to rows {@code y..y+h} (never outside the list). */
	private void clipInList(int y, int h) {
		int top = Math.max(listY, y);
		int bottom = Math.max(top, Math.min(listY + listH, y + h));
		scissor(listX, top, listW, bottom - top);
	}

	private void restoreListClip() {
		scissor(listX, listY, listW, listH);
	}

	private static boolean hasVisibleSettings(Module m) {
		for (Setting<?> s : m.settings()) {
			if (s.isShown()) {
				return true;
			}
		}
		return false;
	}

	private int moduleRow(final Module m, int y, boolean open, int mx, int my) {
		int x = listX;
		int w = listW - 6;
		boolean blocked = m.isBlockedByServer();
		int controlW = 44;
		String desc = blocked ? blockedReason(m) : m.providedBy() != null ? "Provided by " + m.providedBy() : m.description();
		// Two lines in a list; on the module's own page all of it (a server's whole reason too).
		List<String> descLines = wrap(desc, w - 40 - controlW - 10, m.id().equals(peek) ? 4 : 2);
		int h = (swoop() ? 30 : 26) + Math.max(0, descLines.size() - 1) * 9;
		boolean hov = in(mx, my, x, y, w, h);
		if (swoop()) {
			float hv = anim(hoverAnim, m, false).toggle(hov || open, Motion.HOVER).get();
			Draw.rounded(x, y, w, h, Ease.lerpColor(0xFF202020, open ? 0xFF262626 : 0xFF242424, hv));
			// The accent bar of an active module grows out from its middle when switched on.
			float on = anim(switchAnim, m.id(), m.isActive()).toggle(m.isActive() && !m.isAlwaysOn(), Motion.SMALL).get();
			int barH = Math.round((h - 12) * on);
			if (barH > 0) {
				Draw.rect(x, y + h / 2 - barH / 2, 2, barH, Brand.ACCENT);
			}
		} else {
			Draw.rect(x, y, w, h, hov ? 0x50000000 : 0x30000000);
		}
		int nameColor = blocked ? UiStyle.muted() : UiStyle.text();
		ModuleIcons.draw(m, x + 8, y + (h - 16) / 2, 16, blocked || (!m.isActive() && !m.isAlwaysOn()) ? 0x99FFFFFF : 0xFFFFFFFF);
		int textX = x + 30;
		int ty = swoop() ? y + 6 : y + 3;
		strong(m.name(), textX, ty, nameColor);
		if (hasVisibleSettings(m)) {
			chevron(textX + UiText.width(textRenderer, m.name(), UiText.Face.STRONG) + 5, ty + 2, open, UiStyle.muted());
		}
		for (int i = 0; i < descLines.size(); i++) {
			text(descLines.get(i), textX, ty + 11 + i * 9,
					blocked ? UiStyle.danger() : UiStyle.muted());
		}
		// The whole row expands; the switch on the right toggles.
		if (hasVisibleSettings(m)) {
			hits.add(new Hit(x, y, w - controlW - 10, h, new Runnable() {
				@Override
				public void run() {
					if (!expanded.remove(m.id())) {
						expanded.add(m.id());
					}
				}
			}));
		}
		int cx = x + w - 10 - controlW;
		int cy = y + (h - controlH()) / 2;
		if (m.isAlwaysOn() || m.providedBy() != null) {
			// A group of settings, or another mod does this job: nothing to switch.
		} else if (blocked) {
			lock(cx + controlW - 10, y + h / 2 - 5, UiStyle.muted());
		} else {
			toggle(m, cx, cy, controlW, m.isUserEnabled(), mx, my, new Runnable() {
				@Override
				public void run() {
					m.setUserEnabled(!m.isUserEnabled());
					SwoopCore.saveConfig();
				}
			});
		}
		return y + h;
	}

	private String ellipsize(String s, int width) {
		if (UiText.width(textRenderer, s) <= width) {
			return s;
		}
		String cut = textRenderer.trimToWidth(s, width - UiText.width(textRenderer, "..."));
		int space = cut.lastIndexOf(' ');
		if (space > cut.length() / 2) {
			cut = cut.substring(0, space);
		}
		return cut.trim() + "...";
	}

	private static String blockedReason(Module m) {
		try {
			String r = com.swoopclient.mc.serverapi.ServerApiClient.blockedReason(m);
			if (r != null && !r.isEmpty()) {
				return r;
			}
		} catch (Throwable ignored) {
			// The server API is optional here.
		}
		return "Disabled by server";
	}

	private int settingRow(Module m, Setting<?> s, int y, int mx, int my) {
		int x = listX + 14;
		int w = listW - 6 - 14;
		int h = swoop() ? 20 : 22;
		boolean hov = in(mx, my, x, y, w, h);
		if (swoop() && hov) {
			Draw.rounded(x - 4, y, w + 4, h, 0xFF1F1F1F);
		}
		text(s.name(), x + 2, y + (h - 8) / 2, swoop() ? Brand.TEXT_MUTED : 0xC0C0C0);
		int cx = x + w - 10 - CONTROL_W;
		int cy = y + (h - controlH()) / 2;
		if (s instanceof BoolSetting) {
			final BoolSetting b = (BoolSetting) s;
			toggle(b, x + w - 10 - 44, cy, 44, b.isOn(), mx, my, new Runnable() {
				@Override
				public void run() {
					b.toggle();
					SwoopCore.saveConfig();
				}
			});
		} else if (s instanceof NumberSetting) {
			slider((NumberSetting) s, cx, cy, CONTROL_W, mx, my);
		} else if (s instanceof EnumSetting) {
			final EnumSetting e = (EnumSetting) s;
			cycler(e, cx, cy, CONTROL_W, mx, my);
		} else if (s instanceof ColorSetting) {
			final ColorSetting c = (ColorSetting) s;
			swatch(c, cx, cy, CONTROL_W, mx, my);
			// The picker unfolds under its swatch, and folds away when closed.
			float f = anim(pickerAnim, c, c == openColor).toggle(c == openColor, Motion.MEDIUM).get();
			if (f > 0.001f) {
				y += h;
				int top = y;
				int hitsBefore = hits.size();
				boolean partial = f < 0.999f;
				int[] full = sectionHeight(c);
				if (full[0] == 0) {
					full[0] = (c.allowsAlpha() ? 62 : 50) + 2;
				}
				if (partial) {
					Draw.pushAlpha(f);
					clipInList(top, Math.round(full[0] * f));
				}
				int end = picker(c, x, y, w, mx, my);
				full[0] = end - top;
				if (partial) {
					restoreListClip();
					Draw.popAlpha();
					hits.subList(hitsBefore, hits.size()).clear();
					return top + Math.round(full[0] * f);
				}
				return end;
			}
		} else if (s instanceof KeySetting) {
			final KeySetting k = (KeySetting) s;
			String label = capturing == k ? "> Key or button <" : k.isBound() ? GameOptions.getFormattedNameForKeyCode(k.keyCode()) : "None";
			button(cx, cy, CONTROL_W, controlH(), label, capturing == k, mx, my, new Runnable() {
				@Override
				public void run() {
					capturing = k;
				}
			});
		}
		return y + h;
	}

	// ---------------------------------------------------------------- controls

	private void toggle(Object key, int x, int y, int w, boolean on, int mx, int my, Runnable action) {
		boolean hov = in(mx, my, x, y, w, controlH());
		// The thumb slides across and the track fills with the accent as it goes.
		float t = anim(switchAnim, key, on).toggle(on, Motion.SMALL).get();
		float hv = anim(controlHover, key, false).toggle(hov, Motion.HOVER).get();
		UiStyle.toggle(x, y, w, on, t, hv);
		if (swoop()) {
			int sx = x + w - UiStyle.SWITCH_W;
			hits.add(new Hit(sx - 4, y - 2, UiStyle.SWITCH_W + 8, 16, action));
		} else {
			hits.add(new Hit(x, y, w, ClassicUi.BUTTON_H, action));
		}
	}

	private void slider(final NumberSetting n, final int x, int y, final int w, int mx, int my) {
		boolean hov = in(mx, my, x, y, w, controlH()) || draggingSlider == n;
		if (swoop()) {
			// Dragging follows the pointer exactly; a click on the track glides the handle there.
			Tween at = sliderAnim.get(n);
			if (at == null) {
				at = new Tween((float) n.fraction());
				sliderAnim.put(n, at);
			}
			if (draggingSlider == n) {
				at.snap((float) n.fraction());
			} else {
				at.animateTo((float) n.fraction(), Motion.SMALL);
			}
			final int tw = UiStyle.valueSlider(x, y, w, at.get(), n.display(), hov);
			int trackW = tw;
			hits.add(new Hit(x - 2, y - 2, trackW + 4, 16, new Runnable() {
				@Override
				public void run() {
					draggingSlider = n;
					sliderX = x;
					sliderW = tw;
				}
			}).slider());
		} else {
			UiStyle.valueSlider(x, y, w, (float) n.fraction(), n.display(), hov);
			hits.add(new Hit(x, y, w, ClassicUi.BUTTON_H, new Runnable() {
				@Override
				public void run() {
					draggingSlider = n;
					sliderX = x + 4;
					sliderW = w - 8;
				}
			}).slider());
		}
	}

	private void cycler(final EnumSetting e, int x, int y, int w, int mx, int my) {
		boolean hov = in(mx, my, x, y, w, controlH());
		Runnable next = new Runnable() {
			@Override
			public void run() {
				e.cycle(1);
				SwoopCore.saveConfig();
			}
		};
		Runnable prev = new Runnable() {
			@Override
			public void run() {
				e.cycle(-1);
				SwoopCore.saveConfig();
			}
		};
		if (swoop()) {
			Draw.rounded(x, y, w, 12, hov ? 0xFF333333 : 0xFF2A2A2A);
			String l = ellipsize(e.label(), w - 20);
			UiText.text(textRenderer, l, x + (w - UiText.width(textRenderer, l)) / 2, y + 2, Brand.TEXT, false);
			UiText.text(textRenderer, "<", x + 4, y + 2, hov ? Brand.ACCENT : Brand.TEXT_MUTED, false);
			UiText.text(textRenderer, ">", x + w - 9, y + 2, hov ? Brand.ACCENT : Brand.TEXT_MUTED, false);
		} else {
			ClassicUi.button(client, x, y, w, e.label(), hov ? 2 : 1);
		}
		hits.add(new Hit(x, y, w, controlH(), next).right(prev));
	}

	private void swatch(final ColorSetting c, int x, int y, int w, int mx, int my) {
		boolean hov = in(mx, my, x, y, w, controlH());
		String hex = ColorSetting.hex(c.argb());
		if (!c.allowsAlpha()) {
			hex = "#" + hex.substring(3);
		}
		Runnable toggle = new Runnable() {
			@Override
			public void run() {
				openPicker(openColor == c ? null : c);
			}
		};
		if (swoop()) {
			Draw.rounded(x, y, w, 12, hov || openColor == c ? 0xFF333333 : 0xFF2A2A2A);
			checker(x + 2, y + 2, 18, 8);
			Draw.rect(x + 2, y + 2, 18, 8, c.argb());
			UiText.text(textRenderer, hex, x + 26, y + 2, Brand.TEXT, false);
		} else {
			ClassicUi.button(client, x, y, w, "", hov ? 2 : 1);
			checker(x + 4, y + 5, 20, 10);
			Draw.rect(x + 4, y + 5, 20, 10, c.argb());
			UiText.text(textRenderer, hex, x + 30, y + 6, hov ? 0xFFFFA0 : 0xE0E0E0, true);
		}
		hits.add(new Hit(x, y, w, controlH(), toggle));
	}

	/** For automated captures: show the section a category belongs to (its chip under Mods). */
	public void debugTab(Category c) {
		go(sectionFor(c));
		chip = section == Section.MODS ? c : null;
	}

	/** For automated captures: a key going down, as the game reports it to the screen. */
	public void debugKey(char chr, int key) {
		keyPressed(chr, key);
	}

	/** For automated captures: open a section as a click would. */
	public void debugSection(Section s) {
		go(s);
	}

	/** For automated captures: type into the search box. */
	public void debugSearch(String q) {
		search.setText(q);
		scroll = 0;
	}

	/** For automated captures: open a module's page as a click would. */
	public void debugOpen(Module m) {
		openPage(m);
	}

	/** For automated captures: star a module as a click would. */
	public void debugFavourite(Module m) {
		toggleFavourite(m);
	}

	/** For automated captures: move keyboard focus to a card. */
	public void debugFocus(int card) {
		focusCard = card;
	}

	/** For automated captures: open or close a module's settings as a click would. */
	public void debugExpand(Module m) {
		if (!expanded.remove(m.id())) {
			expanded.add(m.id());
		}
	}

	/** For automated captures: close the open colour picker. */
	public void debugClosePicker() {
		openPicker(null);
	}

	/** For automated screenshots: show a module's colour picker. */
	public void debugOpenColor(Module m, String key) {
		expanded.add(m.id());
		Setting<?> s = m.setting(key);
		if (s instanceof ColorSetting) {
			openPicker((ColorSetting) s);
		}
	}

	private void openPicker(ColorSetting c) {
		openColor = c;
		if (c != null) {
			int argb = c.argb();
			float[] hsv = Color.RGBtoHSB(argb >> 16 & 255, argb >> 8 & 255, argb & 255, null);
			hue = hsv[0];
			sat = hsv[1];
			val = hsv[2];
		}
	}

	/** Shade square, hue strip and (if allowed) alpha strip. Returns the row's end. */
	private int picker(final ColorSetting c, int x, int y, int w, int mx, int my) {
		int h = c.allowsAlpha() ? 62 : 50;
		final int sx = x + w - 10 - CONTROL_W;
		final int sy = y + 2;
		int sq = 40;
		if (swoop()) {
			Draw.rounded(sx - 4, y - 2, CONTROL_W + 8, h, 0xFF141414);
		} else {
			Draw.rect(sx - 4, y - 2, CONTROL_W + 8, h, 0xA0000000);
		}
		// Shade square: saturation across, brightness down.
		int cols = CONTROL_W;
		for (int i = 0; i < cols; i++) {
			int top = 0xFF000000 | Color.HSBtoRGB(hue, i / (float) (cols - 1), 1);
			gradient(sx + i, sy, 1, sq, top, 0xFF000000);
		}
		int kx = sx + Math.round(sat * (cols - 1));
		int ky = sy + Math.round((1 - val) * (sq - 1));
		ring(kx, ky);
		// Hue strip.
		int hy = sy + sq + 4;
		for (int i = 0; i < cols; i++) {
			Draw.rect(sx + i, hy, 1, 6, 0xFF000000 | Color.HSBtoRGB(i / (float) cols, 1, 1));
		}
		Draw.rect(sx + Math.round(hue * (cols - 1)), hy - 1, 1, 8, 0xFFFFFFFF);
		pickerX = sx;
		pickerY = sy;
		hits.add(new Hit(sx, sy, cols, sq, pickerAction(1)).slider());
		hits.add(new Hit(sx, hy - 1, cols, 8, pickerAction(2)).slider());
		if (c.allowsAlpha()) {
			int ay = hy + 10;
			checker(sx, ay, cols, 6);
			int rgb = c.argb() & 0x00FFFFFF;
			for (int i = 0; i < cols; i++) {
				int a = Math.round(255f * i / (cols - 1));
				Draw.rect(sx + i, ay, 1, 6, (a << 24) | rgb);
			}
			int alpha = c.argb() >>> 24;
			Draw.rect(sx + Math.round(alpha / 255f * (cols - 1)), ay - 1, 1, 8, 0xFFFFFFFF);
			hits.add(new Hit(sx, ay - 1, cols, 8, pickerAction(3)).slider());
		}
		return y + h + 2;
	}

	private Runnable pickerAction(final int part) {
		return new Runnable() {
			@Override
			public void run() {
				pickerDrag = part;
			}
		};
	}

	private void updatePicker(int mx, int my) {
		if (openColor == null || pickerDrag == 0) {
			return;
		}
		int cols = CONTROL_W;
		float fx = Math.max(0, Math.min(1, (mx - pickerX) / (float) (cols - 1)));
		int alpha = openColor.argb() >>> 24;
		if (pickerDrag == 1) {
			sat = fx;
			val = 1 - Math.max(0, Math.min(1, (my - pickerY) / 39f));
		} else if (pickerDrag == 2) {
			hue = fx;
		} else if (pickerDrag == 3) {
			alpha = Math.round(fx * 255);
		}
		int rgb = Color.HSBtoRGB(hue, sat, val) & 0x00FFFFFF;
		openColor.set((alpha << 24) | rgb);
	}

	private void button(int x, int y, int w, int h, String label, boolean primary, int mx, int my, Runnable action) {
		boolean hov = in(mx, my, x, y, w, h);
		UiStyle.button(x, y, w, h, label, primary, true, hov ? 1 : 0, 0);
		hits.add(new Hit(x, y, w, h, action));
	}

	/** A button that switches something, its state in a chip: "Singleplayer [ ON ]". */
	private void toggleButton(int x, int y, int w, int h, String label, boolean on, int mx, int my, Runnable action) {
		boolean hov = in(mx, my, x, y, w, h);
		UiStyle.toggleButton(x, y, w, h, label, on, hov ? 1 : 0);
		hits.add(new Hit(x, y, w, h, action));
	}

	// ---------------------------------------------------------------- small drawing helpers

	/** A name or title: DM Sans SemiBold in the Swoop theme. */
	private void strong(String s, int x, int y, int color) {
		if (swoop()) {
			UiText.text(textRenderer, s, x, y, color, UiText.Face.STRONG);
		} else {
			text(s, x, y, color);
		}
	}

	private void text(String s, int x, int y, int color) {
		if (swoop()) {
			UiText.text(textRenderer, s, x, y, color, false);
		} else {
			UiText.text(textRenderer, s, x, y, color, true);
		}
	}

	private static void chevron(int x, int y, boolean open, int c) {
		if (open) {
			Draw.rect(x, y, 5, 1, c);
			Draw.rect(x + 1, y + 1, 3, 1, c);
			Draw.rect(x + 2, y + 2, 1, 1, c);
		} else {
			Draw.rect(x, y - 1, 1, 5, c);
			Draw.rect(x + 1, y, 1, 3, c);
			Draw.rect(x + 2, y + 1, 1, 1, c);
		}
	}

	/** A small pixel padlock. */
	private static void lock(int x, int y, int c) {
		Draw.rect(x + 2, y, 4, 1, c);
		Draw.rect(x + 1, y + 1, 1, 3, c);
		Draw.rect(x + 6, y + 1, 1, 3, c);
		Draw.rect(x, y + 4, 8, 6, c);
		Draw.rect(x + 3, y + 6, 2, 2, 0xFF121212);
	}

	private static void ring(int x, int y) {
		Draw.rect(x - 2, y - 2, 5, 1, 0xFFFFFFFF);
		Draw.rect(x - 2, y + 2, 5, 1, 0xFFFFFFFF);
		Draw.rect(x - 2, y - 1, 1, 3, 0xFFFFFFFF);
		Draw.rect(x + 2, y - 1, 1, 3, 0xFFFFFFFF);
	}

	private static void checker(int x, int y, int w, int h) {
		for (int i = 0; i < w; i += 3) {
			for (int j = 0; j < h; j += 3) {
				Draw.rect(x + i, y + j, Math.min(3, w - i), Math.min(3, h - j), ((i + j) / 3 & 1) == 0 ? 0xFF8A8A8A : 0xFF5A5A5A);
			}
		}
	}

	private void gradient(int x, int y, int w, int h, int top, int bottom) {
		fillGradient(x, y, x + w, y + h, top, bottom);
	}

	private void scissor(int x, int y, int w, int h) {
		Window window = Mc.window(client);
		int f = window.getScaleFactor();
		GL11.glEnable(GL11.GL_SCISSOR_TEST);
		GL11.glScissor(x * f, client.height - (y + h) * f, w * f, h * f);
	}

	private static boolean in(int mx, int my, int x, int y, int w, int h) {
		return mx >= x && my >= y && mx < x + w && my < y + h;
	}

	// ---------------------------------------------------------------- input

	@Override
	protected void mouseClicked(int mouseX, int mouseY, int button) {
		if (editField != null) {
			if (in(mouseX, mouseY, Mc.fieldX(editField) - 2, Mc.fieldY(editField) - 2, editField.getInnerWidth() + 8, 14)) {
				com.swoopclient.mc.core.Mc.textFieldClicked(editField, mouseX, mouseY, button);
				return;
			}
			stopEditing(true);
		}
		if (capturing != null && button > 0) {
			// Right, middle and side buttons bind as vanilla's Controls screen stores them
			// (button - 100); a left click elsewhere cancels, as before.
			capturing.set(button - 100);
			capturing = null;
			SwoopCore.saveConfig();
			return;
		}
		if (button == 3 || button == 4) {
			return;
		}
		com.swoopclient.mc.core.Mc.textFieldClicked(search, mouseX, mouseY, button);
		search.setFocused(true);
		if (capturing != null) {
			capturing = null;
		}
		for (int i = hits.size() - 1; i >= 0; i--) {
			Hit h = hits.get(i);
			if (!in(mouseX, mouseY, h.x, h.y, h.w, h.h)) {
				continue;
			}
			if (h.listed && !in(mouseX, mouseY, listX, listY, listW, listH)) {
				continue;
			}
			Runnable action = button == 1 && h.right != null ? h.right : h.left;
			if (button == 0 || (button == 1 && h.right != null)) {
				playClick();
				action.run();
				if (h.slider) {
					mouseDragged(mouseX, mouseY, button, 0);
				}
			}
			return;
		}
		if (openColor != null && in(mouseX, mouseY, listX, listY, listW, listH)) {
			openColor = null;
		}
	}

	@Override
	protected void mouseDragged(int mouseX, int mouseY, int button, long held) {
		if (draggingSlider != null) {
			draggingSlider.setFraction((mouseX - sliderX) / (double) Math.max(1, sliderW));
		}
		updatePicker(mouseX, mouseY);
	}

	@Override
	protected void mouseReleased(int mouseX, int mouseY, int button) {
		if (draggingSlider != null || pickerDrag != 0) {
			draggingSlider = null;
			pickerDrag = 0;
			SwoopCore.saveConfig();
		}
	}

	@Override
	public void handleMouse() {
		super.handleMouse();
		int wheel = Mouse.getEventDWheel();
		if (wheel != 0) {
			scroll -= Integer.signum(wheel) * 24;
		}
	}

	@Override
	protected void keyPressed(char chr, int key) {
		if (capturing != null) {
			if (key == Keyboard.KEY_ESCAPE) {
				capturing = null;
			} else {
				capturing.set(key == Keyboard.KEY_BACK || key == Keyboard.KEY_DELETE ? KeySetting.NONE : key);
				capturing = null;
				SwoopCore.saveConfig();
			}
			return;
		}
		if (editField != null) {
			if ((key == Keyboard.KEY_RETURN || key == Keyboard.KEY_NUMPADENTER) && REPLY.equals(editing)) {
				sendReply(editField.getText());
			} else if (key == Keyboard.KEY_RETURN || key == Keyboard.KEY_NUMPADENTER) {
				stopEditing(true);
			} else if (key == Keyboard.KEY_ESCAPE) {
				stopEditing(false);
			} else {
				editField.keyPressed(chr, key);
			}
			return;
		}
		if (key == Keyboard.KEY_ESCAPE || key == SwoopCore.OPEN_SETTINGS.getCode() && search.getText().isEmpty()) {
			if (peek != null && key == Keyboard.KEY_ESCAPE) {
				back();
				return;
			}
			if (!search.getText().isEmpty()) {
				search.setText("");
				return;
			}
			close();
			return;
		}
		if (key == Keyboard.KEY_BACK && peek != null && search.getText().isEmpty()) {
			back();
			return;
		}
		if (key == Keyboard.KEY_TAB) {
			// Tab moves between sections (Shift+Tab back).
			List<Section> secs = sections();
			int i = secs.indexOf(section);
			go(secs.get(Math.floorMod(i + (hasShiftDown() ? -1 : 1), secs.size())));
			return;
		}
		if (!cardOrder.isEmpty() && peek == null && (key == Keyboard.KEY_LEFT || key == Keyboard.KEY_RIGHT || key == Keyboard.KEY_UP
				|| key == Keyboard.KEY_DOWN || (focusCard >= 0 && (key == Keyboard.KEY_RETURN || key == Keyboard.KEY_SPACE)))) {
			int cols = listW - 6 >= 330 ? 3 : 2;
			int n = cardOrder.size();
			if (key == Keyboard.KEY_RETURN) {
				openPage(cardOrder.get(focusCard));
			} else if (key == Keyboard.KEY_SPACE) {
				Module m = cardOrder.get(focusCard);
				if (!m.isAlwaysOn() && !m.isBlockedByServer() && m.providedBy() == null) {
					m.setUserEnabled(!m.isUserEnabled());
					SwoopCore.saveConfig();
				}
			} else if (focusCard < 0) {
				focusCard = 0;
			} else {
				int d = key == Keyboard.KEY_LEFT ? -1 : key == Keyboard.KEY_RIGHT ? 1 : key == Keyboard.KEY_UP ? -cols : cols;
				focusCard = Math.max(0, Math.min(n - 1, focusCard + d));
			}
			return;
		}
		if (search.keyPressed(chr, key)) {
			scroll = 0;
			focusCard = -1;
		}
	}

	private void playClick() {
		try {
			com.swoopclient.mc.core.Mc.click(client);
		} catch (Throwable ignored) {
			// Sound is a nicety.
		}
	}

	/** The full Swoop mod's screens, or null with Swoop Core on its own. */
	private static Features features() {
		return SwoopCore.features();
	}

	private void close() {
		ScreenTransition.markBack();
		// A title screen parent is rebuilt, so it matches the theme just chosen.
		boolean titleParent = parent != null && Theme.isTitleScreen(parent);
		client.setScreen(titleParent ? null : parent);
	}

	@Override
	public boolean shouldPauseGame() {
		return parent != null && !(features() != null && features().isHudEditor(parent));
	}

	/** Cycle to the next style (see {@link #switchTheme(UiTheme)}). */
	public void switchTheme() {
		switchTheme(Theme.current().next());
	}

	/**
	 * Switch to {@code next}. Going to the Minecraft style offers to turn off the Swoop pack,
	 * but only if Swoop turned it on; packs the player enabled are never touched.
	 */
	public void switchTheme(UiTheme next) {
		if (next == Theme.current()) {
			return;
		}
		Theme.set(next);
		if (next == UiTheme.CLASSIC && features() != null && features().shouldOfferPackDisable(client)) {
			client.setScreen(new ConfirmScreen(this,
					"Turn off the Swoop resource pack too?",
					"Swoop turned it on for you. Turn it off to see plain Minecraft menus, or keep it for Swoop-styled menus.",
					"Turn it off", "Keep it", OFFER_PACK_OFF));
			return;
		}
		init(); // redraw in the new theme
	}

	@Override
	public void confirmResult(boolean yes, int id) {
		if (id == OFFER_PACK_OFF && yes) {
			features().disablePack(client);
		}
		client.setScreen(this);
	}

	/** A clickable area from the last frame. */
	private final class Hit {
		final boolean listed = drawingList;
		final int x;
		final int y;
		final int w;
		final int h;
		final Runnable left;
		Runnable right;
		boolean slider;

		Hit(int x, int y, int w, int h, Runnable left) {
			this.x = x;
			this.y = y;
			this.w = w;
			this.h = h;
			this.left = left;
		}

		Hit right(Runnable r) {
			this.right = r;
			return this;
		}

		Hit slider() {
			this.slider = true;
			return this;
		}
	}
}
