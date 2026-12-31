package com.swoopclient.mc.hud;

import com.swoopclient.mc.gui.UiStyle;
import com.swoopclient.mc.gui.UiText;
import com.swoopclient.mc.core.SwoopCore;
import com.swoopclient.common.Brand;
import com.swoopclient.common.motion.Motion;
import com.swoopclient.common.motion.Spring;
import com.swoopclient.common.motion.Tween;
import com.swoopclient.mc.gui.SwoopButton;
import com.swoopclient.mc.gui.SwoopSettingsScreen;
import com.swoopclient.mc.gui.Backdrop;
import com.swoopclient.mc.gui.Draw;
import com.swoopclient.mc.gui.BaseScreen;
import com.swoopclient.mc.platform.Mc;
import com.swoopclient.mc.platform.Keys;
import net.minecraft.client.gui.screens.Screen;

import java.util.List;

/**
 * Edit mode (Right Shift in a world) and the HUD editor: the game keeps running, blurred
 * behind, with the HUD editable in place, and a bar along the bottom for Mods, Profiles (with a
 * quick switcher), Settings, Style, Reset and Done. Spec: docs/rshift-menu.md.
 *
 * <p>Drag HUD elements into place. They snap to the screen's edges and centre and to each other
 * (hold Shift to place freely), the scroll wheel resizes, right-click opens an element's
 * settings, and arrow keys nudge the selected one by a pixel.
 */
public class HudEditorScreen extends BaseScreen implements com.swoopclient.mc.gui.Blur.Wanted, com.swoopclient.mc.gui.MenuKey {
	private static final int SNAP = 4;
	private static final int MODULES = 1;
	private static final int RESET = 2;
	private static final int DONE = 3;
	private static final int STYLE = 4;
	private static final int PROFILES = 5;
	private static final int SETTINGS = 6;
	/** How long the hint line stays before it fades. */
	private static final long HINT_MS = 4000;
	private static final int TILE_W = 84;
	private static final int TILE_H = 46;

	private HudModule selected;
	private HudModule dragging;
	private float grabX;
	private float grabY;
	/** Guides of the current snap, or NaN for none. */
	private float guideX = Float.NaN;
	private float guideY = Float.NaN;
	private boolean confirmReset;
	/** The style picker is open. */
	private boolean picking;
	private final java.util.List<int[]> tiles = new java.util.ArrayList<int[]>();
	private int[] applyAll;
	private int[] customise;
	private int[] closePicker;

	// Motion. Elements are drawn where a spring says, chasing their saved position: dragging
	// still tracks the pointer, but snapping to a guide glides the last few pixels instead of
	// teleporting. Picking one up lifts it a little; guides fade; the style picker scales in.
	private final java.util.Map<HudModule, Spring[]> springs = new java.util.IdentityHashMap<HudModule, Spring[]>();
	private final java.util.Map<HudModule, Tween> lift = new java.util.IdentityHashMap<HudModule, Tween>();
	private final Tween guideXAlpha = new Tween(0);
	private final Tween guideYAlpha = new Tween(0);
	private float lastGuideX;
	private float lastGuideY;
	private final Tween pickerOpen = new Tween(0);
	private final Tween tagAlpha = new Tween(0);
	private HudModule tagFor;
	private final SwoopButton[] pickerButtons = new SwoopButton[3];
	private final int[] pickerWidths = new int[3];

	public HudEditorScreen(Screen parent) {
		super("Edit HUD", parent);
	}

	private final long openedAt = Motion.nanos();
	/** The profile switcher above the Profiles button is open. */
	private boolean switcher;
	private final Tween switcherOpen = new Tween(0);
	private final java.util.List<Object[]> switcherRows = new java.util.ArrayList<Object[]>();
	/** Where the bar goes (its top edge); see placeBar. */
	private int barY;
	/** The bar moved to the top edge: HUD elements are under its usual place at the bottom. */
	private boolean barTop;
	/** The bar's y as drawn, following barY when it changes sides. */
	private Spring barShown;
	/** The strip behind the bar as drawn this frame: x, y, width, height. */
	private final int[] strip = new int[4];

	/** Where to draw {@code m} this frame: its saved place, reached by a spring. */
	private float[] shownAt(HudModule m, float[] out) {
		float l = m.left(client, width, true);
		float t = m.top(client, height, true);
		Spring[] s = springs.get(m);
		if (s == null) {
			s = new Spring[] {Spring.snappy(l), Spring.snappy(t)};
			springs.put(m, s);
		}
		out[0] = s[0].update(l);
		out[1] = s[1].update(t);
		return out;
	}

