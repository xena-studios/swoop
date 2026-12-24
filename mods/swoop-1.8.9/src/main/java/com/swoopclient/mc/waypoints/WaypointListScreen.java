package com.swoopclient.mc.waypoints;

import com.swoopclient.mc.gui.UiText;
import com.swoopclient.common.Brand;
import com.swoopclient.common.waypoints.Scope;
import com.swoopclient.common.waypoints.Waypoint;
import com.swoopclient.common.waypoints.WaypointFade;
import com.swoopclient.mc.gui.Draw;
import com.swoopclient.mc.gui.Textures;
import com.swoopclient.mc.gui.Theme;
import net.minecraft.client.gui.screen.ConfirmScreen;
import net.minecraft.client.gui.screen.Screen;
import net.minecraft.client.gui.widget.ButtonWidget;
import net.minecraft.client.resource.language.I18n;

import java.util.ArrayList;
import java.util.List;

/** Every waypoint for this server or world and dimension: show or hide, edit, delete, add. */
//? if <1.8 {
/*public class WaypointListScreen extends Screen implements net.minecraft.client.gui.widget.IdentifiableBooleanConsumer {
*///?} else {
public class WaypointListScreen extends Screen {
//?}
	private static final int PANEL_W = 320;
	private static final int PAD = 10;
	private static final int HEADER = 30;
	private static final int ROW = 26;

	private static final int PREV = 10;
	private static final int NEXT = 11;
	private static final int ADD = 12;
	private static final int DONE = 13;
	private static final int VISIBLE = 100;
	private static final int EDIT = 200;
	private static final int DELETE = 300;
	private static final int CONFIRM_DELETE = 400;

	private final Screen parent;
	private final com.swoopclient.mc.gui.Entrance entrance = new com.swoopclient.mc.gui.Entrance();
	private final List<Waypoint> rows = new ArrayList<Waypoint>();
	private String scope;
	private int page;
	private int perPage;
	private int panelX;
	private int panelY;
	private int panelH;
	private Waypoint pendingDelete;

	public WaypointListScreen(Screen parent) {
		this.parent = parent;
	}

	@Override
	public void init() {
		buttons.clear();
		scope = Waypoints.scope(client);
		List<Waypoint> all = scope == null ? new ArrayList<Waypoint>() : Waypoints.store().list(scope);
		int bh = Theme.buttonHeight();
		perPage = Math.max(1, Math.min(7, (height - 40 - HEADER - PAD * 3 - bh * 2) / ROW));
		int pages = Math.max(1, (all.size() + perPage - 1) / perPage);
		page = Math.max(0, Math.min(page, pages - 1));
		rows.clear();
		rows.addAll(all.subList(Math.min(all.size(), page * perPage), Math.min(all.size(), (page + 1) * perPage)));

		panelH = HEADER + PAD + Math.max(1, perPage) * ROW + PAD + bh + PAD;
		panelX = (width - PANEL_W) / 2;
		panelY = Math.max(8, (height - panelH) / 2);
		int right = panelX + PANEL_W - PAD;
		int y = panelY + HEADER + PAD;
		for (int i = 0; i < rows.size(); i++) {
			Waypoint w = rows.get(i);
			int by = y + (ROW - bh) / 2;
			boolean server = w.kind() == Waypoint.Kind.SERVER;
			buttons.add(Theme.button(DELETE + i, right - 22, by, 22, "x", false));
			buttons.add(Theme.button(EDIT + i, right - 22 - 4 - 38, by, 38, "Edit", false));
			buttons.add(Theme.button(VISIBLE + i, right - 22 - 4 - 38 - 4 - 42, by, 42, w.visible() ? "Hide" : "Show", false));
			if (server || !Waypoints.active()) {
				// The server owns its waypoints, and a blocked module can't change the player's.
				com.swoopclient.mc.core.Mc.buttons(buttons).get(buttons.size() - 2).active = false;
				com.swoopclient.mc.core.Mc.buttons(buttons).get(buttons.size() - 3).active = false;
			}
			y += ROW;
		}

		int by = panelY + panelH - PAD - bh;
		int x = panelX + PAD;
		int w = PANEL_W - PAD * 2;
		ButtonWidget add = Theme.button(ADD, x, by, 110, "Add here", true);
		add.active = scope != null && Waypoints.active();
		buttons.add(add);
		buttons.add(Theme.button(DONE, panelX + PANEL_W - PAD - 70, by, 70, I18n.translate("gui.done"), false));
		if (pages > 1) {
			ButtonWidget prev = Theme.button(PREV, x + 110 + 6, by, 24, "<", false);
			ButtonWidget next = Theme.button(NEXT, x + 110 + 6 + 24 + 4, by, 24, ">", false);
			prev.active = page > 0;
			next.active = page < pages - 1;
			buttons.add(prev);
			buttons.add(next);
		}
	}

