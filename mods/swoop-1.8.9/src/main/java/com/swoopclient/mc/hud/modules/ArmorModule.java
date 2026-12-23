package com.swoopclient.mc.hud.modules;

import com.mojang.blaze3d.platform.GlStateManager;
import com.swoopclient.common.hud.TextSlot;
import com.swoopclient.common.settings.BoolSetting;
import com.swoopclient.common.settings.EnumSetting;
import com.swoopclient.mc.hud.HudModule;
import com.swoopclient.mc.gui.Draw;
import com.swoopclient.mc.hud.HudPainter;
import com.swoopclient.mc.hud.Style;
import com.swoopclient.mc.core.Mc;
import net.minecraft.client.MinecraftClient;
import net.minecraft.client.render.DiffuseLighting;
import net.minecraft.item.ItemStack;
import net.minecraft.item.Items;

import java.util.ArrayList;
import java.util.List;

/** Your armour (and held item) with durability. */
public final class ArmorModule extends HudModule {
	private static final int ICON = 16;
	private static final int GAP = 2;

	private final EnumSetting durability;
	private final EnumSetting direction;
	private final BoolSetting held;

	public ArmorModule() {
		super("armor", "Armour", true, 1, 0.7);
		describe("Your armour and held item, with durability.");
		durability = add(new EnumSetting("durability", "Durability", "remaining",
				new String[] {"remaining", "percent", "bar", "none"}, new String[] {"Number", "Percent", "Bar", "Hidden"}));
		direction = add(new EnumSetting("direction", "Direction", "vertical",
				new String[] {"vertical", "horizontal"}, new String[] {"Vertical", "Horizontal"}));
		held = add(new BoolSetting("held", "Show held item", true));
	}

	/** Refilled on every call (no new list each frame); callers use it before the next call. */
	private final List<ItemStack> items = new ArrayList<ItemStack>();
	/** Durability text per entry, rebuilt when the entry's numbers change. */
	private final TextSlot[] labels = {new TextSlot(), new TextSlot(), new TextSlot(), new TextSlot(), new TextSlot(), new TextSlot()};
	private List<ItemStack> samples;

	private List<ItemStack> items(MinecraftClient client, boolean preview) {
		List<ItemStack> out = items;
		out.clear();
		if (client.player != null) {
			for (int i = 3; i >= 0; i--) {
				ItemStack piece = Mc.armor(client.player, i);
				if (!Mc.empty(piece)) {
					out.add(piece);
				}
			}
			if (held.isOn() && !Mc.empty(client.player.getMainHandStack())) {
				out.add(client.player.getMainHandStack());
			}
		}
		if (out.isEmpty() && preview) {
			if (samples == null) {
				samples = new ArrayList<ItemStack>();
				samples.add(sample(Items.DIAMOND_HELMET, 40));
				samples.add(sample(Items.DIAMOND_CHESTPLATE, 120));
				samples.add(sample(Items.DIAMOND_LEGGINGS, 300));
				samples.add(sample(Items.DIAMOND_BOOTS, 380));
				samples.add(sample(Items.DIAMOND_SWORD, 200));
			}
			for (int i = 0; i < (held.isOn() ? 5 : 4); i++) {
				out.add(samples.get(i));
			}
		}
		return out;
	}

	private static ItemStack sample(net.minecraft.item.Item item, int damage) {
		return new ItemStack(item, 1, damage);
	}

	private static boolean damageable(ItemStack s) {
		return s.isDamageable() && s.getMaxDamage() > 0;
	}

	/** The text next to entry {@code i}: durability left, a percentage, a stack count or nothing. */
	private String label(int i, ItemStack s) {
		if (durability.is("bar") && damageable(s)) {
			return "";
		}
		TextSlot t = labels[Math.min(i, labels.length - 1)];
		if (durability.is("none") || !damageable(s)) {
			return Mc.count(s) > 1 ? t.of(Mc.count(s)) : "";
		}
		int left = s.getMaxDamage() - s.getDamage();
		if (durability.is("percent")) {
			return t.of(Math.round(100f * left / s.getMaxDamage()), "%");
		}
		return t.of(left);
	}

	private int color(Style style, ItemStack s) {
		if (!damageable(s)) {
			return style.text;
		}
		float f = (float) (s.getMaxDamage() - s.getDamage()) / s.getMaxDamage();
		if (f > 0.6F) {
			return 0xFF6BD88A;
		}
		return f > 0.25F ? 0xFFF2C94C : 0xFFFB718C;
	}

	private int entryWidth(MinecraftClient client, int i, ItemStack s) {
		if (durability.is("bar") && damageable(s)) {
			return ICON + 3 + BAR;
		}
		String l = label(i, s);
		return ICON + (l.isEmpty() ? 0 : 3 + client.textRenderer.getStringWidth(l));
	}

	private static final int BAR = 22;

	@Override
	public boolean hasContent(MinecraftClient client) {
		return !items(client, false).isEmpty();
	}

	@Override
	public int width(MinecraftClient client, boolean preview) {
		List<ItemStack> items = items(client, preview);
		int w = 0;
		for (int i = 0; i < items.size(); i++) {
			ItemStack s = items.get(i);
			w = direction.is("vertical") ? Math.max(w, entryWidth(client, i, s)) : w + entryWidth(client, i, s) + GAP * 2;
		}
		if (!direction.is("vertical") && !items.isEmpty()) {
			w -= GAP * 2;
		}
		return Math.max(ICON, w) + 2 * style().padX;
	}

	@Override
	public int height(MinecraftClient client, boolean preview) {
		int n = Math.max(1, items(client, preview).size());
		int inner = direction.is("vertical") ? n * ICON + (n - 1) * GAP : ICON;
		Style style = style();
		return inner + 2 * style.padY + style.edgeDepth();
	}

	@Override
	public void draw(MinecraftClient client, boolean preview) {
		Style style = style();
		HudPainter.panel(style, width(client, preview), height(client, preview) - style.edgeDepth());
		int x = style.padX;
		int y = style.padY;
		List<ItemStack> items = items(client, preview);
		for (int i = 0; i < items.size(); i++) {
			ItemStack s = items.get(i);
			GlStateManager.enableRescaleNormal();
			DiffuseLighting.enable();
			Mc.renderItem(client, s, x, y);
			DiffuseLighting.disable();
			GlStateManager.disableRescaleNormal();
			GlStateManager.disableLighting();
			GlStateManager.enableBlend();
			if (durability.is("bar") && damageable(s)) {
				float f = (float) (s.getMaxDamage() - s.getDamage()) / s.getMaxDamage();
				int bx = x + ICON + 3;
				Draw.rect(bx, y + 6, BAR, 4, 0xC0000000);
				Draw.rect(bx, y + 6, Math.max(1, Math.round(BAR * f)), 3, color(style, s) == style.text ? style.panelLabel() : color(style, s));
			} else {
				String l = label(i, s);
				if (!l.isEmpty()) {
					HudPainter.text(client, style, l, x + ICON + 3, y + 4, color(style, s));
				}
			}
			if (direction.is("vertical")) {
				y += ICON + GAP;
			} else {
				x += entryWidth(client, i, s) + GAP * 2;
			}
		}
	}
}