	private final float[] at = new float[2];

	@Override
	protected void init() {
		buttons.clear();
		com.swoopclient.common.profiles.Profile active = com.swoopclient.mc.core.Profiles.store().active();
		String profile = active == null ? "Profiles" : active.name();
		if (UiText.width(profile) > 76) {
			profile = Mc.trimToWidth(profile, 70) + "..";
		}
		String[] labels = {"Mods", profile, "Settings", "Style", confirmReset ? "Reset all?" : "Reset", "Done"};
		int[] ids = {MODULES, PROFILES, SETTINGS, STYLE, RESET, DONE};
		int gap = 4;
		int sep = 10;
		int pad = 18;
		int min = 48;
		int text = 0;
		for (String l : labels) {
			text += Math.max(min, UiText.width(l) + pad);
		}
		if (text + gap * 5 + sep * 2 > width - 20) {
			// A small window: the same buttons, closer together.
			gap = 2;
			sep = 4;
			pad = 10;
			min = 30;
		}
		int[] ws = new int[labels.length];
		int total = sep * 2;
		for (int i = 0; i < labels.length; i++) {
			ws[i] = Math.max(min, UiText.width(labels[i]) + pad);
			total += ws[i] + (i > 0 ? gap : 0);
		}
		int x = (width - total) / 2;
		barY = barYAt(barTop);
		barShown = null; // a new size or layout: no slide from the old place
		for (int i = 0; i < labels.length; i++) {
			if (i == 3 || i == 5) {
				x += sep; // Mods/Profiles/Settings | Style/Reset | Done
			}
			buttons.add(new SwoopButton(ids[i], x, barY, ws[i], labels[i], ids[i] == DONE));
			x += ws[i] + gap;
		}
		for (SwoopButton b : buttons) {
			b.visible = !picking;
		}
		placeBar();
	}

	private int barYAt(boolean top) {
		return top ? 10 : height - SwoopButton.HEIGHT - 10;
	}

	/** Whether a HUD element is under the bar's strip if the bar's top edge were at {@code y}. */
	private boolean barCovers(int y) {
		SwoopButton first = buttons.get(0);
		SwoopButton last = buttons.get(buttons.size() - 1);
		return coversHud(first.x - 6, y - 5, last.x + last.width - first.x + 12, SwoopButton.HEIGHT + 12);
	}

	/**
	 * The bar stays at the bottom unless HUD elements are there. Then it goes to the top edge if
	 * that's clear, else just above the elements at the bottom (in the lower half), so nothing
	 * being edited hides under it. With no clear place it stays at the bottom and the elements
	 * under it are drawn over it. Not while dragging (the bar would jump about under the
	 * pointer): it settles when the element is dropped.
	 */
	private void placeBar() {
		if (dragging != null || buttons.isEmpty()) {
			return;
		}
		int bottom = barYAt(false);
		barTop = false;
		barY = bottom;
		if (!barCovers(bottom)) {
			return;
		}
		if (!barCovers(barYAt(true))) {
			barTop = true;
			barY = barYAt(true);
			return;
		}
		int raised = raisedBarY(bottom);
		if (raised >= height / 2 && !barCovers(raised)) {
			barY = raised;
		}
	}

	/** Just above every element under the bar at {@code bottom}: its strip ends 3 pixels above them. */
	private int raisedBarY(int bottom) {
		SwoopButton first = buttons.get(0);
		SwoopButton last = buttons.get(buttons.size() - 1);
		int x0 = first.x - 6;
		int x1 = last.x + last.width + 6;
		float highest = height;
		for (HudModule m : shown()) {
			float l = m.left(client, width, true);
			float t = m.top(client, height, true);
			if (l < x1 && l + m.scaledWidth(client, true) > x0 && t + m.scaledHeight(client, true) > bottom - 5) {
				highest = Math.min(highest, t);
			}
		}
		return (int) Math.floor(highest) - SwoopButton.HEIGHT - 10;
	}

	/** Whether the element overlaps the bar's strip as drawn this frame. */
	private boolean overBar(HudModule m) {
		if (picking || buttons.isEmpty()) {
			return false;
		}
		float l = m.left(client, width, true);
		float t = m.top(client, height, true);
		return l < strip[0] + strip[2] && l + m.scaledWidth(client, true) > strip[0]
				&& t < strip[1] + strip[3] && t + m.scaledHeight(client, true) > strip[1];
	}

	private List<HudModule> shown() {
		List<HudModule> out = new java.util.ArrayList<HudModule>();
		for (HudModule m : Hud.all()) {
			if (m.isUserEnabled()) {
				out.add(m);
			}
		}
		return out;
	}