	@Override
	protected void buttonClicked(ButtonWidget button) {
		int id = button.id;
		if (id == DONE) {
			client.setScreen(parent);
		} else if (id == ADD && scope != null) {
			client.setScreen(new WaypointEditScreen(this, scope, Waypoints.here(client, scope), true));
		} else if (id == PREV) {
			page--;
			init();
		} else if (id == NEXT) {
			page++;
			init();
		} else if (id >= DELETE && id < DELETE + rows.size()) {
			pendingDelete = rows.get(id - DELETE);
			client.setScreen(new ConfirmScreen(this, "Delete \"" + pendingDelete.name() + "\"?",
					"This waypoint will be gone for good.", "Delete", I18n.translate("gui.cancel"), CONFIRM_DELETE));
		} else if (id >= EDIT && id < EDIT + rows.size()) {
			client.setScreen(new WaypointEditScreen(this, scope, rows.get(id - EDIT), false));
		} else if (id >= VISIBLE && id < VISIBLE + rows.size()) {
			Waypoint w = rows.get(id - VISIBLE);
			w.setVisible(!w.visible());
			if (w.kind() != Waypoint.Kind.SERVER) {
				Waypoints.save();
			}
			button.message = w.visible() ? "Hide" : "Show";
		}
	}

	@Override
	public void confirmResult(boolean yes, int id) {
		if (id == CONFIRM_DELETE && yes && pendingDelete != null && scope != null) {
			Waypoints.store().remove(scope, pendingDelete.id());
			Waypoints.save();
		}
		pendingDelete = null;
		client.setScreen(this);
	}

	@Override
	public void render(int mouseX, int mouseY, float delta) {
		Theme.background(this, width, height, mouseX, mouseY);
		entrance.begin();
		boolean swoop = Theme.swoop();
		int titleColor = swoop ? Brand.TEXT : 0xFFFFFF;
		int muted = swoop ? Brand.TEXT_MUTED : 0xA0A0A0;
		if (swoop) {
			Draw.block(panelX, panelY, PANEL_W, panelH, 3, Brand.RAISED, Brand.EDGE);
			Draw.texture(Textures.MARK, panelX + PAD, panelY + 8, 16, 16, 0xFFFFFFFF);
			UiText.text(textRenderer, "Waypoints", panelX + PAD + 22, panelY + 9, titleColor, false);
			Draw.rect(panelX, panelY + HEADER, PANEL_W, 1, Brand.RULE);
		} else {
			UiText.text(textRenderer, "Waypoints", panelX + PAD, panelY + 9, titleColor, true);
		}
		UiText.text(textRenderer, where(), panelX + PAD + (swoop ? 22 : 0), panelY + 19, muted, false);

		int y = panelY + HEADER + PAD;
		if (!Waypoints.active()) {
			UiText.text(textRenderer, "This server turned your waypoints off.", panelX + PAD, panelY + HEADER + 2, swoop ? Brand.ACCENT : 0xFFAA00, false);
		}
		if (rows.isEmpty()) {
			String hint = scope == null ? "Join a world to add waypoints." : "No waypoints here yet. Press B in game, or Add here.";
			UiText.text(textRenderer, hint, panelX + PAD, y + 8, muted, false);
		}
		double px = client.player == null ? 0 : client.player.x;
		double py = client.player == null ? 0 : client.player.y;
		double pz = client.player == null ? 0 : client.player.z;
		boolean hidden = com.swoopclient.mc.core.Mc.positionHidden(client);
		for (Waypoint w : rows) {
			if (swoop) {
				Draw.rounded(panelX + PAD - 4, y, PANEL_W - PAD * 2 + 8, ROW - 2, Brand.SUNKEN);
			}
			int swatch = 0xFF000000 | w.color();
			Draw.rect(panelX + PAD, y + 6, 4, ROW - 14, w.visible() ? swatch : Brand.withAlpha(swatch, 0.35f));
			String name = textRenderer.trimToWidth(w.name(), 120);
			String tag = w.kind() == Waypoint.Kind.DEATH ? "  death" : w.kind() == Waypoint.Kind.SERVER ? "  server" : "";
			UiText.text(textRenderer, name, panelX + PAD + 10, y + 4, w.visible() ? titleColor : muted, false);
			if (!tag.isEmpty()) {
				UiText.text(textRenderer, tag, panelX + PAD + 10 + UiText.width(textRenderer, name), y + 4, swoop ? Brand.ACCENT : 0xFFAA00, false);
			}
			if (hidden) {
				y += ROW;
				continue;
			}
			String coords = w.x() + ", " + w.y() + ", " + w.z() + "  ·  " + WaypointFade.distanceLabel(w.distanceTo(px, py, pz));
			UiText.text(textRenderer, coords, panelX + PAD + 10, y + 14, muted, false);
			y += ROW;
		}
		super.render(mouseX, mouseY, delta);
		entrance.end();
	}

	private String where() {
		if (scope == null) {
			return "Not in a world";
		}
		String place = scope.substring(scope.indexOf(':') + 1, scope.lastIndexOf('/'));
		return place + "  ·  " + Scope.dimensionName(Scope.dimension(scope));
	}

	@Override
	public boolean shouldPauseGame() {
		return false;
	}
}
