package com.swoopclient.mc.hud.modules;

import com.mojang.blaze3d.platform.GlStateManager;
import com.swoopclient.common.hud.Rows;
import com.swoopclient.common.hud.TextSlot;
import com.swoopclient.common.settings.EnumSetting;
import com.swoopclient.common.settings.BoolSetting;
import com.swoopclient.mc.hud.HudModule;
import com.swoopclient.mc.hud.HudPainter;
import com.swoopclient.mc.hud.Style;
import net.minecraft.client.MinecraftClient;
import net.minecraft.client.gui.DrawableHelper;
import net.minecraft.client.resource.language.I18n;
import net.minecraft.entity.effect.StatusEffect;
import net.minecraft.entity.effect.StatusEffectInstance;
import net.minecraft.util.Identifier;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;

/** Active potion effects with their time left. */
public final class PotionsModule extends HudModule {
	private static final Identifier INVENTORY = new Identifier("textures/gui/container/inventory.png");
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
	private final List<StatusEffectInstance> effects = new ArrayList<StatusEffectInstance>();
	private List<StatusEffectInstance> samples;
	/** Per entry: its name and level, and its time left, rebuilt when they change. */
	private TextSlot[] titles = new TextSlot[0];
	private TextSlot[] times = new TextSlot[0];
	private final Rows rows = new Rows();
	private final int[] size = new int[2];

	private List<StatusEffectInstance> effects(MinecraftClient client, boolean preview) {
		List<StatusEffectInstance> out = effects;
		out.clear();
		if (client.player != null && !client.player.getStatusEffectInstances().isEmpty()) {
			out.addAll(client.player.getStatusEffectInstances());
		}
		if (out.isEmpty() && preview) {
			if (samples == null) {
				//? if >=1.9 {
				/*samples = Arrays.asList(
						new StatusEffectInstance(net.minecraft.entity.effect.StatusEffects.SPEED, 1800, 1),
						new StatusEffectInstance(net.minecraft.entity.effect.StatusEffects.STRENGTH, 900, 0),
						new StatusEffectInstance(net.minecraft.entity.effect.StatusEffects.FIRE_RESISTANCE, 3600, 0));
				*///?} else {
				samples = Arrays.asList(
						new StatusEffectInstance(StatusEffect.SPEED.getId(), 1800, 1),
						new StatusEffectInstance(StatusEffect.STRENGTH.getId(), 900, 0),
						new StatusEffectInstance(StatusEffect.FIRE_RESISTANCE.getId(), 3600, 0));
				//?}
			}
			out.addAll(samples);
		}
		if (titles.length < out.size()) {
			int n = titles.length;
			titles = Arrays.copyOf(titles, out.size());
			times = Arrays.copyOf(times, out.size());
			for (int i = n; i < out.size(); i++) {
				titles[i] = new TextSlot();
				times[i] = new TextSlot();
			}
		}
		return out;
	}

	private String title(MinecraftClient client, int i, StatusEffectInstance e) {
		TextSlot t = titles[i];
		int level = e.getAmplifier() + 1;
		if (t.changed(id(e), level, client.options.language)) {
			String name = I18n.translate(effect(e).getTranslationKey());
			t.set(level > 1 ? name + " " + roman(level) : name);
		}
		return t.get();
	}

	private String time(int i, StatusEffectInstance e) {
		TextSlot t = times[i];
		if (t.changed(e.isPermanent() ? -1 : e.getDuration() / 20)) {
			//? if >=1.9 {
			/*t.set(StatusEffect.method_2436(e, 1.0F));
			*///?} else {
			t.set(StatusEffect.getFormattedDuration(e));
			//?}
		}
		return t.get();
	}

	private static StatusEffect effect(StatusEffectInstance e) {
		//? if >=1.9 {
		/*return e.getStatusEffect();
		*///?} else {
		return StatusEffect.STATUS_EFFECTS[e.getEffectId()];
		//?}
	}

	private static int id(StatusEffectInstance e) {
		//? if >=1.9 {
		/*return StatusEffect.getIndex(e.getStatusEffect());
		*///?} else {
		return e.getEffectId();
		//?}
	}

	private static final String[] ROMAN = {"", "I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X"};

	private static String roman(int n) {
		return n < ROMAN.length ? ROMAN[n] : Integer.toString(n);
	}

	/** Compact layout: rows of [name, time] drawn like any text rows. */
	private Rows rows(MinecraftClient client, boolean preview) {
		rows.clear();
		List<StatusEffectInstance> list = effects(client, preview);
		for (int i = 0; i < list.size(); i++) {
			rows.add(title(client, i, list.get(i)), time(i, list.get(i)));
		}
		return rows;
	}

	private int rowHeight() {
		return layout.is("full") ? 20 : ICON;
	}

	@Override
	public boolean hasContent(MinecraftClient client) {
		return client.player != null && !client.player.getStatusEffectInstances().isEmpty();
	}

	@Override
	public int width(MinecraftClient client, boolean preview) {
		Style s = style();
		if (layout.is("compact")) {
			HudPainter.measureRows(client, s, rows(client, preview), size);
			return size[0];
		}
		int w = 0;
		List<StatusEffectInstance> list = effects(client, preview);
		for (int i = 0; i < list.size(); i++) {
			StatusEffectInstance e = list.get(i);
			int tw = client.textRenderer.getStringWidth(time(i, e));
			if (layout.is("full")) {
				tw = Math.max(tw, client.textRenderer.getStringWidth(title(client, i, e)));
			}
			w = Math.max(w, ICON + 3 + tw);
		}
		return Math.max(ICON, w) + 2 * s.padX;
	}

	@Override
	public int height(MinecraftClient client, boolean preview) {
		Style s = style();
		if (layout.is("compact")) {
			HudPainter.measureRows(client, s, rows(client, preview), size);
			return size[1];
		}
		int n = Math.max(1, effects(client, preview).size());
		return n * rowHeight() + (n - 1) * 2 + 2 * s.padY + s.edgeDepth();
	}

	@Override
	public void draw(MinecraftClient client, boolean preview) {
		Style s = style();
		if (layout.is("compact")) {
			HudPainter.rows(client, s, rows(client, preview));
			return;
		}
		HudPainter.panel(s, width(client, preview), height(client, preview) - s.edgeDepth());
		int x = s.padX;
		int y = s.padY;
		List<StatusEffectInstance> list = effects(client, preview);
		for (int i = 0; i < list.size(); i++) {
			StatusEffectInstance e = list.get(i);
			StatusEffect effect = effect(e);
			if (effect != null && effect.hasIcon()) {
				GlStateManager.color(1, 1, 1, 1);
				GlStateManager.enableBlend();
				client.getTextureManager().bindTexture(INVENTORY);
				int icon = effect.getIconLevel();
				DrawableHelper.drawTexture(x, y, icon % 8 * 18, 198 + icon / 8 * 18, ICON, ICON, 256, 256);
			}
			String time = time(i, e);
			int tx = x + ICON + 3;
			if (layout.is("full")) {
				int c = effectColors.isOn() && effect != null ? (0xFF000000 | effect.getColor()) : s.valueColor(i * 0.1f);
				HudPainter.text(client, s, title(client, i, e), tx, y, c);
				HudPainter.text(client, s, time, tx, y + 10, s.panelLabel());
			} else {
				HudPainter.text(client, s, time, tx, y + 5, s.valueColor(i * 0.1f));
			}
			y += rowHeight() + 2;
		}
	}
}
