package com.swoopclient.mc.debug;

import com.swoopclient.common.debug.FrameStats;
import com.swoopclient.common.hud.Decimal;
import com.swoopclient.common.hud.Rows;
import com.swoopclient.common.hud.TextSlot;
import com.swoopclient.common.settings.BoolSetting;
import com.swoopclient.mc.hud.HudModule;
import com.swoopclient.mc.hud.HudPainter;
import net.minecraft.client.MinecraftClient;
import net.minecraft.entity.Entity;
import net.minecraft.util.math.BlockPos;
import net.minecraft.util.math.MathHelper;
import net.minecraft.world.LightType;
import net.minecraft.world.chunk.Chunk;

/**
 * Pinned debug lines: a few of F3's values kept on screen during play, drawn in the HUD's
 * styles and placed in the HUD editor. Position lines follow reduced debug info like F3 does.
 */
public final class DebugPinsModule extends HudModule {
	private final BoolSetting frameTime;
	private final BoolSetting low;
	private final BoolSetting chunk;
	private final BoolSetting light;
	private final BoolSetting memory;
	private final BoolSetting tps;
	private final BoolSetting entities;

	DebugPinsModule() {
		super("debugpins", "Pinned debug lines", false, 0, 0.6);
		describe("Keep a few debug values on screen without opening F3.");
		notServerBlockable(); // nothing beyond what F3 shows the player anyway
		frameTime = add(new BoolSetting("frameTime", "Frame time", true));
		low = add(new BoolSetting("low", "1% low FPS", true));
		chunk = add(new BoolSetting("chunk", "Chunk position", false));
		light = add(new BoolSetting("light", "Light level", true));
		memory = add(new BoolSetting("memory", "Memory", true));
		tps = add(new BoolSetting("tps", "Server TPS", true));
		entities = add(new BoolSetting("entities", "Entities rendered", false));
	}

	private final Rows rows = new Rows();
	private final int[] size = new int[2];
	private final TextSlot frameText = new TextSlot();
	private final TextSlot lowText = new TextSlot();
	private final TextSlot chunkText = new TextSlot();
	private final TextSlot lightText = new TextSlot();
	private final TextSlot memoryText = new TextSlot();
	private final TextSlot tpsText = new TextSlot();
	private final TextSlot entitiesText = new TextSlot();

	/** The lines, refilled from cached text: a value's text is rebuilt only when it changes. */
	private Rows rows(MinecraftClient client, boolean preview) {
		Rows rows = this.rows;
		rows.clear();
		if (preview && client.world == null) {
			rows.add("Frame", "6.9 ms");
			rows.add("1% low", "88 FPS");
			rows.add("Light", "15");
			rows.add("Memory", "41%");
			rows.add("TPS", "20.0");
			return rows;
		}
		FrameStats st = DebugData.frameStats(client);
		if (frameTime.isOn() && st.count > 0) {
			if (frameText.changed(Double.doubleToLongBits(st.avgMs))) {
				Decimal.append(frameText.start(), st.avgMs, 1).append(" ms");
				frameText.done();
			}
			rows.add("Frame", frameText.get());
		}
		if (low.isOn() && st.count > 0) {
			if (lowText.changed(Double.doubleToLongBits(st.low1Fps))) {
				Decimal.append(lowText.start(), st.low1Fps, 0).append(" FPS");
				lowText.done();
			}
			rows.add("1% low", lowText.get());
		}
		boolean reduced = BetterF3.reducedDebugInfo(client);
		Entity e = com.swoopclient.mc.core.Mc.cameraEntity(client);
		if (!reduced && e != null && client.world != null) {
			int bx = MathHelper.floor(e.x);
			int by = MathHelper.floor(com.swoopclient.mc.core.Mc.box(e).minY);
			int bz = MathHelper.floor(e.z);
			if (chunk.isOn()) {
				if (chunkText.changed(bx >> 4, bz >> 4)) {
					chunkText.start().append(bx >> 4).append(' ').append(bz >> 4);
					chunkText.done();
				}
				rows.add("Chunk", chunkText.get());
			}
			if (light.isOn()) {
				//? if <1.8 {
				/*if (by >= 0 && by < 256 && client.world.isPosLoaded(bx, by, bz)) {
					Chunk c = client.world.getChunk(bx >> 4, bz >> 4);
					int level = c.method_3905(bx & 15, by, bz & 15, 0);
					int block = c.method_3890(LightType.BLOCK, bx & 15, by, bz & 15);
				*///?} else {
				if (pos == null || pos.getX() != bx || pos.getY() != by || pos.getZ() != bz) {
					pos = new BlockPos(bx, by, bz);
				}
				if (client.world.blockExists(pos)) {
					Chunk c = client.world.getChunk(pos);
					int level = c.getLightLevel(pos, 0);
					int block = c.getLightAtPos(LightType.BLOCK, pos);
				//?}
					if (lightText.changed(level, block)) {
						lightText.start().append(level).append(" (block ").append(block).append(')');
						lightText.done();
					}
					rows.add("Light", lightText.get());
				}
			}
		}
		if (memory.isOn()) {
			Runtime rt = Runtime.getRuntime();
			long used = rt.totalMemory() - rt.freeMemory();
			rows.add("Memory", memoryText.of(Math.round(used * 100f / rt.maxMemory()), "%"));
		}
		if (tps.isOn() && client.world != null && !client.isInSingleplayer()) {
			double t = BetterF3.MODULE.tpsEstimator.tps();
			if (Double.isNaN(t)) {
				rows.add("TPS", "...");
			} else {
				if (tpsText.changed(Double.doubleToLongBits(t))) {
					Decimal.append(tpsText.start(), t, 1);
					tpsText.done();
				}
				rows.add("TPS", tpsText.get());
			}
		}
		if (entities.isOn() && client.worldRenderer != null) {
			String s = client.worldRenderer.getEntitiesDebugString();
			int comma = s.indexOf(',');
			StringBuilder b = entitiesText.start();
			if (comma > 3) {
				b.append(s, 3, comma);
			} else {
				b.append(s);
			}
			trim(b);
			rows.add("Entities", entitiesText.done());
		}
		return rows;
	}

	/** The block the light line reads, kept while the camera stays in it. */
	private BlockPos pos;

	/** {@code String.trim} on a builder: drops characters up to ' ' at both ends. */
	private static void trim(StringBuilder b) {
		int end = b.length();
		while (end > 0 && b.charAt(end - 1) <= ' ') {
			end--;
		}
		b.setLength(end);
		int start = 0;
		while (start < b.length() && b.charAt(start) <= ' ') {
			start++;
		}
		b.delete(0, start);
	}

	@Override
	public boolean hasContent(MinecraftClient client) {
		return client.world != null && !rows(client, false).isEmpty();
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
