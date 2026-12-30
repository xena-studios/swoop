package com.swoopclient.mc.hud.modules;

import com.swoopclient.common.hud.TextSlot;
import com.swoopclient.common.settings.BoolSetting;
import com.swoopclient.common.settings.EnumSetting;
import com.swoopclient.mc.hud.HudModule;
import com.swoopclient.mc.gui.Draw;
import com.swoopclient.mc.hud.HudPainter;
import com.swoopclient.mc.hud.Style;
import com.swoopclient.mc.platform.Gfx;
import net.minecraft.client.Minecraft;
import net.minecraft.world.entity.EquipmentSlot;
import net.minecraft.world.item.ItemStack;
import net.minecraft.world.item.Items;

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

	private static final EquipmentSlot[] SLOTS = {EquipmentSlot.HEAD, EquipmentSlot.CHEST, EquipmentSlot.LEGS, EquipmentSlot.FEET};
	/** Refilled on every call (no new list each frame); callers use it before the next call. */
	private final List<ItemStack> items = new ArrayList<ItemStack>();
	/** Durability text per entry, rebuilt when the entry's numbers change. */
	private final TextSlot[] labels = {new TextSlot(), new TextSlot(), new TextSlot(), new TextSlot(), new TextSlot(), new TextSlot()};
	private List<ItemStack> samples;

	private List<ItemStack> items(Minecraft client, boolean preview) {
		List<ItemStack> out = items;
		out.clear();
		if (client.player != null) {
			for (int i = 0; i < SLOTS.length; i++) {
				ItemStack s = client.player.getItemBySlot(SLOTS[i]);
				if (!s.isEmpty()) {
					out.add(s);
				}
			}
			if (held.isOn() && !client.player.getMainHandItem().isEmpty()) {
				out.add(client.player.getMainHandItem());
			}
		}
		// Newer versions can only build item stacks once a world's registries are loaded.
		if (out.isEmpty() && preview && client.level != null) {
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
		} else if (client.level == null) {
			samples = null; // item stacks belong to a world's registries
		}
		return out;
	}

	private static ItemStack sample(net.minecraft.world.item.Item item, int damage) {
		ItemStack s = new ItemStack(item);
		s.setDamageValue(damage);
		return s;
	}

	private static boolean damageable(ItemStack s) {
		return s.isDamageableItem() && s.getMaxDamage() > 0;
	}

	/** The text next to entry {@code i}: durability left, a percentage, a stack count or nothing. */
	private String label(int i, ItemStack s) {
		if (durability.is("bar") && damageable(s)) {
			return "";
		}
		TextSlot t = labels[Math.min(i, labels.length - 1)];
		if (durability.is("none") || !damageable(s)) {
			return s.getCount() > 1 ? t.of(s.getCount()) : "";
		}
		int left = s.getMaxDamage() - s.getDamageValue();
		if (durability.is("percent")) {
			return t.of(Math.round(100f * left / s.getMaxDamage()), "%");
		}
		return t.of(left);
	}

	private int color(Style style, ItemStack s) {
		if (!damageable(s)) {
			return style.text;
		}
		float f = (float) (s.getMaxDamage() - s.getDamageValue()) / s.getMaxDamage();
		if (f > 0.6F) {
			return 0xFF6BD88A;
		}
		return f > 0.25F ? 0xFFF2C94C : 0xFFFB718C;
	}

	private int entryWidth(Minecraft client, int i, ItemStack s) {
		if (durability.is("bar") && damageable(s)) {
			return ICON + 3 + BAR;
		}
		String l = label(i, s);
		return ICON + (l.isEmpty() ? 0 : 3 + HudPainter.width(client, style(), l));
	}

	private static final int BAR = 22;

	@Override
	public boolean hasContent(Minecraft client) {
		return !items(client, false).isEmpty();
	}

	@Override
	public int width(Minecraft client, boolean preview) {
		List<ItemStack> items = items(client, preview);
		int w = 0;
		for (int i = 0; i < items.size(); i++) {
			ItemStack s = items.get(i);
			w = direction.is("vertical") ? Math.max(w, entryWidth(client, i, s)) : w + entryWidth(client, i, s) + GAP * 2;
		}
		if (!direction.is("vertical") && !items.isEmpty()) {
			w -= GAP * 2;
		}
		if (preview && items.isEmpty()) {
			return HudPainter.width(client, style(), "Armour") + 2 * style().padX;
		}
		return Math.max(ICON, w) + 2 * style().padX;
	}

	@Override
	public int height(Minecraft client, boolean preview) {
		int n = Math.max(1, items(client, preview).size());
		int inner = direction.is("vertical") ? n * ICON + (n - 1) * GAP : ICON;
		Style style = style();
		return inner + 2 * style.padY + style.edgeDepth();
	}

	@Override
	public void draw(Minecraft client, boolean preview) {
		Style style = style();
		if (preview && items(client, true).isEmpty()) {
			// On the title screen there are no items to show: a labelled stand-in.
			HudPainter.panel(style, width(client, true), height(client, true) - style.edgeDepth());
			HudPainter.text(client, style, "Armour", style.padX, style.padY + 4, style.text);
			return;
		}
		HudPainter.panel(style, width(client, preview), height(client, preview) - style.edgeDepth());
		int x = style.padX;
		int y = style.padY;
		List<ItemStack> items = items(client, preview);
		for (int i = 0; i < items.size(); i++) {
			ItemStack s = items.get(i);
			Gfx.item(s, x, y);
			if (durability.is("bar") && damageable(s)) {
				float f = (float) (s.getMaxDamage() - s.getDamageValue()) / s.getMaxDamage();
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
