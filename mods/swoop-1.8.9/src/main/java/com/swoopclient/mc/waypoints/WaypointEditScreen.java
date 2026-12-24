package com.swoopclient.mc.waypoints;

import com.swoopclient.mc.gui.UiText;
import com.google.common.base.Predicate;
import com.swoopclient.mc.core.Mc;
import com.swoopclient.common.Brand;
import com.swoopclient.common.waypoints.Waypoint;
import com.swoopclient.common.waypoints.WaypointColors;
import com.swoopclient.mc.gui.Draw;
import com.swoopclient.mc.gui.Theme;
import net.minecraft.client.gui.screen.Screen;
import net.minecraft.client.gui.widget.ButtonWidget;
import net.minecraft.client.gui.widget.TextFieldWidget;
import net.minecraft.client.resource.language.I18n;
import net.minecraft.util.math.MathHelper;
import org.lwjgl.input.Keyboard;

import java.util.Arrays;
import java.util.List;

/** Add or change one waypoint: name, position, colour, shown or hidden. */
public class WaypointEditScreen extends Screen {
	private static final int PANEL_W = 260;
	private static final int PAD = 10;
	private static final int HEADER = 24;
	private static final int FIELD_H = 18;

	private static final int SAVE = 0;
	private static final int CANCEL = 1;
	private static final int COLOR = 2;
	private static final int VISIBLE = 3;
	private static final int HERE = 4;

	private static final Predicate<String> COORD = new Predicate<String>() {
		@Override
		public boolean apply(String s) {
			return s != null && s.matches("-?\\d{0,8}");
		}
	};

	private final Screen parent;
	private final com.swoopclient.mc.gui.Entrance entrance = new com.swoopclient.mc.gui.Entrance();
	private final String scope;
	private final Waypoint waypoint;
	private final boolean isNew;
	private int color;
	private boolean visible;

	private TextFieldWidget name;
	private TextFieldWidget x;
	private TextFieldWidget y;
	private TextFieldWidget z;
	/** The fields shown: only the name where the server hides positions. */
	private List<TextFieldWidget> fields;
	private boolean hidden;
	private ButtonWidget save;
	private int panelX;
	private int panelY;
	private int panelH;

	/** @param parent where Done/Cancel go back to; null for the game */
	public WaypointEditScreen(Screen parent, String scope, Waypoint waypoint, boolean isNew) {
		this.parent = parent;
		this.scope = scope;
		this.waypoint = waypoint;
		this.isNew = isNew;
		this.color = waypoint.color();
		this.visible = waypoint.visible();
	}

	@Override
	public void init() {
		Keyboard.enableRepeatEvents(true);
		buttons.clear();
		int bh = Theme.buttonHeight();
		panelH = HEADER + PAD + 12 + FIELD_H + 8 + 12 + FIELD_H + 10 + bh + 10 + bh + PAD;
		panelX = (width - PANEL_W) / 2;
		panelY = Math.max(8, (height - panelH) / 2);
		int left = panelX + PAD;
		int inner = PANEL_W - PAD * 2;
		boolean border = !Theme.swoop();

		String keepName = name == null ? waypoint.name() : name.getText();
		String keepX = x == null ? String.valueOf(waypoint.x()) : x.getText();
		String keepY = y == null ? String.valueOf(waypoint.y()) : y.getText();
		String keepZ = z == null ? String.valueOf(waypoint.z()) : z.getText();

		int fy = panelY + HEADER + PAD + 12;
		name = field(0, left, fy, inner, border);
		name.setMaxLength(Waypoint.MAX_NAME);
		name.setText(keepName);
		name.setFocused(true);

		fy += FIELD_H + 8 + 12;
		int cw = (inner - 8 - 6 - 70) / 3; // three coordinates, then a gap before "My spot"
		x = field(1, left, fy, cw, border);
		y = field(2, left + cw + 4, fy, cw, border);
		z = field(3, left + (cw + 4) * 2, fy, cw, border);
		//? if >=1.8 {
		for (TextFieldWidget f : new TextFieldWidget[] {x, y, z}) {
			f.setTextPredicate(COORD);
		}
		//?}
		x.setText(keepX);
		y.setText(keepY);
		z.setText(keepZ);
		hidden = Mc.positionHidden(client);
		fields = hidden ? Arrays.asList(name) : Arrays.asList(name, x, y, z);
		ButtonWidget here = Theme.button(HERE, left + inner - 70, fy - (bh - FIELD_H) / 2, 70, "My spot", false);
		here.active = client.player != null && !hidden;
		buttons.add(here);

		int by = fy + FIELD_H + 10;
		buttons.add(Theme.button(COLOR, left, by, inner / 2 - 2, "Colour", false));
		buttons.add(Theme.button(VISIBLE, left + inner / 2 + 2, by, inner / 2 - 2, visibleLabel(), false));
		by += bh + 10;
		save = Theme.button(SAVE, left, by, inner / 2 - 2, isNew ? "Add waypoint" : "Save", true);
		buttons.add(save);
		buttons.add(Theme.button(CANCEL, left + inner / 2 + 2, by, inner / 2 - 2, I18n.translate("gui.cancel"), false));
		updateSave();
	}