	@Override
	protected void drawBackground() {
		// The backdrop on the title screen (in render); over the world the game stays live,
		// blurred (vanilla's blur, Swoop theme) and lightly dimmed as edit mode opens.
		if (client.level != null && com.swoopclient.mc.gui.Theme.swoop()) {
			com.swoopclient.mc.gui.Blur.behind();
			float in = Motion.progress(openedAt, 0, Motion.MEDIUM);
			Draw.rect(0, 0, width, height, Brand.withAlpha(0xFF000000, (com.swoopclient.mc.gui.Blur.active() ? 0.22f : 0.33f) * in));
		}
	}

	private HudModule at(int mx, int my) {
		List<HudModule> list = shown();
		for (int i = list.size() - 1; i >= 0; i--) {
			HudModule m = list.get(i);
			float l = m.left(client, width, true);
			float t = m.top(client, height, true);
			if (mx >= l && my >= t && mx < l + m.scaledWidth(client, true) && my < t + m.scaledHeight(client, true)) {
				return m;
			}
		}
		return null;
	}

	@Override
	protected void renderScreen(int mouseX, int mouseY, float delta) {
		float in = com.swoopclient.mc.gui.Theme.swoop() ? Motion.progress(openedAt, 0, Motion.MEDIUM) : 1;
		if (client.level == null) {
			Backdrop.render(width, height, mouseX, mouseY);
		}
		// The bar slides in from its edge as edit mode opens, and glides if it changes sides.
		placeBar();
		if (barShown == null) {
			barShown = Spring.snappy(barY);
		}
		int barOffset = Math.round((1 - com.swoopclient.common.motion.Ease.out(in)) * 30) * (barTop ? -1 : 1);
		int by = Math.round(barShown.update(barY)) + barOffset;
		for (SwoopButton b : buttons) {
			b.y = by;
		}
		if (!picking && !buttons.isEmpty()) {
			// A strip behind the bar, so it reads over any world.
			SwoopButton first = buttons.get(0);
			SwoopButton last = buttons.get(buttons.size() - 1);
			strip[0] = first.x - 6;
			strip[1] = by - 5;
			strip[2] = last.x + last.width - first.x + 12;
			strip[3] = SwoopButton.HEIGHT + 12;
			Draw.block(strip[0], strip[1], strip[2], strip[3], 2, Brand.withAlpha(Brand.BG, 0.94f), Brand.withAlpha(Brand.EDGE, 0.94f));
		}
		// Faint centre lines, so the middle is easy to find.
		Draw.rect(width / 2, 0, 1, height, 0x14FFFFFF);
		Draw.rect(0, height / 2, width, 1, 0x14FFFFFF);

		HudModule hover = dragging != null ? dragging : at(mouseX, mouseY);
		// Elements under the bar (when neither edge is clear) are drawn over it, so none is hidden.
		List<HudModule> overBar = new java.util.ArrayList<HudModule>();
		for (HudModule m : shown()) {
			if (overBar(m)) {
				overBar.add(m);
			} else {
				drawElement(m, hover);
			}
		}
		renderButtons(mouseX, mouseY);
		for (HudModule m : overBar) {
			drawElement(m, hover);
		}
		drawOverlays(mouseX, mouseY, hover);
	}

	private void drawElement(HudModule m, HudModule hover) {
		shownAt(m, at);
		float l = at[0];
		float t = at[1];
		int w = Math.round(m.scaledWidth(client, true));
		int h = Math.round(m.scaledHeight(client, true));
		int x = Math.round(l);
		int y = Math.round(t);
		boolean on = m == hover || m == selected;
		Tween up = lift.get(m);
		if (up == null) {
			up = new Tween(0);
			lift.put(m, up);
		}
		float lifted = up.animateTo(m == dragging ? 1 : 0, m == dragging ? Motion.PRESS + 30 : Motion.RELEASE).get();
		if (lifted > 0.01f) {
			// Picked up: a soft shadow below, and the element grows a touch around its centre.
			Draw.rect(x + 1, y + 3, w, h, Brand.withAlpha(0xFF000000, 0.35f * lifted));
			Draw.push();
			Draw.translate(x + w / 2f, y + h / 2f);
			float sc = 1 + 0.05f * lifted;
			Draw.scale(sc, sc);
			Draw.translate(-(x + w / 2f), -(y + h / 2f) - lifted);
		}
		Draw.rect(x - 1, y - 1, w + 2, h + 2, on ? Brand.withAlpha(Brand.ACCENT, 0.18f) : 0x18FFFFFF);
		Hud.drawAt(client, m, l, t, true);
		outline(x - 1, y - 1, w + 2, h + 2, on ? Brand.ACCENT : 0x50FFFFFF);
		if (lifted > 0.01f) {
			Draw.pop();
		}
		if (m.isBlockedByServer()) {
			Draw.rect(x - 1, y - 1, w + 2, h + 2, 0x99000000);
			// Kept inside the element: the short form on narrow ones.
			String blocked = UiText.width("Blocked by server") <= w - 4 ? "Blocked by server" : "Blocked";
			UiText.text(blocked, x + Math.max(0, (w - UiText.width(blocked)) / 2), y + h / 2 - 4, Brand.TEXT_MUTED, false);
		}
	}

