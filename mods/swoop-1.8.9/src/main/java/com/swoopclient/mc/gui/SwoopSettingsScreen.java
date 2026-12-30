package com.swoopclient.mc.gui;

import com.swoopclient.mc.core.Mc;

import com.mojang.blaze3d.platform.GlStateManager;
import com.swoopclient.common.Brand;
import com.swoopclient.common.Category;
import com.swoopclient.common.Glyph;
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
	/** The Minecraft style's column of section buttons (the other styles have {@link UiStyle#rail}). */
	private static final int SIDEBAR_W = 88;
	private static final int CONTROL_W = 112;

	/** The panel's sections, in the sidebar. */
	public enum Section {
		MODS("Mods", Glyph.MODS),
		HUD("HUD", Glyph.HUD),
		PROFILES("Profiles", Glyph.PROFILES),
		FRIENDS("Friends", Glyph.FRIENDS),
		PREFERENCES("Settings", Glyph.SETTINGS);

		private final String label;
		private final Glyph icon;

		Section(String label, Glyph icon) {
			this.label = label;
			this.icon = icon;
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
	/** The search box: in the header, or on a row of its own in the Minecraft style. */
	private int searchX;
	private int searchY;
	private int searchW;
	/** Whether the header has room for the page's title. */
	private boolean titled;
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
	private final Map<Object, Tween> tileAnim = new java.util.HashMap<Object, Tween>();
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
		search = Mc.textField(0, textRenderer, searchX + (swoop() ? 20 : 2), searchY + (swoop() ? 4 : 2),
				searchW - (swoop() ? 26 : 4), swoop() ? 10 : 16);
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
		boolean own = swoop();
		pw = Math.min(width - 16, own ? 520 : 440);
		ph = Math.min(height - 16, own ? 320 : 300);
		px = (width - pw) / 2;
		py = (height - ph) / 2;
		laidOutTop = features() != null && features().settingsTabsOnTop();
		if (!own) {
			// Minecraft's style: vanilla's buttons down the side (or on top), search above the list.
			listX = laidOutTop ? px + 8 : px + 8 + SIDEBAR_W + 8;
			listW = px + pw - 8 - listX;
			searchX = listX;
			searchW = listW;
			searchY = py + 32 + (laidOutTop ? 24 : 0);
			listY = searchY + 26;
			listH = py + ph - 8 - listY;
			return;
		}
		listX = px + (laidOutTop ? 0 : UiStyle.RAIL_W) + 10;
		listW = px + pw - 10 - listX;
		// One header row: the title, search, and the buttons on the right.
		int buttons = headerButton("Done") + (features() == null ? 0 : headerButton("Edit HUD") + 4);
		int title = 0;
		if (laidOutTop) {
			title = 22 + UiStyle.titleWidth("Swoop");
		} else {
			for (Section s : sections()) {
				title = Math.max(title, UiStyle.titleWidth(s.label()));
			}
		}
		titled = listW - buttons - title - 22 >= 96;
		searchX = listX + (titled ? title + 12 : 0);
		searchW = listX + listW - buttons - 8 - searchX;
		searchY = py + 9;
		listY = py + 36 + (laidOutTop ? 28 : 0);
		listH = py + ph - 11 - listY;
	}

	/** How wide a button in the header is. */
	private int headerButton(String label) {
		return UiText.width(textRenderer, label, UiText.Face.STRONG) + 16;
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
		UiStyle.panel(px, py, pw, ph);
		if (!swoop()) {
			UiText.text(textRenderer, "Swoop", px + 10, py + 11, 0xFFFFFF, true);
		} else if (laidOutTop) {
			if (titled) {
				mark(listX, py + 10);
				UiStyle.title("Swoop", listX + 22, py + 10, Brand.TEXT);
			}
		} else {
			UiStyle.rail(px, py, ph);
			mark(px + (UiStyle.RAIL_W - 16) / 2, py + 10);
			if (titled) {
				UiStyle.title(query().isEmpty() ? section.label() : "Search", listX, py + 10, Brand.TEXT);
			}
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

	/** Swoop's bird. */
	private static void mark(int x, int y) {
		SwoopMark.drawSmooth(x, y, 16, 0, Brand.TEXT);
	}

	private void headerButtons(int mx, int my) {
		boolean own = swoop();
		int h = own ? 18 : ClassicUi.BUTTON_H;
		int y = py + (own ? 9 : 4);
		int x = own ? listX + listW : px + pw - 8;
		if (own || laidOutTop) {
			// Minecraft's style has Done under its column of sections instead.
			int dw = headerButton("Done");
			x -= dw;
			button(x, y, dw, h, "Done", true, mx, my, new Runnable() {
				@Override
				public void run() {
					close();
				}
			});
			x -= 4;
		}
		// The HUD editor is the full Swoop mod's; with Swoop Core alone it's left out.
		final Features features = features();
		if (features != null) {
			int ew = headerButton("Edit HUD");
			x -= ew;
			button(x, y, ew, h, "Edit HUD", false, mx, my, new Runnable() {
				@Override
				public void run() {
					features.openHudEditor(client.world != null && parent == null ? null : SwoopSettingsScreen.this);
				}
			});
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
		int x = px + (swoop() ? 10 : 8);
		int y = py + (swoop() ? 36 : 32);
		int h = swoop() ? 20 : ClassicUi.BUTTON_H;
		boolean searching = !query().isEmpty();
		List<Section> secs = sections();
		int gap = 3;
		int natural = 0;
		for (Section c : secs) {
			natural += UiText.width(textRenderer, c.label()) + 16;
		}
		natural += gap * (secs.size() - 1);
		int extra = (pw - 2 * (x - px) - natural) / Math.max(1, secs.size());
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
			UiStyle.well(x, y, pw - 2 * (x - px), h);
			if (!searching && !Float.isNaN(targetX)) {
				Draw.block(Math.round(topTabX.get()), y, Math.round(topTabW.get()), h, 2, Brand.ACCENT, Brand.ACCENT_EDGE);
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

	/** The sections: an icon rail like the launcher's, or vanilla buttons in the Minecraft style. */
	private void sidebar(int mx, int my) {
		if (!swoop()) {
			classicSidebar(mx, my);
			return;
		}
		List<Section> secs = sections();
		boolean searching = !query().isEmpty();
		int w = UiStyle.RAIL_W - 8;
		int x = px + 4;
		int top = py + 34;
		int gap = 2;
		// As tall as an icon over its name; only the icon where the window is too low for that.
		int h = Math.min(32, (ph - 34 - 9 - gap * (secs.size() - 1)) / Math.max(1, secs.size()));
		boolean named = h >= 28;
		int at = secs.indexOf(section);
		float target = top + at * (h + gap);
		// The highlight glides to the active section (and goes while searching).
		if (Float.isNaN(tabIndicator.target()) || railItem != h) {
			tabIndicator.snap(target);
			railItem = h;
		} else {
			tabIndicator.animateTo(target, Motion.MEDIUM);
		}
		int iy = Math.round(tabIndicator.get());
		for (int i = 0; i < secs.size(); i++) {
			final Section c = secs.get(i);
			int y = top + i * (h + gap);
			boolean hov = in(mx, my, x, y, w, h);
			float hv = anim(hoverAnim, c, false).toggle(hov && (searching || i != at), Motion.HOVER).get();
			if (hv > 0.01f) {
				Draw.rounded(x, y, w, h, Brand.withAlpha(Brand.MUTED, hv));
			}
			railItem(c, x, y, w, h, named, Ease.lerpColor(Brand.TEXT_MUTED, Brand.TEXT, hv));
			hits.add(new Hit(x, y, w, h, new Runnable() {
				@Override
				public void run() {
					go(c);
				}
			}));
		}
		if (searching) {
			return;
		}
		// Two-tone: inside the gliding highlight the items are drawn dark, outside light, split
		// exactly at its edge, so every one stays readable while it moves.
		Draw.block(x, iy, w, h, 2, Brand.ACCENT, Brand.ACCENT_EDGE);
		scissor(x, Math.round(iy + enterOffset), w, h - 2);
		for (int i = 0; i < secs.size(); i++) {
			railItem(secs.get(i), x, top + i * (h + gap), w, h, named, Brand.ON_ACCENT);
		}
		GL11.glDisable(GL11.GL_SCISSOR_TEST);
	}

	/** The rail items' height last frame: when the window changes, the highlight goes along at once. */
	private int railItem;

	/** One section on the rail: its icon, its name below, and a count of friends online. */
	private void railItem(Section c, int x, int y, int w, int h, boolean named, int color) {
		int ix = x + (w - c.icon.width()) / 2;
		int iy = named ? y + 5 : y + (h - 2 - c.icon.height()) / 2;
		Draw.glyph(c.icon, ix, iy, color);
		if (named) {
			int lw = UiText.width(textRenderer, c.label(), UiText.Face.LABEL);
			UiText.text(textRenderer, c.label(), x + (w - lw) / 2, iy + 14, color, UiText.Face.LABEL);
		}
		int online = c == Section.FRIENDS ? onlineFriends() : 0;
		if (online > 0) {
			UiText.text(textRenderer, online > 9 ? "9+" : Integer.toString(online), ix + 14, iy - 2, color == Brand.ON_ACCENT ? color : Brand.OK, false);
		}
	}

	private void classicSidebar(int mx, int my) {
		int x = px + 8;
		int y = py + 34;
		int h = ClassicUi.BUTTON_H;
		boolean searching = !query().isEmpty();
		for (final Section c : sections()) {
			boolean active = !searching && c == section;
			ClassicUi.button(client, x, y, SIDEBAR_W, c.label(), active ? 0 : in(mx, my, x, y, SIDEBAR_W, h) ? 2 : 1);
			hits.add(new Hit(x, y, SIDEBAR_W, h, new Runnable() {
				@Override
				public void run() {
					go(c);
				}
			}));
			y += h + 3;
		}
		button(x, py + ph - 8 - h, SIDEBAR_W, h, "Done", true, mx, my, new Runnable() {
			@Override
			public void run() {
				close();
			}
		});
	}

	private void searchBox() {
		int y = searchY;
		if (swoop()) {
			UiStyle.well(searchX, y, searchW, 18);
			Draw.glyph(Glyph.SEARCH, searchX + 6, y + 5, Brand.TEXT_MUTED);
		}
		field(search);
		if (search.getText().isEmpty()) {
			UiText.text(textRenderer, searchHint(), Mc.fieldX(search) + (swoop() ? 3 : 4), Mc.fieldY(search) + (swoop() ? 1 : 4),
					swoop() ? Brand.withAlpha(Brand.TEXT_MUTED, 0.7f) : 0x707070, false);
		}
	}

	/**
	 * A text field's text and caret in the launcher's face. While part of it is selected, or the
	 * caret is inside it, the game draws it (its clicks and selection go by its own font).
	 */
	private void field(TextFieldWidget f) {
		String s = f.getText();
		if (!swoop() || !f.isFocused() || f.getCursor() != s.length() || !f.getSelectedText().isEmpty()) {
			f.render();
			return;
		}
		int max = f.getInnerWidth() - 4;
		while (!s.isEmpty() && UiText.width(textRenderer, s) > max) {
			s = s.substring(1);
		}
		int x = Mc.fieldX(f);
		int y = Mc.fieldY(f);
		UiText.text(textRenderer, s, x, y + 1, Brand.TEXT, false);
		if (System.nanoTime() / 500_000_000L % 2 == 0) {
			Draw.rect(x + (s.isEmpty() ? 0 : UiText.width(textRenderer, s) + 1), y, 1, 10, Brand.TEXT);
		}
	}

	/** What the empty search box says: as much as fits. */
	private String searchHint() {
		int room = searchW - 30;
		String hint = "Search mods and settings";
		return UiText.width(textRenderer, hint) <= room ? hint : "Search";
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

		scissor(listX - 1, listY - 1, listW + 2, listH + 1);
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
			// Settings slide open under their module: its card grows while their rows fade in.
			Tween oa = anim(openAnim, m, open);
			if (typed || searching) {
				oa.snap(open ? 1 : 0);
			} else {
				oa.toggle(open, Motion.MEDIUM);
			}
			float f = hasVisibleSettings(m) ? oa.get() : 0;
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
			y = moduleRow(m, y, open, Math.round(full[0] * f), mx, inList ? my : -1000);
			if (f > 0.001f) {
				int top = y;
				int hitsBefore = hits.size();
				boolean partial = f < 0.999f;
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
			y += swoop() ? 8 : 2;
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
			if (swoop()) {
				Draw.rect(listX + listW - 1, by, 2, bar, Brand.LIFT_STRONG);
			} else {
				Draw.rect(listX + listW - 2, listY, 2, listH, 0x40000000);
				Draw.rect(listX + listW - 2, by, 2, bar, 0xFFC0C0C0);
			}
		}
	}

	/** Preferences: the interface theme and (with the full mod) the menu layouts. */
	private int preferencesBlock(int y, int mx, int my) {
		int x = listX;
		int w = listW - 6;
		y += 2;
		strong("Style", x + 1, y, UiStyle.text());
		y += 14;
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
			int cx = columnX(i, styles.length, w, gap);
			int cardW = columnX(i + 1, styles.length, w, gap) - gap - cx;
			boolean on = t == Theme.current();
			boolean hov = in(mx, my, cx, y, cardW, h);
			int nameColor;
			int descColor;
			if (swoop()) {
				float hv = anim(hoverAnim, t, false).toggle(hov && !on, Motion.HOVER).get();
				if (on) {
					UiStyle.ring(cx, y, cardW, h, 1);
				}
				UiStyle.card(cx, y, cardW, h, hv);
				nameColor = Brand.TEXT;
				descColor = Brand.TEXT_MUTED;
			} else {
				Draw.rect(cx, y, cardW, h, on ? 0x80FFFFFF : hov ? 0x50000000 : 0x30000000);
				nameColor = on ? 0x202020 : 0xFFFFFF;
				descColor = on ? 0x404040 : 0xA0A0A0;
			}
			strong(t.label(), cx + 8, y + 6, nameColor);
			int ly = y + 18;
			for (String line : wrap(t.description(), cw - 16, 3)) {
				text(line, cx + 8, ly, descColor);
				ly += 10;
			}
			hits.add(new Hit(cx, y, cardW, h, new Runnable() {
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
		int h = swoop() ? 17 : 14;
		List<Category> cats = new ArrayList<Category>();
		cats.add(null);
		for (Category c : Category.values()) {
			if (!modsIn(c).isEmpty()) {
				cats.add(c);
			}
		}
		for (final Category c : cats) {
			String label = c == null ? "All" : c.label();
			int w = UiStyle.tabWidth(label);
			if (x + w > listX + listW - 6 && x > listX) {
				x = listX;
				y += h + 3;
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
		int rowH = bh + 16;
		// An invite waiting (its toast is still up).
		com.swoopclient.common.social.Toast invite = Social.pendingInvite();
		if (invite != null) {
			card(x, y, w, rowH, mx, my);
			strong(ellipsize(invite.title(), w - 80), x + 10, y + rowH / 2 - 9, UiStyle.text());
			text(ellipsize(invite.body() == null ? "their server" : invite.body(), w - 80), x + 10, y + rowH / 2 + 1, UiStyle.muted());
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
				field(editField);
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
			strong(ellipsize(name, w - 90), x + 10, y + rowH / 2 - 9, UiStyle.text());
			text(ellipsize(f.where(), w - 90), x + 10, y + rowH / 2 + 1, UiStyle.muted());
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
		UiStyle.card(x, y, w, h, hov ? 1 : 0);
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
		y += 7;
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
		String offLabel = "Use none";
		int ow = UiText.width(textRenderer, offLabel) + 16;
		String importLabel = "Import from clipboard";
		if (nw + ow + UiText.width(textRenderer, importLabel) + 36 > w) {
			importLabel = "Import";
		}
		int iw = UiText.width(textRenderer, importLabel) + 16;
		button(x + nw + 6, y, iw, bh, importLabel, false, mx, my, new Runnable() {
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
			int h = 37 + rows * (ah + 4);
			boolean hov = in(mx, my, x, y, w, h);
			UiStyle.card(x, y, w, h, anim(hoverAnim, "profile:" + p.id(), false).toggle(hov, Motion.HOVER).get());
			// Name: click to rename.
			String nameKey = "name:" + p.id();
			if (nameKey.equals(editing)) {
				placeField(x + 10, y + 6, Math.min(160, w - 140));
				field(editField);
			} else {
				String nm = ellipsize(p.name(), w - 150);
				strong(nm, x + 10, y + 7, UiStyle.text());
				int nmw = swoop() ? UiText.width(textRenderer, nm, UiText.Face.STRONG) : UiText.width(textRenderer, nm);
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
				field(editField);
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
			int ay = y + 35;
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
		sb.setCharAt(0, Character.toUpperCase(sb.charAt(0)));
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
		int th = Math.max(24, (w - gap * (count - 1)) / count * 9 / 16);
		for (final com.swoopclient.common.menus.MenuScreen screen : com.swoopclient.common.menus.MenuScreen.values()) {
			strong(screen.label(), x + 1, y + 3, UiStyle.text());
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
				int tx = columnX(i, count, w, gap);
				int tw = columnX(i + 1, count, w, gap) - gap - tx;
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
		Draw.glyph(Glyph.BACK, x + 2, y + 4, c);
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
		int cols = columns();
		int cw = (w - gap * (cols - 1)) / cols;
		// The icon, name and switch, then the description (up to three lines: the grid is as tall
		// as its longest needs).
		int lines = 2;
		for (Module m : modules) {
			lines = Math.max(lines, wrap(cardText(m), cw - (swoop() ? 16 : 28), 3).size());
		}
		int ch = 8 + UiStyle.TILE + 6 + lines * 10 + 6;
		long since = tabChangedAt != 0 ? tabChangedAt : openedAt;
		for (int i = 0; i < modules.size(); i++) {
			final Module m = modules.get(i);
			cardOrder.add(m);
			int cx = columnX(i % cols, cols, w, gap);
			int cardW = columnX(i % cols + 1, cols, w, gap) - gap - cx;
			int cy = y + (i / cols) * (ch + gap);
			if (cy > listY + listH || cy + ch < listY) {
				continue; // scrolled out of sight
			}
			// Cards rise in one after another when a page opens (instant with Reduce motion).
			float in = swoop() ? Motion.progress(since, Math.min(i, 12) * 22, Motion.MEDIUM) : 1;
			boolean staggering = in < 0.999f;
			if (staggering) {
				Draw.pushAlpha(in);
				GlStateManager.pushMatrix();
				GlStateManager.translate(0, (1 - in) * 6, 0);
			}
			boolean hov = in(mx, my, cx, cy, cardW, ch);
			boolean focused = i == focusCard;
			boolean blocked = m.isBlockedByServer();
			String provider = m.providedBy();
			boolean fav = favourites.contains(m.id());
			if (focused) {
				UiStyle.ring(cx, cy, cardW, ch, 1);
			}
			UiStyle.card(cx, cy, cardW, ch, anim(hoverAnim, m, false).toggle(hov || focused, Motion.HOVER).get());
			boolean dimmed = blocked || provider != null;
			icon(m, cx + (swoop() ? 8 : 4), cy + 8);
			// The card opens the module's page; the star and the switch are their own targets.
			hits.add(new Hit(cx, cy, cardW, ch, new Runnable() {
				@Override
				public void run() {
					openPage(m);
				}
			}));
			int right = cx + cardW - 8;
			int controlW = swoop() ? UiStyle.SWITCH_W : 28;
			int ctrlY = cy + 8 + (UiStyle.TILE - controlH()) / 2;
			if (blocked) {
				right -= Glyph.LOCK.width();
				Draw.glyph(Glyph.LOCK, right, cy + 13, UiStyle.muted());
				right -= 5;
			} else if (!m.isAlwaysOn() && provider == null) {
				right -= controlW;
				toggle(m, right, ctrlY, controlW, m.isUserEnabled(), mx, my, new Runnable() {
					@Override
					public void run() {
						m.setUserEnabled(!m.isUserEnabled());
						SwoopCore.saveConfig();
					}
				});
				right -= 5;
			}
			// The star: always there on a favourite, and on the card under the pointer.
			int starX = swoop() ? right - Glyph.STAR.width() : cx + cardW - 6 - Glyph.STAR.width();
			int starY = swoop() ? cy + 13 : cy + ch - 6 - Glyph.STAR.height();
			boolean starHov = in(mx, my, starX - 2, starY - 3, 13, 15);
			boolean starred = fav || hov || focused;
			if (starred) {
				Draw.glyph(fav ? Glyph.STAR : Glyph.STAR_EMPTY, starX, starY, starHov ? UiStyle.hover() : fav ? UiStyle.highlight() : UiStyle.muted());
			}
			hits.add(new Hit(starX - 2, starY - 3, 13, 15, new Runnable() {
				@Override
				public void run() {
					toggleFavourite(m);
				}
			}));
			int nameX = cx + UiStyle.TILE + (swoop() ? 12 : 7);
			strong(ellipsize(m.name(), (swoop() && starred ? starX - 2 : right) - nameX), nameX, cy + 14, dimmed ? UiStyle.muted() : UiStyle.text());
			int line = 0;
			for (String part : wrap(cardText(m), cw - (swoop() ? 16 : 28), 3)) {
				text(part, cx + 8, cy + 8 + UiStyle.TILE + 6 + line++ * 10, blocked ? UiStyle.danger() : UiStyle.muted());
			}
			if (staggering) {
				GlStateManager.popMatrix();
				Draw.popAlpha();
			}
		}
		int rows = (modules.size() + cols - 1) / cols;
		return y + rows * (ch + gap);
	}

	/** How many cards fit side by side. */
	private int columns() {
		return listW - 6 >= (swoop() ? 420 : 330) ? 3 : listW - 6 >= 250 ? 2 : 1;
	}

	/** Where column {@code i} of {@code n} starts, the last one ending exactly at the right edge. */
	private int columnX(int i, int n, int w, int gap) {
		return listX + i * (w + gap) / n;
	}

	/** A module's icon in its tile, both lit while the module does something. */
	private void icon(Module m, int x, int y) {
		boolean live = m.isActive() || m.isAlwaysOn();
		float on = anim(tileAnim, m.id(), live).toggle(live, Motion.SMALL).get();
		UiStyle.tile(x, y, on);
		int alpha = Math.round(Ease.lerp(0x80, 0xFF, on));
		ModuleIcons.draw(m, x + (UiStyle.TILE - 16) / 2, y + (UiStyle.TILE - 16) / 2, 16, alpha << 24 | 0xFFFFFF);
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

	/** Break {@code s} into at most {@code lines} lines of {@code width}, ellipsizing the last. */
	private List<String> wrap(String s, int width, int lines) {
		// The same few texts every frame: measured once.
		String key = width + "/" + lines + (Draw.smooth() ? "/s/" : "/") + s;
		List<String> known = wrapped.get(key);
		if (known == null) {
			if (wrapped.size() > 400) {
				wrapped.clear();
			}
			known = wrapNow(s, width, lines);
			wrapped.put(key, known);
		}
		return known;
	}

	private final Map<String, List<String>> wrapped = new java.util.HashMap<String, List<String>>();

	private List<String> wrapNow(String s, int width, int lines) {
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
		scissor(listX - 1, top, listW + 2, bottom - top);
	}

	private void restoreListClip() {
		scissor(listX - 1, listY - 1, listW + 2, listH + 1);
	}

	private static boolean hasVisibleSettings(Module m) {
		for (Setting<?> s : m.settings()) {
			if (s.isShown()) {
				return true;
			}
		}
		return false;
	}

	/** One module across the list, its card tall enough for the {@code below} pixels of settings under it. */
	private int moduleRow(final Module m, int y, boolean open, int below, int mx, int my) {
		int x = listX;
		int w = listW - 6;
		boolean blocked = m.isBlockedByServer();
		int controlW = 44;
		String desc = blocked ? blockedReason(m) : m.providedBy() != null ? "Provided by " + m.providedBy() : m.description();
		// Two lines in a list; on the module's own page all of it (a server's whole reason too).
		List<String> descLines = wrap(desc, w - 44 - controlW - 10, m.id().equals(peek) ? 4 : 2);
		int h = (swoop() ? 34 : 26) + Math.max(0, descLines.size() - 1) * 10;
		boolean hov = in(mx, my, x, y, w, h);
		float hv = anim(hoverAnim, m, false).toggle(hov && !open, Motion.HOVER).get();
		if (swoop()) {
			UiStyle.card(x, y, w, h + below + 2, hv);
			if (below > 0) {
				Draw.rect(x + 10, y + h - 1, w - 20, 1, Brand.RULE);
			}
		} else {
			UiStyle.card(x, y, w, h, hv);
		}
		int nameColor = blocked ? UiStyle.muted() : UiStyle.text();
		icon(m, x + 8, y + (h - UiStyle.TILE) / 2);
		int textX = x + 8 + UiStyle.TILE + 8;
		int ty = swoop() ? y + 8 : y + 3;
		strong(m.name(), textX, ty, nameColor);
		if (hasVisibleSettings(m) && !m.id().equals(peek)) {
			chevron(textX + UiText.width(textRenderer, m.name(), UiText.Face.STRONG) + 5, ty + 2, open, UiStyle.muted());
		}
		for (int i = 0; i < descLines.size(); i++) {
			text(descLines.get(i), textX, ty + 11 + i * 10,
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
			Draw.glyph(Glyph.LOCK, cx + controlW - 10, y + h / 2 - 5, UiStyle.muted());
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
		String cut = s;
		int room = width - UiText.width(textRenderer, "...");
		while (!cut.isEmpty() && UiText.width(textRenderer, cut) > room) {
			cut = cut.substring(0, cut.length() - 1);
		}
		int space = cut.lastIndexOf(' ');
		if (space > cut.length() / 2) {
			cut = cut.substring(0, space);
		}
		cut = cut.trim();
		while (cut.endsWith(".") || cut.endsWith(",")) {
			cut = cut.substring(0, cut.length() - 1);
		}
		return cut + "...";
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
		int x = listX + (swoop() ? 8 : 14);
		int w = listW - 6 - (swoop() ? 8 : 14);
		int h = swoop() ? 20 : 22;
		boolean hov = in(mx, my, x, y, w, h);
		if (swoop() && hov) {
			Draw.rounded(x - 3, y, w - 2, h, Brand.MUTED);
		}
		text(s.name(), x + 2, y + (h - 8) / 2, swoop() ? hov ? Brand.TEXT : Ease.lerpColor(Brand.TEXT_MUTED, Brand.TEXT, 0.5f) : 0xC0C0C0);
		// Narrower in a small window, where the name needs the room.
		int control = Math.max(72, Math.min(CONTROL_W, w - 20 - UiText.width(textRenderer, s.name())));
		int cx = x + w - 10 - control;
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
			slider((NumberSetting) s, cx, cy, control, mx, my);
		} else if (s instanceof EnumSetting) {
			final EnumSetting e = (EnumSetting) s;
			int cw = control;
			for (String l : e.labels()) {
				cw = Math.max(cw, Math.min(w / 2, UiText.width(textRenderer, l) + 28));
			}
			cycler(e, x + w - 10 - cw, cy, cw, mx, my);
		} else if (s instanceof ColorSetting) {
			final ColorSetting c = (ColorSetting) s;
			swatch(c, cx, cy, control, mx, my);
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
			keyBox(cx, cy, control, label, capturing == k, mx, my, new Runnable() {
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
			Draw.rounded(x, y, w, 12, hov ? Brand.LIFT_STRONG : Brand.LIFT);
			String l = ellipsize(e.label(), w - 20);
			UiText.text(textRenderer, l, x + (w - UiText.width(textRenderer, l)) / 2, y + 2, Brand.TEXT, false);
			UiText.text(textRenderer, "<", x + 4, y + 2, hov ? Brand.ACCENT : Brand.TEXT_MUTED, false);
			UiText.text(textRenderer, ">", x + w - 9, y + 2, hov ? Brand.ACCENT : Brand.TEXT_MUTED, false);
		} else {
			ClassicUi.button(client, x, y, w, e.label(), hov ? 2 : 1);
		}
		hits.add(new Hit(x, y, w, controlH(), next).right(prev));
	}

	/** The key a setting is bound to; a click waits for the next one. */
	private void keyBox(int x, int y, int w, String label, boolean waiting, int mx, int my, Runnable action) {
		if (!swoop()) {
			button(x, y, w, controlH(), label, waiting, mx, my, action);
			return;
		}
		boolean hov = in(mx, my, x, y, w, 12);
		Draw.rounded(x, y, w, 12, waiting ? Brand.ACCENT : hov ? Brand.LIFT_STRONG : Brand.LIFT);
		String l = ellipsize(label, w - 8);
		UiText.text(textRenderer, l, x + (w - UiText.width(textRenderer, l)) / 2, y + 2, waiting ? Brand.ON_ACCENT : Brand.TEXT, false);
		hits.add(new Hit(x, y, w, 12, action));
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
			Draw.rounded(x, y, w, 12, hov || openColor == c ? Brand.LIFT_STRONG : Brand.LIFT);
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
			UiStyle.well(sx - 4, y - 2, CONTROL_W + 8, h);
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
			int cols = columns();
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