	private TextFieldWidget field(int id, int fx, int fy, int w, boolean border) {
		// Swoop draws its own sunken box behind a borderless field; Classic keeps vanilla's.
		TextFieldWidget f = border
				? Mc.textField(id, textRenderer, fx, fy, w, FIELD_H)
				: Mc.textField(id, textRenderer, fx + 5, fy + 5, w - 10, FIELD_H - 5);
		f.setHasBorder(border);
		return f;
	}

	private String visibleLabel() {
		return visible ? "Shown" : "Hidden";
	}

	private void updateSave() {
		if (save != null) {
			save.active = parse(x) != null && parse(y) != null && parse(z) != null;
		}
	}

	private static Integer parse(TextFieldWidget f) {
		String s = f.getText().trim();
		if (s.isEmpty() || "-".equals(s)) {
			return null;
		}
		try {
			return Integer.parseInt(s);
		} catch (NumberFormatException e) {
			return null;
		}
	}

	@Override
	protected void buttonClicked(ButtonWidget button) {
		switch (button.id) {
			case SAVE:
				commit();
				break;
			case CANCEL:
				client.setScreen(parent);
				break;
			case COLOR:
				color = WaypointColors.next(color);
				break;
			case VISIBLE:
				visible = !visible;
				button.message = visibleLabel();
				break;
			case HERE:
				x.setText(String.valueOf(MathHelper.floor(client.player.x)));
				y.setText(String.valueOf(MathHelper.floor(client.player.y)));
				z.setText(String.valueOf(MathHelper.floor(client.player.z)));
				updateSave();
				break;
			default:
				break;
		}
	}

	private void commit() {
		Integer px = parse(x);
		Integer py = parse(y);
		Integer pz = parse(z);
		if (px == null || py == null || pz == null) {
			return;
		}
		waypoint.setName(name.getText());
		waypoint.setPos(px, py, pz);
		waypoint.setColor(color);
		waypoint.setVisible(visible);
		if (waypoint.kind() != Waypoint.Kind.SERVER) {
			Waypoints.store().put(scope, waypoint);
			Waypoints.save();
		}
		client.setScreen(parent);
	}