	/** Snap guides, the name tag, the how-to line, the profile switcher and the style picker. */
	private void drawOverlays(int mouseX, int mouseY, HudModule hover) {
		// Guides fade in quickly when a snap engages and linger a moment as it lets go.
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

		// The name tag fades in over what's under the pointer, and out after it leaves.
		if (hover != null) {
			tagFor = hover;
		}
		float tag01 = tagAlpha.animateTo(hover != null ? 1 : 0, hover != null ? Motion.HOVER : Motion.SMALL).get();
		if (tagFor != null && tag01 > 0.01f && shown().contains(tagFor)) {
			HudModule th = tagFor;
			String tag = th.name() + " - " + Math.round(th.scale.get() * 100) + "%";
			shownAt(th, at);
			float l = at[0];
			float t = at[1];
			int tw = UiText.width(tag) + 8;
			int tx = Math.max(2, Math.min(width - tw - 2, Math.round(l)));
			int ty = Math.round(t) - 14;
			if (ty < 2) {
				ty = Math.round(t + th.scaledHeight(client, true)) + 3;
			}
			Draw.pushAlpha(tag01);
			Draw.rounded(tx, ty + Math.round((1 - tag01) * 3), tw, 12, Brand.ACCENT);
			UiText.text(tag, tx + 4, ty + Math.round((1 - tag01) * 3) + 2, Brand.ON_ACCENT, false);
			Draw.popAlpha();
		}

		drawHint();
		if (shown().isEmpty()) {
			String none = "No HUD modules are on. Turn some on in HUD modules.";
			UiText.text(none, (width - UiText.width(none)) / 2f, height / 2 - 4, Brand.TEXT, true);
		}
		renderSwitcher(mouseX, mouseY);
		float open = pickerOpen.animateTo(picking ? 1 : 0, picking ? Motion.MEDIUM : Motion.SMALL).get();
		if (open > 0.001f) {
			renderPicker(mouseX, mouseY, open);
		}
	}

	/**
	 * The how-to line. It goes where no HUD element is (the free edge, else just beside the bar)
	 * and fades after a few seconds, so it never sits on the HUD being edited.
	 */
	private void drawHint() {
		float age = Motion.millisSince(openedAt);
		float a = age < HINT_MS ? 1 : Motion.reduced() ? 0 : 1 - Math.min(1, (age - HINT_MS) / 400f);
		if (a <= 0.01f || picking) {
			return;
		}
		String hint = "Drag to move - Scroll to resize - Right-click for settings - Shift to place freely";
		if (UiText.width(hint) > width - 20) {
			hint = "Drag to move - Scroll to resize - Right-click for settings";
		}
		if (UiText.width(hint) > width - 20) {
			hint = "Drag - Scroll to resize - Right-click";
		}
		int hw = UiText.width(hint) + 12;
		int hx = (width - hw) / 2;
		int[] spots = barTop ? new int[] {height - 20, barY + SwoopButton.HEIGHT + 10, height / 2 - 30}
				: new int[] {6, barY - 22, height / 2 - 30};
		int hy = spots[0];
		for (int y : spots) {
			if (!coversHud(hx, y, hw, 14)) {
				hy = y;
				break;
			}
		}
		Draw.pushAlpha(a);
		Draw.rounded(hx, hy, hw, 14, Brand.withAlpha(Brand.BG, 0.85f));
		UiText.text(hint, hx + 6, hy + 3, Brand.TEXT_MUTED, false);
		Draw.popAlpha();
	}

	/** Whether a HUD element on screen overlaps the rectangle. */
	private boolean coversHud(int x, int y, int w, int h) {
		for (HudModule m : shown()) {
			float l = m.left(client, width, true);
			float t = m.top(client, height, true);
			if (l < x + w && l + m.scaledWidth(client, true) > x && t < y + h && t + m.scaledHeight(client, true) > y) {
				return true;
			}
		}
		return false;
	}

