package com.swoopclient.mc.hud.modules;

import com.swoopclient.common.hud.Rows;
import com.swoopclient.common.hud.TextSlot;
import com.swoopclient.common.settings.BoolSetting;
import com.swoopclient.common.settings.EnumSetting;
import com.swoopclient.mc.hud.HudModule;
import com.swoopclient.mc.hud.HudPainter;
import net.minecraft.client.MinecraftClient;
import net.minecraft.entity.Entity;
import net.minecraft.util.math.BlockPos;
import net.minecraft.util.math.Direction;
import net.minecraft.util.math.MathHelper;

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
	/** The biome is looked up again only when the block or the world changes. */
	private int biomeX;
	private int biomeY;
	private int biomeZ;
	private Object biomeWorld;
	private String biomeName = "Plains";
	private final int[] size = new int[2];

	/** Rows of [label, value], rebuilt from cached text (nothing new while you stand still). */
	private Rows rows(MinecraftClient client, boolean preview) {
		rows.clear();
		Entity p = com.swoopclient.mc.core.Mc.positionHidden(client) ? null
				: com.swoopclient.mc.core.Mc.cameraEntity(client) != null ? com.swoopclient.mc.core.Mc.cameraEntity(client) : client.player;
		int x = 128, y = 64, z = -342;
		Direction dir = Direction.NORTH;
		String biomeText = "Plains";
		if (p != null) {
			x = MathHelper.floor(p.x);
			y = MathHelper.floor(com.swoopclient.mc.core.Mc.box(p).minY);
			z = MathHelper.floor(p.z);
			//? if <1.8 {
			/*dir = new Direction[] {Direction.SOUTH, Direction.WEST, Direction.NORTH, Direction.EAST}[com.swoopclient.mc.core.Mc.horizontalFacing(p)];
			*///?} else {
			dir = p.getHorizontalDirection();
			//?}
			if (client.world != null) {
				int bx = MathHelper.floor(p.x);
				int by = MathHelper.floor(p.y);
				int bz = MathHelper.floor(p.z);
				if (client.world != biomeWorld || bx != biomeX || by != biomeY || bz != biomeZ) {
					biomeWorld = client.world;
					biomeX = bx;
					biomeY = by;
					biomeZ = bz;
					//? if >=1.9 {
					/*String name = client.world.getBiome(new BlockPos(p.x, p.y, p.z)).getName();
					*///?} else if <1.8 {
					/*String name = client.world.getBiome(bx, bz).name;
					*///?} else {
					String name = client.world.getBiome(new BlockPos(p.x, p.y, p.z)).name;
					//?}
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
			//? if <1.8 {
			/*default: return d.name().toLowerCase(java.util.Locale.ROOT);
			*///?} else {
			default: return d.getName();
			//?}
		}
	}

	@Override
	public boolean hasContent(MinecraftClient client) {
		return client.player != null && !com.swoopclient.mc.core.Mc.positionHidden(client);
	}

	@Override
	public int width(MinecraftClient client, boolean preview) {
		HudPainter.measureRows(client, style(), rows(client, preview), size);
		return size[0];
	}

	@Override
	public int height(MinecraftClient client, boolean preview) {
		HudPainter.measureRows(client, style(), rows(client, preview), size);
		return size[1];
	}

	@Override
	public void draw(MinecraftClient client, boolean preview) {
		HudPainter.rows(client, style(), rows(client, preview));
	}
}
