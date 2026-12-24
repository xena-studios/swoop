package com.swoopclient.mc.waypoints;

import com.swoopclient.mc.gui.UiText;
import com.swoopclient.common.Brand;
import com.swoopclient.common.waypoints.Waypoint;
import com.swoopclient.common.waypoints.WaypointColors;
import com.swoopclient.mc.gui.SwoopButton;
import com.swoopclient.mc.gui.BaseScreen;
import com.swoopclient.mc.gui.Draw;
import com.swoopclient.mc.gui.TextBox;
import com.swoopclient.mc.gui.Theme;
import com.swoopclient.mc.platform.Mc;
import com.swoopclient.mc.platform.Keys;
import net.minecraft.client.gui.screens.Screen;
import net.minecraft.util.Mth;

/** Add or change one waypoint: name, position, colour, shown or hidden. */
public class WaypointEditScreen extends BaseScreen {
	private static final int PANEL_W = 260;
	private static final int SAVE = 0;
	private static final int CANCEL = 1;
	private static final int COLOR = 2;
	private static final int VISIBLE = 3;
	private static final int HERE = 4;

	private final String scope;
	private final Waypoint waypoint;
	private final boolean isNew;
	private int color;
	private boolean visible;
	private TextBox name;
	private TextBox[] coords;
	/** The boxes shown: only the name where the server hides positions. */
	private TextBox[] all;
	private boolean hidden;
	private int panelX;
	private int panelY;
	private int panelH;

	/** @param parent where Save/Cancel go back to; null for the game */
	public WaypointEditScreen(Screen parent, String scope, Waypoint waypoint, boolean isNew) {
		super(isNew ? "New waypoint" : "Edit waypoint", parent);
		this.scope = scope;
		this.waypoint = waypoint;
		this.isNew = isNew;
		this.color = waypoint.color();
		this.visible = waypoint.visible();
	}

	@Override
	protected void init() {
		buttons.clear();
		panelH = 24 + 10 + 12 + 18 + 8 + 12 + 18 + 10 + 22 + 8 + 22 + 10;
		panelX = (width - PANEL_W) / 2;
		panelY = Math.max(8, (height - panelH) / 2);
		int left = panelX + 10;
		int inner = PANEL_W - 20;
		String keepName = name == null ? waypoint.name() : name.getText();
		String[] keep = coords == null ? new String[] {"" + waypoint.x(), "" + waypoint.y(), "" + waypoint.z()}
				: new String[] {coords[0].getText(), coords[1].getText(), coords[2].getText()};
		int y = panelY + 24 + 10 + 12;
		name = new TextBox(left + 4, y, inner - 8, 18, Waypoint.MAX_NAME);
		name.setText(keepName);
		name.setFocused(true);
		y += 18 + 8 + 12;
		int cw = (inner - 8) / 3;
		coords = new TextBox[3];
		for (int i = 0; i < 3; i++) {
			coords[i] = new TextBox(left + i * (cw + 4) + 4, y, cw - 8, 18, 9);
			coords[i].setText(keep[i]);
		}
		hidden = Mc.positionHidden();
		all = hidden ? new TextBox[] {name} : new TextBox[] {name, coords[0], coords[1], coords[2]};
		y += 18 + 10;
		int third = (inner - 8) / 3;
		buttons.add(new SwoopButton(COLOR, left, y, third, "Colour", false));
		buttons.add(new SwoopButton(VISIBLE, left + third + 4, y, third, visible ? "Shown" : "Hidden", false));
		buttons.add(new SwoopButton(HERE, left + 2 * (third + 4), y, third, "Here", false));
		buttons.get(2).active = !hidden;
		y += 22 + 8;
		int half = (inner - 4) / 2;
		buttons.add(new SwoopButton(CANCEL, left, y, half, "Cancel", false));
		buttons.add(new SwoopButton(SAVE, left + half + 4, y, half, isNew ? "Add" : "Save", true));
	}