	/** The quick profile switcher: a list that unfolds from the Profiles button, away from the edge. */
	private void renderSwitcher(int mx, int my) {
		float f = switcherOpen.animateTo(switcher ? 1 : 0, switcher ? Motion.SMALL + 40 : Motion.SMALL).get();
		switcherRows.clear();
		if (f < 0.01f) {
			return;
		}
		SwoopButton anchor = null;
		for (SwoopButton b : buttons) {
			if (b.id == PROFILES) {
				anchor = b;
			}
		}
		if (anchor == null) {
			return;
		}
		java.util.List<com.swoopclient.common.profiles.Profile> all = com.swoopclient.mc.core.Profiles.cached().all();
		com.swoopclient.common.profiles.Profile active = com.swoopclient.mc.core.Profiles.cached().active();
		java.util.List<Object[]> rows = new java.util.ArrayList<Object[]>();
		for (com.swoopclient.common.profiles.Profile p : all) {
			rows.add(new Object[] {p.name(), p, p == active});
		}
		rows.add(new Object[] {"No profile", null, active == null});
		rows.add(new Object[] {"Manage profiles...", "manage", false});
		int w = 120;
		for (Object[] r : rows) {
			w = Math.max(w, UiText.width((String) r[0]) + 30);
		}
		int rh = 13;
		int h = rows.size() * rh + 6;
		int x = Math.max(4, Math.min(width - w - 4, anchor.x + anchor.width / 2 - w / 2));
		int y = barTop ? anchor.y + SwoopButton.HEIGHT + 6 - Math.round((1 - f) * 6) : anchor.y - h - 6 + Math.round((1 - f) * 6);
		Draw.pushAlpha(f);
		Draw.block(x, y, w, h + 2, 2, Brand.RAISED, Brand.EDGE);
		int ry = y + 3;
		for (Object[] r : rows) {
			boolean hov = mx >= x && mx < x + w && my >= ry && my < ry + rh;
			if (hov) {
				Draw.rounded(x + 2, ry, w - 4, rh, Brand.MUTED);
			}
			boolean on = (Boolean) r[2];
			if (on) {
				Draw.rect(x + 6, ry + 4, 4, 4, Brand.ACCENT);
			}
			int color = "manage".equals(r[1]) ? Brand.ACCENT : on ? Brand.TEXT : Brand.TEXT_MUTED;
			UiText.text((String) r[0], x + 14, ry + 3, hov ? Brand.TEXT : color, false);
			switcherRows.add(new Object[] {x, ry, w, rh, r[1]});
			ry += rh;
		}
		Draw.popAlpha();
	}

	/** A click while the switcher is open: pick a row, or close it. Returns true if handled. */
	private boolean switcherClick(int mx, int my) {
		if (!switcher) {
			return false;
		}
		for (Object[] r : switcherRows) {
			int x = (Integer) r[0];
			int y = (Integer) r[1];
			int w = (Integer) r[2];
			int h = (Integer) r[3];
			if (mx >= x && mx < x + w && my >= y && my < y + h) {
				Object what = r[4];
				switcher = false;
				if ("manage".equals(what)) {
					Mc.setScreen(new SwoopSettingsScreen(this, SwoopSettingsScreen.Section.PROFILES));
				} else {
					com.swoopclient.common.profiles.Profile p = (com.swoopclient.common.profiles.Profile) what;
					com.swoopclient.mc.core.Profiles.use(p == null ? null : com.swoopclient.mc.core.Profiles.store().get(p.id()), "Switched by you");
					init();
				}
				return true;
			}
		}
		switcher = false;
		return true;
	}

	/** Right Shift again leaves edit mode (not while the style picker is open). */
	@Override
	public boolean onMenuKey() {
		if (picking) {
			return false;
		}
		com.swoopclient.mc.gui.ScreenTransition.markBack();
		Mc.setScreen(parent);
		return true;
	}

	/** For automated captures: a key going down, as the game reports it to the screen. */
	public void debugKey(int key) {
		onKey(key);
	}

	/** For automated captures: open or close the profile switcher. */
	public void debugSwitcher(boolean open) {
		switcher = open;
	}

	/** For automated captures: click at (x, y) as the pointer would. */
	public void debugClick(int x, int y) {
		onClick(x, y, 0);
		onRelease(x, y, 0);
	}

	/** For automated captures: the centre of the bar button with this label, or null. */
	public int[] debugButton(String label) {
		for (SwoopButton b : buttons) {
			if (b.message.equals(label) || (label.equals("profiles") && b.id == PROFILES)) {
				return new int[] {b.x + b.width / 2, b.y + SwoopButton.HEIGHT / 2};
			}
		}
		return null;
	}

