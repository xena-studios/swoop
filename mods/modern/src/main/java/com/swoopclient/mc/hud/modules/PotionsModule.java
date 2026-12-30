package com.swoopclient.mc.hud.modules;

import com.swoopclient.common.hud.Rows;
import com.swoopclient.common.hud.TextSlot;
import com.swoopclient.common.settings.BoolSetting;
import com.swoopclient.common.settings.EnumSetting;
import com.swoopclient.mc.gui.Draw;
import com.swoopclient.mc.hud.HudModule;
import com.swoopclient.mc.hud.HudPainter;
import com.swoopclient.mc.hud.Style;
import com.swoopclient.mc.platform.Effects;
import com.swoopclient.mc.platform.Gfx;
import net.minecraft.client.Minecraft;
import net.minecraft.world.effect.MobEffectInstance;

import java.util.ArrayList;
import java.util.List;

/** Active potion effects with their time left. */
public final class PotionsModule extends HudModule {
	private static final int ICON = 18;

	private final EnumSetting layout;
	private final BoolSetting effectColors;

	public PotionsModule() {
		super("potions", "Potion effects", true, 1, 0.13);
		describe("Your active effects and how long they have left.");
		layout = add(new EnumSetting("layout", "Layout", "full",
				new String[] {"full", "icon", "compact"},
				new String[] {"Icon, name and time", "Icon and time", "Compact text"}));
		effectColors = add(new BoolSetting("effectColors", "Colour names by effect", false));
	}

	/** Refilled on every call (no new list each frame); callers use it before the next call. */
	private final List<MobEffectInstance> effects = new ArrayList<MobEffectInstance>();
	private List<MobEffectInstance> samples;
	/** Per entry: its name and level, and its time left, rebuilt when they change. */
	private TextSlot[] titles = new TextSlot[0];
	private TextSlot[] times = new TextSlot[0];
	private final Rows rows = new Rows();
	private final int[] size = new int[2];

	private List<MobEffectInstance> effects(Minecraft client, boolean preview) {
		List<MobEffectInstance> out = effects;
		out.clear();
		if (client.player != null && !client.player.getActiveEffects().isEmpty()) {
			out.addAll(client.player.getActiveEffects());
		}
		if (out.isEmpty() && preview) {
			if (samples == null) {
				samples = Effects.samples();
			}
			out.addAll(samples);
		}
		if (titles.length < out.size()) {
			int n = titles.length;
			titles = java.util.Arrays.copyOf(titles, out.size());
			times = java.util.Arrays.copyOf(times, out.size());
			for (int i = n; i < out.size(); i++) {
				titles[i] = new TextSlot();
				times[i] = new TextSlot();
			}
		}
		return out;
	}

	private String title(int i, MobEffectInstance e) {
		TextSlot t = titles[i];
		int level = e.getAmplifier() + 1;
		if (t.changed(level, Gfx.fontGeneration(), Effects.effect(e))) {
			String name = Effects.name(e);
			t.set(level > 1 ? name + " " + roman(level) : name);
		}
		return t.get();
	}

	private String time(int i, MobEffectInstance e) {
		TextSlot t = times[i];
		if (t.changed(Effects.infinite(e) ? -1 : Math.max(0, e.getDuration() / 20))) {
			t.set(Effects.duration(e));
		}
		return t.get();
	}

	private static final String[] ROMAN = {"", "I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X"};

	private static String roman(int n) {
		return n < ROMAN.length ? ROMAN[n] : Integer.toString(n);
	}

	/** Compact layout: rows of [name, time] drawn like any text rows. */
	private Rows rows(Minecraft client, boolean preview) {
		rows.clear();
		List<MobEffectInstance> list = effects(client, preview);
		for (int i = 0; i < list.size(); i++) {
			rows.add(title(i, list.get(i)), time(i, list.get(i)));
		}
		return rows;
	}

	private int rowHeight() {
		return layout.is("full") ? 20 : ICON;
	}

	@Override
	public boolean hasContent(Minecraft client) {
		return client.player != null && !client.player.getActiveEffects().isEmpty();
	}

	@Override
	public int width(Minecraft client, boolean preview) {
		Style s = style();
		if (layout.is("compact")) {
			HudPainter.measureRows(client, s, rows(client, preview), size);
			return size[0];
		}
		int w = 0;
		List<MobEffectInstance> list = effects(client, preview);
		for (int i = 0; i < list.size(); i++) {
			MobEffectInstance e = list.get(i);
			int tw = HudPainter.width(client, s, time(i, e));
			if (layout.is("full")) {
				tw = Math.max(tw, HudPainter.width(client, s, title(i, e)));
			}
			w = Math.max(w, ICON + 3 + tw);
		}
		return Math.max(ICON, w) + 2 * s.padX;
	}

	@Override
	public int height(Minecraft client, boolean preview) {
		Style s = style();
		if (layout.is("compact")) {
			HudPainter.measureRows(client, s, rows(client, preview), size);
			return size[1];
		}
		int n = Math.max(1, effects(client, preview).size());
		return n * rowHeight() + (n - 1) * 2 + 2 * s.padY + s.edgeDepth();
	}

	@Override
	public void draw(Minecraft client, boolean preview) {
		Style s = style();
		if (layout.is("compact")) {
			HudPainter.rows(client, s, rows(client, preview));
			return;
		}
		HudPainter.panel(s, width(client, preview), height(client, preview) - s.edgeDepth());
		int x = s.padX;
		int y = s.padY;
		List<MobEffectInstance> list = effects(client, preview);
		for (int i = 0; i < list.size(); i++) {
			MobEffectInstance e = list.get(i);
			Gfx.effectIcon(e, x, y, ICON);
			String time = time(i, e);
			int tx = x + ICON + 3;
			if (layout.is("full")) {
				int c = effectColors.isOn() ? Effects.color(e) : s.valueColor(i * 0.1f);
				HudPainter.text(client, s, title(i, e), tx, y, c);
				HudPainter.text(client, s, time, tx, y + 10, s.panelLabel());
			} else {
				HudPainter.text(client, s, time, tx, y + 5, s.valueColor(i * 0.1f));
			}
			y += rowHeight() + 2;
		}
	}
}