	@Override
	protected void renderScreen(int mouseX, int mouseY, float delta) {
		boolean swoop = Theme.swoop();
		Draw.block(panelX, panelY, PANEL_W, panelH, 3, swoop ? Brand.RAISED : 0xE0101010, Brand.EDGE);
		UiText.text(isNew ? "New waypoint" : "Edit waypoint", panelX + 10, panelY + 9, Brand.TEXT, false);
		Draw.rect(panelX + PANEL_W - 22, panelY + 8, 12, 9, 0xFF000000 | color);
		UiText.text("Name", panelX + 10, name.y - 11, Brand.TEXT_MUTED, false);
		String[] axes = {"X", "Y", "Z"};
		if (hidden) {
			UiText.text("This server hides coordinates.", panelX + 10, coords[0].y + 5, Brand.TEXT_MUTED, false);
		}
		for (int i = 0; i < 3 && !hidden; i++) {
			UiText.text(axes[i], coords[i].x - 4, coords[i].y - 11, Brand.TEXT_MUTED, false);
		}
		for (TextBox t : all) {
			Draw.rounded(t.x - 4, t.y, t.width + 8, t.height, Brand.SUNKEN);
			t.render();
		}
		buttons.get(1).message = visible ? "Shown" : "Hidden";
		renderButtons(mouseX, mouseY);
	}

	@Override
	protected void onClick(int mouseX, int mouseY, int button) {
		for (TextBox t : all) {
			t.setFocused(mouseX >= t.x - 4 && mouseX < t.x + t.width + 4 && mouseY >= t.y && mouseY < t.y + t.height);
		}
		super.onClick(mouseX, mouseY, button);
	}

	@Override
	protected void buttonClicked(SwoopButton b) {
		switch (b.id) {
			case COLOR:
				color = WaypointColors.next(color);
				break;
			case VISIBLE:
				visible = !visible;
				break;
			case HERE:
				if (client.player != null) {
					coords[0].setText("" + Mth.floor(Mc.x(client.player)));
					coords[1].setText("" + Mth.floor(Mc.y(client.player)));
					coords[2].setText("" + Mth.floor(Mc.z(client.player)));
				}
				break;
			case SAVE:
				save();
				break;
			default:
				onClose();
		}
	}

	private void save() {
		try {
			waypoint.setPos(Integer.parseInt(coords[0].getText().trim()), Integer.parseInt(coords[1].getText().trim()),
					Integer.parseInt(coords[2].getText().trim()));
		} catch (NumberFormatException e) {
			return; // leave the screen open: a coordinate isn't a number
		}
		waypoint.setName(name.getText().trim().isEmpty() ? "Waypoint" : name.getText().trim());
		waypoint.setColor(color);
		waypoint.setVisible(visible);
		Waypoints.store().put(scope, waypoint);
		Waypoints.save();
		onClose();
	}

	@Override
	protected boolean onKey(int key) {
		if (key == Keys.RETURN || key == Keys.NUMPADENTER) {
			save();
			return true;
		}
		if (key == Keys.TAB) {
			int at = 0;
			for (int i = 0; i < all.length; i++) {
				if (all[i] == focused()) {
					at = i;
				}
			}
			for (TextBox t : all) {
				t.setFocused(false);
			}
			all[(at + 1) % all.length].setFocused(true);
			return true;
		}
		for (TextBox t : all) {
			if (t.keyPressed(key)) {
				return true;
			}
		}
		return false;
	}

	private TextBox focused() {
		for (TextBox t : all) {
			if (t.isFocused()) {
				return t;
			}
		}
		return null;
	}

	@Override
	protected boolean onChar(int codepoint) {
		TextBox f = focused();
		if (f != null && f != name && !(Character.isDigit(codepoint) || (codepoint == '-' && f.getText().isEmpty()))) {
			return true; // coordinates are whole numbers
		}
		for (TextBox t : all) {
			if (t.charTyped(codepoint)) {
				return true;
			}
		}
		return false;
	}

	/** Development: save as if Add were pressed. */
	public void debugSave() {
		save();
	}

	@Override
	public void onClose() {
		Mc.setScreen(parent);
	}
}
