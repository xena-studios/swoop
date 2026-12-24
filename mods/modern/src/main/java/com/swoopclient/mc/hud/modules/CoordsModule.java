package com.swoopclient.mc.hud.modules;

import com.swoopclient.mc.platform.Mc;
import com.swoopclient.common.hud.Rows;
import com.swoopclient.common.hud.TextSlot;
import com.swoopclient.common.settings.BoolSetting;
import com.swoopclient.common.settings.EnumSetting;
import com.swoopclient.mc.hud.HudModule;
import com.swoopclient.mc.hud.HudPainter;
import net.minecraft.client.Minecraft;
import net.minecraft.core.BlockPos;
import net.minecraft.core.Direction;
import net.minecraft.util.Mth;
import net.minecraft.world.entity.Entity;

/** Position, facing and biome. */
public final class CoordsModule extends HudModule {
	private final EnumSetting layout;
	private final BoolSetting facing;
	private final BoolSetting biome;

	public CoordsModule() {
		super("coords", "Coordinates", true, 0, 0.115);
		describe("Your position, the way you're facing and the biome.");
		layout = add(new EnumSetting("layout", "Layout", "lines",
				new String[] {"lines", "compact"}, new String[] {"One per line", "One line"}));
		facing = add(new BoolSetting("facing", "Show facing", true));
		biome = add(new BoolSetting("biome", "Show biome", true));
	}

	private final Rows rows = new Rows();
	private final TextSlot xyz = new TextSlot();
	private final TextSlot xText = new TextSlot();
	private final TextSlot yText = new TextSlot();
	private final TextSlot zText = new TextSlot();
	/** The biome is looked up again only when the block or the level changes. */
	private long biomeAt = Long.MIN_VALUE;
	private Object biomeLevel;
	private String biomeName = "Plains";

	/** Rows of [label, value], rebuilt from cached text (nothing new while you stand still). */
	private Rows rows(Minecraft client, boolean preview) {
		rows.clear();
		Entity p = Mc.positionHidden() ? null : client.getCameraEntity() != null ? client.getCameraEntity() : client.player;
		int x = 128, y = 64, z = -342;
		Direction dir = Direction.NORTH;
		String biomeText = "Plains";
		if (p != null) {
			BlockPos pos = Mc.blockPos(p);
			x = pos.getX();
			y = Mth.floor(p.getBoundingBox().minY);
			z = pos.getZ();
			dir = p.getDirection();
			if (client.level != null) {
				long at = pos.asLong();
				if (at != biomeAt || client.level != biomeLevel) {
					biomeAt = at;
					biomeLevel = client.level;
					String name = com.swoopclient.mc.platform.Mc.biome(client.level, pos);
					if (!name.equals(biomeName)) {
						biomeName = name;
					}
				}
				biomeText = biomeName;
			}
		} else if (!preview) {
			return rows;
		}
		if (layout.is("compact")) {
			if (xyz.changed(x, (long) y << 32 | (z & 0xFFFFFFFFL))) {
				xyz.start().append(x).append(", ").append(y).append(", ").append(z);
				xyz.done();
			}
			rows.add("XYZ", xyz.get());
		} else {
			rows.add("X", xText.of(x));
			rows.add("Y", yText.of(y));
			rows.add("Z", zText.of(z));
		}
		if (facing.isOn()) {
			rows.add("Facing", facingText(dir));
		}
		if (biome.isOn()) {
			rows.add("Biome", biomeText);
		}
		return rows;
	}

	private static String facingText(Direction d) {
		switch (d) {
			case NORTH: return "North (-Z)";
			case SOUTH: return "South (+Z)";
			case WEST: return "West (-X)";
			case EAST: return "East (+X)";
			default: return d.getName();
		}
	}

	@Override
	public boolean hasContent(Minecraft client) {
		return client.player != null && !Mc.positionHidden();
	}

	private final int[] size = new int[2];

	@Override
	public int width(Minecraft client, boolean preview) {
		HudPainter.measureRows(client, style(), rows(client, preview), size);
		return size[0];
	}

	@Override
	public int height(Minecraft client, boolean preview) {
		HudPainter.measureRows(client, style(), rows(client, preview), size);
		return size[1];
	}

	@Override
	public void draw(Minecraft client, boolean preview) {
		HudPainter.rows(client, style(), rows(client, preview));
	}
}