	/** For automated captures: press, move and release the left button as the pointer would. */
	public void debugPress(int x, int y) {
		onClick(x, y, 0);
	}

	public void debugMove(int x, int y) {
		onDrag(x, y, 0);
	}

	public void debugRelease(int x, int y) {
		onRelease(x, y, 0);
	}

	/** For automated captures: open or close the style picker for the whole HUD. */
	public void debugPicker(boolean open) {
		selected = null;
		picking = open;
		init();
	}

	/** For automated screenshots: open the style picker for {@code m} (null: the whole HUD). */
	public void debugPick(HudModule m) {
		selected = m;
		picking = true;
		init();
	}

	/** The element the picker styles: the selected one, or FPS as a sample for the whole HUD. */
	private HudModule pickerSample() {
		return selected != null ? selected : Hud.FPS;
	}

	private boolean pickerForAll() {
		return selected == null;
	}

	private StyleKind currentKind() {
		if (!pickerForAll() && selected.ownStyle().custom.isOn()) {
			return StyleKind.of(selected.ownStyle().kind.get());
		}
		return StyleKind.of(Hud.STYLE.settings.kind.get());
	}

	private void renderPicker(int mx, int my, float open) {
		if (!picking) {
			// Closing: nothing under the pointer reacts any more.
			mx = -1000;
			my = -1000;
		}
		Draw.rect(0, 0, width, height, Brand.withAlpha(0xA0000000, open));
		Draw.pushAlpha(open);
		Draw.push();
		float sc = 0.96f + 0.04f * open;
		Draw.translate(width / 2f, height / 2f);
		Draw.scale(sc, sc);
		Draw.translate(-width / 2f, -height / 2f + (1 - open) * 6);
		try {
			drawPicker(mx, my);
		} finally {
			Draw.pop();
			Draw.popAlpha();
		}
	}

	private void drawPicker(int mx, int my) {
		StyleKind[] kinds = StyleKind.values();
		int cols = Math.max(1, Math.min(4, (width - 28) / (TILE_W + 6)));
		int rows = (kinds.length + cols - 1) / cols;
		int pw = cols * TILE_W + (cols - 1) * 6 + 20;
		int ph = 26 + rows * TILE_H + (rows - 1) * 6 + 8 + SwoopButton.HEIGHT + 10;
		int px = (width - pw) / 2;
		int py = Math.max(4, (height - ph) / 2);
		Draw.block(px, py, pw, ph, 3, Brand.RAISED, Brand.EDGE);
		String title = pickerForAll() ? "HUD style: every element" : "Style: " + selected.name();
		UiText.text(title, px + 10, py + 10, Brand.TEXT, false);
		if (pickerForAll()) {
			String sub = "Select an element to style it alone";
			if (UiText.width(title + sub) + 30 < pw) {
				UiText.text(sub, px + pw - 10 - UiText.width(sub), py + 10, Brand.TEXT_MUTED, false);
			}
		}
		tiles.clear();
		HudModule sample = pickerSample();
		StyleKind current = currentKind();
		for (int i = 0; i < kinds.length; i++) {
			int tx = px + 10 + (i % cols) * (TILE_W + 6);
			int ty = py + 26 + (i / cols) * (TILE_H + 6);
			boolean hov = mx >= tx && my >= ty && mx < tx + TILE_W && my < ty + TILE_H;
			boolean on = kinds[i] == current;
			Draw.rounded(tx, ty, TILE_W, TILE_H, on ? Brand.ACCENT : hov ? Brand.LIFT_STRONG : Brand.MUTED);
			Draw.rounded(tx + 1, ty + 1, TILE_W - 2, TILE_H - 2, Brand.SUNKEN);
			// A slice of sky so light and dark styles both read.
			Draw.rect(tx + 3, ty + 13, TILE_W - 6, TILE_H - 16, 0xFF2D3B4A);
			UiText.text(kinds[i].label, tx + 5, ty + 3, on ? Brand.ACCENT : Brand.TEXT, false);
			Style.preview = kinds[i];
			try {
				float w = sample.width(client, true);
				float h = sample.height(client, true);
				float fit = Math.min(1f, Math.min((TILE_W - 10) / w, (TILE_H - 20) / h));
				Draw.push();
				Draw.translate(tx + (TILE_W - w * fit) / 2f, ty + 14 + (TILE_H - 16 - h * fit) / 2f);
				Draw.scale(fit, fit);
				sample.draw(client, true);
				Draw.pop();
			} finally {
				Style.preview = null;
			}
			tiles.add(new int[] {tx, ty, TILE_W, TILE_H, i});
		}
		int by = py + ph - SwoopButton.HEIGHT - 8;
		int bw = Math.min(96, (pw - 32) / 3);
		closePicker = pickerButton(0, px + pw - 10 - bw, by, bw, "Done", true, mx, my);
		applyAll = pickerButton(1, px + 10, by, bw, "Apply to all", false, mx, my);
		customise = null;
		if (!pickerForAll()) {
			// Between the two: the element's own switch, named as in its settings.
			int room = pw - 20 - 2 * bw - 12;
			boolean on = selected.ownStyle().custom.isOn();
			String label = UiStyle.toggleButtonWidth("Customise this element", on) <= room ? "Customise this element" : "Customise";
			int tw = Math.min(room, UiStyle.toggleButtonWidth(label, on));
			int tx = px + 10 + bw + 6 + (room - tw) / 2;
			boolean hov = mx >= tx && my >= by && mx < tx + tw && my < by + SwoopButton.HEIGHT;
			UiStyle.toggleButton(tx, by, tw, SwoopButton.HEIGHT, label, on, hov ? 1 : 0);
			customise = new int[] {tx, by, tw, SwoopButton.HEIGHT};
		}
	}

