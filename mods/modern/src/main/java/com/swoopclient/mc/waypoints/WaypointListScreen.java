package com.swoopclient.mc.waypoints;

import com.swoopclient.mc.gui.UiText;
import com.swoopclient.common.Brand;
import com.swoopclient.common.waypoints.Waypoint;
import com.swoopclient.common.waypoints.WaypointFade;
import com.swoopclient.mc.gui.SwoopButton;
import com.swoopclient.mc.gui.BaseScreen;
import com.swoopclient.mc.gui.Draw;
import com.swoopclient.mc.gui.Theme;
import com.swoopclient.mc.platform.Mc;
import net.minecraft.client.gui.screens.Screen;

import java.util.ArrayList;
import java.util.List;

/**
 * Every waypoint here (this server or world, this dimension): show or hide, edit, delete. The
 * server's own waypoints are listed too, marked "Server", and can only be shown or hidden.
 */
public class WaypointListScreen extends BaseScreen {
	private static final int PANEL_W = 300;
	private static final int ROW = 22;
	private static final int ADD = 0;
	private static final int DONE = 1;
	private final List<Object[]> hits = new ArrayList<Object[]>();
	private int panelX;
	private int panelY;
	private int panelH;
	private int scroll;

	public WaypointListScreen(Screen parent) {
		super("Waypoints", parent);
	}

	@Override
	protected void init() {
		buttons.clear();
		panelH = Math.min(height - 16, 260);
		panelX = (width - PANEL_W) / 2;
		panelY = (height - panelH) / 2;
		int half = (PANEL_W - 24) / 2;
		buttons.add(new SwoopButton(ADD, panelX + 10, panelY + panelH - 32, half, "Add here", false));
		buttons.add(new SwoopButton(DONE, panelX + 14 + half, panelY + panelH - 32, half, "Done", true));
		buttons.get(0).active = Waypoints.active() && client.player != null;
	}

	@Override
	protected void renderScreen(int mouseX, int mouseY, float delta) {
		hits.clear();
		boolean swoop = Theme.swoop();
		Draw.block(panelX, panelY, PANEL_W, panelH, 3, swoop ? Brand.RAISED : 0xE0101010, Brand.EDGE);
		UiText.text("Waypoints", panelX + 10, panelY + 9, Brand.TEXT, false);
		String scope = Waypoints.scope(client);
		if (scope != null) {
			String where = com.swoopclient.common.waypoints.Scope.dimensionName(com.swoopclient.common.waypoints.Scope.dimension(scope));
			UiText.text(where, panelX + PANEL_W - 10 - UiText.width(where), panelY + 9, Brand.TEXT_MUTED, false);
		}
		List<Waypoint> list = Waypoints.current(client);
		int top = panelY + 26;
		int bottom = panelY + panelH - 40;
		int y = top - scroll;
		if (list.isEmpty()) {
			UiText.text("No waypoints here yet. Press B in the game to add one.", panelX + 10, top + 4, Brand.TEXT_MUTED, false);
		}
		for (final Waypoint w : list) {
			if (y + ROW > top - 1 && y < bottom) {
				boolean hov = mouseX >= panelX + 6 && mouseX < panelX + PANEL_W - 6 && mouseY >= y && mouseY < y + ROW - 2;
				if (hov) {
					Draw.rounded(panelX + 6, y, PANEL_W - 12, ROW - 2, Brand.MUTED);
				}
				Draw.rect(panelX + 10, y + 4, 3, ROW - 10, 0xFF000000 | w.color());
				int tc = w.visible() ? Brand.TEXT : Brand.TEXT_MUTED;
				UiText.text(w.name() + (w.kind() == Waypoint.Kind.SERVER ? "  Server" : w.kind() == Waypoint.Kind.DEATH ? "  Death" : ""),
						panelX + 18, y + 2, tc, false);
				String sub = Mc.positionHidden() ? "" : w.x() + ", " + w.y() + ", " + w.z();
				if (client.player != null && !Mc.positionHidden()) {
					sub += "   " + WaypointFade.distanceLabel(w.distanceTo(Mc.x(client.player), Mc.y(client.player), Mc.z(client.player)));
				}
				UiText.text(sub, panelX + 18, y + 11, Brand.TEXT_MUTED, false);
				int bx = panelX + PANEL_W - 10;
				if (w.kind() != Waypoint.Kind.SERVER) {
					bx = link("Delete", bx, y + 6, mouseX, mouseY, () -> {
						Waypoints.store().remove(scope, w.id());
						Waypoints.save();
					});
					bx = link("Edit", bx, y + 6, mouseX, mouseY, () -> Mc.setScreen(new WaypointEditScreen(this, scope, w, false)));
				}
				link(w.visible() ? "Hide" : "Show", bx, y + 6, mouseX, mouseY, () -> {
					w.setVisible(!w.visible());
					Waypoints.save();
				});
			}
			y += ROW;
		}
		int max = Math.max(0, list.size() * ROW - (bottom - top));
		scroll = Math.max(0, Math.min(max, scroll));
		renderButtons(mouseX, mouseY);
	}

	/** A text button ending at {@code right}; returns where the next one ends. */
	private int link(String label, int right, int y, int mx, int my, Runnable action) {
		int w = UiText.width(label);
		int x = right - w;
		boolean hov = mx >= x - 2 && mx < right + 2 && my >= y - 2 && my < y + 10;
		UiText.text(label, x, y, hov ? Brand.ACCENT_STRONG : Brand.ACCENT, false);
		hits.add(new Object[] {new int[] {x - 2, y - 2, w + 4, 12}, action});
		return x - 10;
	}

	@Override
	protected void onClick(int mouseX, int mouseY, int button) {
		for (Object[] h : hits) {
			int[] r = (int[]) h[0];
			if (button == 0 && mouseX >= r[0] && mouseX < r[0] + r[2] && mouseY >= r[1] && mouseY < r[1] + r[3]) {
				((Runnable) h[1]).run();
				return;
			}
		}
		super.onClick(mouseX, mouseY, button);
	}

	@Override
	protected void onScroll(int mouseX, int mouseY, double dir) {
		scroll -= (int) Math.signum(dir) * ROW;
	}

	@Override
	protected void buttonClicked(SwoopButton b) {
		if (b.id == ADD && client.player != null) {
			String scope = Waypoints.scope(client);
			Mc.setScreen(new WaypointEditScreen(this, scope, Waypoints.here(client, scope), true));
		} else if (b.id == DONE) {
			onClose();
		}
	}

	@Override
	public void onClose() {
		Mc.setScreen(parent);
	}
}