	@Override
	protected void keyPressed(char chr, int key) {
		if (key == Keyboard.KEY_ESCAPE) {
			client.setScreen(parent);
			return;
		}
		if (key == Keyboard.KEY_TAB) {
			int i = 0;
			for (int n = 0; n < fields.size(); n++) {
				if (fields.get(n).isFocused()) {
					i = n;
				}
			}
			int next = (i + (Screen.hasShiftDown() ? fields.size() - 1 : 1)) % fields.size();
			for (int n = 0; n < fields.size(); n++) {
				fields.get(n).setFocused(n == next);
			}
			return;
		}
		if ((key == Keyboard.KEY_RETURN || key == Keyboard.KEY_NUMPADENTER) && save.active) {
			commit();
			return;
		}
		for (TextFieldWidget f : fields) {
			//? if <1.8 {
			/*// 1.7.10's text fields take no filter: undo a key that leaves a coordinate unreadable.
			String before = f.getText();
			f.keyPressed(chr, key);
			if (f != name && !COORD.apply(f.getText())) {
				f.setText(before);
			}
			*///?} else {
			f.keyPressed(chr, key);
			//?}
		}
		updateSave();
	}

	@Override
	protected void mouseClicked(int mouseX, int mouseY, int button) {
		super.mouseClicked(mouseX, mouseY, button);
		for (TextFieldWidget f : fields) {
			com.swoopclient.mc.core.Mc.textFieldClicked(f, mouseX, mouseY, button);
		}
	}

	@Override
	public void tick() {
		for (TextFieldWidget f : fields) {
			f.tick();
		}
	}

	@Override
	public void removed() {
		Keyboard.enableRepeatEvents(false);
	}

	@Override
	public void render(int mouseX, int mouseY, float delta) {
		Theme.background(this, width, height, mouseX, mouseY);
		entrance.begin();
		boolean swoop = Theme.swoop();
		int text = swoop ? Brand.TEXT : 0xFFFFFF;
		int muted = swoop ? Brand.TEXT_MUTED : 0xA0A0A0;
		int left = panelX + PAD;
		if (swoop) {
			Draw.block(panelX, panelY, PANEL_W, panelH, 3, Brand.RAISED, Brand.EDGE);
			Draw.rect(panelX, panelY + HEADER, PANEL_W, 1, Brand.RULE);
			for (TextFieldWidget f : fields) {
				int fx = Mc.fieldX(f) - 5;
				int fw = f.getInnerWidth() + 10;
				Draw.rounded(fx, Mc.fieldY(f) - 5, fw, FIELD_H, f.isFocused() ? Brand.ACCENT : Brand.EDGE);
				Draw.rounded(fx + 1, Mc.fieldY(f) - 4, fw - 2, FIELD_H - 2, Brand.SUNKEN);
			}
		}
		UiText.text(textRenderer, isNew ? "New waypoint" : "Edit waypoint", left, panelY + 8, text, false);
		// Colour swatch in the header, so the chosen colour is always visible.
		Draw.rounded(panelX + PANEL_W - PAD - 24, panelY + 6, 24, 12, 0xFF000000 | color);

		int labelY = panelY + HEADER + PAD;
		UiText.text(textRenderer, "Name", left, labelY, muted, false);
		int coordLabelY = Mc.fieldY(name) + (swoop ? -5 : 0) + FIELD_H + 8;
		if (hidden) {
			UiText.text(textRenderer, "This server hides coordinates.", left, coordLabelY + 17, muted, false);
		} else {
			UiText.text(textRenderer, "X", left, coordLabelY, muted, false);
			UiText.text(textRenderer, "Y", Mc.fieldX(y) - (swoop ? 5 : 0), coordLabelY, muted, false);
			UiText.text(textRenderer, "Z", Mc.fieldX(z) - (swoop ? 5 : 0), coordLabelY, muted, false);
		}

		for (TextFieldWidget f : fields) {
			f.render();
		}
		super.render(mouseX, mouseY, delta);
		entrance.end();
		// A dot of the colour on the Colour button.
		for (ButtonWidget b : com.swoopclient.mc.core.Mc.buttons(buttons)) {
			if (b.id == COLOR) {
				Draw.rect(b.x + 8, b.y + 6, 8, 8, 0xFF000000 | color);
			}
		}
	}

	@Override
	public boolean shouldPauseGame() {
		return false;
	}
}