	/** The picker's buttons persist between frames, so their hover and press can animate. */
	private int[] pickerButton(int slot, int x, int y, int w, String label, boolean primary, int mx, int my) {
		SwoopButton b = pickerButtons[slot];
		if (b == null || pickerWidths[slot] != w || !label.equals(b.message)) {
			b = new SwoopButton(0, x, y, w, label, primary);
			pickerButtons[slot] = b;
			pickerWidths[slot] = w;
		}
		b.x = x;
		b.y = y;
		b.render(mx, my);
		return new int[] {x, y, w, SwoopButton.HEIGHT};
	}

	private static boolean inside(int[] r, int mx, int my) {
		return r != null && mx >= r[0] && my >= r[1] && mx < r[0] + r[2] && my < r[1] + r[3];
	}

	private void pickerClick(int mx, int my) {
		for (int[] t : tiles) {
			if (inside(t, mx, my)) {
				StyleKind k = StyleKind.values()[t[4]];
				if (pickerForAll()) {
					Hud.STYLE.settings.kind.set(k.id);
				} else {
					StyleSettings own = selected.ownStyle();
					if (!own.custom.isOn()) {
						own.copyFrom(Hud.STYLE.settings);
						own.custom.set(true);
					}
					own.kind.set(k.id);
				}
				SwoopCore.saveConfig();
				return;
			}
		}
		if (inside(applyAll, mx, my)) {
			// The look shown becomes the HUD style, and every element follows it.
			if (!pickerForAll() && selected.ownStyle().custom.isOn()) {
				Hud.STYLE.settings.copyFrom(selected.ownStyle());
			}
			for (HudModule m : Hud.all()) {
				m.ownStyle().custom.set(false);
			}
			SwoopCore.saveConfig();
		} else if (inside(customise, mx, my)) {
			StyleSettings own = selected.ownStyle();
			if (!own.custom.isOn()) {
				own.copyFrom(Hud.STYLE.settings); // start from the look it has now
			}
			own.custom.set(!own.custom.isOn());
			SwoopCore.saveConfig();
		} else if (inside(closePicker, mx, my)) {
			picking = false;
			init();
		}
	}

	private static void outline(int x, int y, int w, int h, int c) {
		Draw.rect(x, y, w, 1, c);
		Draw.rect(x, y + h - 1, w, 1, c);
		Draw.rect(x, y, 1, h, c);
		Draw.rect(x + w - 1, y, 1, h, c);
	}

	@Override
	protected void onClick(int mouseX, int mouseY, int button) {
		if (picking) {
			pickerClick(mouseX, mouseY);
			return;
		}
		if (switcherClick(mouseX, mouseY)) {
			return;
		}
		HudModule m = at(mouseX, mouseY);
		// An element drawn over the bar takes the click; elsewhere the bar's buttons do.
		if (overButton(mouseX, mouseY) && (m == null || !overBar(m))) {
			super.onClick(mouseX, mouseY, button);
			return;
		}
		selected = m;
		if (m == null) {
			return;
		}
		if (button == 1) {
			Mc.setScreen(new SwoopSettingsScreen(this, m));
			return;
		}
		if (button == 0) {
			dragging = m;
			grabX = mouseX - m.left(client, width, true);
			grabY = mouseY - m.top(client, height, true);
		}
	}

	@Override
	protected void onDrag(int mouseX, int mouseY, int button) {
		if (picking || dragging == null || button != 0) {
			return;
		}
		float w = dragging.scaledWidth(client, true);
		float h = dragging.scaledHeight(client, true);
		float l = mouseX - grabX;
		float t = mouseY - grabY;
		guideX = Float.NaN;
		guideY = Float.NaN;
		if (!Mc.shiftDown()) {
			float[] sx = snap(l, w, true);
			l = sx[0];
			guideX = sx[1];
			float[] sy = snap(t, h, false);
			t = sy[0];
			guideY = sy[1];
		}
		dragging.moveTo(client, width, height, l, t);
	}

	/** Snap an element's start/centre/end to the nearest line; returns [new start, guide or NaN]. */
	private float[] snap(float start, float size, boolean horizontal) {
		int span = horizontal ? width : height;
		java.util.List<Float> lines = new java.util.ArrayList<Float>();
		lines.add((float) HudModule.MARGIN);
		lines.add((float) (span - HudModule.MARGIN));
		lines.add(span / 2f);
		for (HudModule o : shown()) {
			if (o == dragging) {
				continue;
			}
			float os = horizontal ? o.left(client, width, true) : o.top(client, height, true);
			float oz = horizontal ? o.scaledWidth(client, true) : o.scaledHeight(client, true);
			lines.add(os);
			lines.add(os + oz);
			lines.add(os + oz / 2);
			// Sit just beside the other element, with a small gap.
			lines.add(os + oz + 2);
			lines.add(os - 2);
		}
		float best = SNAP + 1;
		float[] out = {start, Float.NaN};
		float[] anchors = {0, size / 2, size};
		for (float line : lines) {
			for (float a : anchors) {
				float d = Math.abs(start + a - line);
				if (d < best) {
					best = d;
					out[0] = line - a;
					out[1] = line;
				}
			}
		}
		return out;
	}

	@Override
	protected void onRelease(int mouseX, int mouseY, int button) {
		if (dragging != null) {
			dragging = null;
			guideX = Float.NaN;
			guideY = Float.NaN;
			SwoopCore.saveConfig();
		}
	}

	@Override
	protected void onScroll(int mx, int my, double wheel) {
		if (wheel == 0 || picking) {
			return;
		}
		HudModule m = at(mx, my);
		if (m == null) {
			m = selected;
		}
		if (m == null) {
			return;
		}
		// Resize around the element's centre.
		float cx = m.left(client, width, true) + m.scaledWidth(client, true) / 2;
		float cy = m.top(client, height, true) + m.scaledHeight(client, true) / 2;
		m.scale.set(m.scale.get() + (wheel > 0 ? 0.05 : -0.05));
		m.moveTo(client, width, height, cx - m.scaledWidth(client, true) / 2, cy - m.scaledHeight(client, true) / 2);
		selected = m;
		SwoopCore.saveConfig();
	}

	@Override
	protected boolean onKey(int key) {
		if (picking && key == Keys.ESCAPE) {
			picking = false;
			init();
			return true;
		}
		if (switcher && key == Keys.ESCAPE) {
			switcher = false;
			return true;
		}
		if (selected != null) {
			int dx = key == Keys.LEFT ? -1 : key == Keys.RIGHT ? 1 : 0;
			int dy = key == Keys.UP ? -1 : key == Keys.DOWN ? 1 : 0;
			if (dx != 0 || dy != 0) {
				selected.moveTo(client, width, height, selected.left(client, width, true) + dx, selected.top(client, height, true) + dy);
				SwoopCore.saveConfig();
				return true;
			}
		}
		return false;
	}

	@Override
	protected void buttonClicked(SwoopButton button) {
		if (button.id == DONE) {
			com.swoopclient.mc.gui.ScreenTransition.markBack();
			Mc.setScreen(parent);
		} else if (button.id == STYLE) {
			picking = true;
			init();
		} else if (button.id == MODULES) {
			Mc.setScreen(new SwoopSettingsScreen(this, SwoopSettingsScreen.Section.MODS));
		} else if (button.id == SETTINGS) {
			Mc.setScreen(new SwoopSettingsScreen(this, SwoopSettingsScreen.Section.PREFERENCES));
		} else if (button.id == PROFILES) {
			switcher = !switcher;
		} else if (button.id == RESET) {
			if (!confirmReset) {
				confirmReset = true;
			} else {
				for (HudModule m : Hud.all()) {
					m.resetLayout();
				}
				confirmReset = false;
				SwoopCore.saveConfig();
			}
			init();
		}
	}

	@Override
	public void removed() {
		SwoopCore.saveConfig();
	}


}
