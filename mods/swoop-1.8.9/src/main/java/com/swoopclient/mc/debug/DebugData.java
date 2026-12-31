package com.swoopclient.mc.debug;

import com.google.common.collect.ImmutableMap;
import com.mojang.blaze3d.platform.GLX;
import com.swoopclient.common.Module;
import com.swoopclient.common.debug.FrameStats;
import com.swoopclient.common.debug.Level;
import com.swoopclient.common.debug.Section;
import com.swoopclient.mc.SwoopMod;
import net.minecraft.block.Block;
//? if >=1.8 {
import net.minecraft.block.BlockState;
//?}
import net.minecraft.client.MinecraftClient;
//? if >=1.8 {
import net.minecraft.client.network.PlayerListEntry;
//?}
import net.minecraft.client.network.ServerInfo;
import net.minecraft.entity.Entity;
import net.minecraft.entity.EntityType;
//? if >=1.8 {
import net.minecraft.state.property.Property;
//?}
import net.minecraft.util.MetricsData;
import net.minecraft.util.hit.BlockHitResult;
import net.minecraft.util.math.BlockPos;
import net.minecraft.util.math.Direction;
import net.minecraft.util.math.MathHelper;
import net.minecraft.world.LightType;
import net.minecraft.world.chunk.Chunk;
//? if >=1.8 {
import net.minecraft.world.level.LevelGeneratorType;
//?}
import org.lwjgl.opengl.Display;
import org.lwjgl.opengl.GL11;

import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * The debug screen's sections, built from the same game state vanilla's F3 reads. Under reduced
 * debug info, Position and Target are left out entirely, as vanilla leaves them out.
 */
final class DebugData {
	private static final Pattern CHUNK_UPDATES = Pattern.compile("\\((\\d+) chunk updates?\\)");
	private static final Pattern CHUNKS = Pattern.compile("C: (\\d+)/(\\d+)");
	private static final Pattern ENTITIES = Pattern.compile("E: (\\d+)/(\\d+)");

	private static final FrameStats STATS = new FrameStats();
	/** Read once: these don't change while the game runs. */
	private static String gpuName;
	private static String glVersion;
	private static String cpuName;

	private DebugData() {
	}

	static Section build(String id, MinecraftClient client, BetterF3 f3, boolean reduced) {
		switch (id) {
			case "performance": return performance(client, f3);
			case "position": return reduced ? null : position(client, f3);
			case "target": return reduced ? null : target(client, f3);
			case "system": return system(client, f3);
			case "server": return server(client, f3);
			default: return null;
		}
	}

	static FrameStats frameStats(MinecraftClient client) {
		MetricsData m = DebugScreen.metrics(client);
		return STATS.compute(m.getSamples(), m.getStartIndex(), m.getCurrentIndex());
	}

	// ---------------------------------------------------------------- performance

	private static Section performance(MinecraftClient client, BetterF3 f3) {
		Section s = new Section("performance", "Performance");
		int fps = com.swoopclient.mc.core.Mc.fps();
		s.row("FPS", Integer.toString(fps), Level.higherIsBetter(fps, 60, 30));
		if (f3.frameTimes.isOn()) {
			FrameStats st = frameStats(client);
			if (st.count > 0) {
				s.row("Frame time", String.format("%.1f ms", st.avgMs), Level.lowerIsBetter(st.avgMs, 16.7, 33.4));
				s.row("Min / max", String.format("%.1f / %.1f ms", st.minMs, st.maxMs), Level.lowerIsBetter(st.maxMs, 33.4, 66.8));
				s.row("1% low", String.format("%.0f FPS", st.low1Fps), Level.higherIsBetter(st.low1Fps, 60, 30));
			}
		}
		if (f3.chunks.isOn()) {
			Matcher u = CHUNK_UPDATES.matcher(nonNull(client.fpsDebugString));
			if (u.find()) {
				s.row("Chunk updates", u.group(1));
			}
			Matcher c = CHUNKS.matcher(nonNull(client.worldRenderer == null ? null : client.worldRenderer.getChunksDebugString()));
			if (c.find()) {
				s.row("Chunks", c.group(1) + " / " + c.group(2) + " rendered");
			}
			s.row("Render distance", client.options.viewDistance + " chunks");
		}
		if (f3.entities.isOn() && client.worldRenderer != null) {
			Matcher e = ENTITIES.matcher(nonNull(client.worldRenderer.getEntitiesDebugString()));
			if (e.find()) {
				s.row("Entities", e.group(1) + " / " + e.group(2) + " rendered");
			}
		}
		if (f3.particles.isOn() && client.particleManager != null) {
			s.row("Particles", client.particleManager.getDebugString());
		}
		return s;
	}

	// ---------------------------------------------------------------- position

	private static Section position(MinecraftClient client, BetterF3 f3) {
		Entity e = com.swoopclient.mc.core.Mc.cameraEntity(client);
		if (e == null || client.world == null) {
			return null;
		}
		Section s = new Section("position", "Position");
		double y = com.swoopclient.mc.core.Mc.box(e).minY;
		int bx = MathHelper.floor(e.x);
		int by = MathHelper.floor(y);
		int bz = MathHelper.floor(e.z);
		s.row("XYZ", String.format("%.3f / %.3f / %.3f", e.x, y, e.z));
		s.row("Block", bx + " " + by + " " + bz);
		if (f3.chunkPos.isOn()) {
			s.row("Chunk", (bx >> 4) + " " + (by >> 4) + " " + (bz >> 4)
					+ "  in " + (bx & 15) + " " + (by & 15) + " " + (bz & 15));
		}
		//? if <1.8 {
		/*Direction d = new Direction[] {Direction.SOUTH, Direction.WEST, Direction.NORTH, Direction.EAST}[com.swoopclient.mc.core.Mc.horizontalFacing(e)];
		if (client.world.isPosLoaded(bx, by, bz)) {
			Chunk chunk = client.world.getChunk(bx >> 4, bz >> 4);
			if (f3.biome.isOn()) {
				s.row("Biome", chunk.getBiome(bx & 15, bz & 15, client.world.getBiomeSource()).name);
			}
			if (f3.light.isOn() && by >= 0 && by < 256) {
				int sky = chunk.method_3890(LightType.SKY, bx & 15, by, bz & 15);
				int block = chunk.method_3890(LightType.BLOCK, bx & 15, by, bz & 15);
				int total = chunk.method_3905(bx & 15, by, bz & 15, 0);
				// Mobs spawn at light 7 and below.
				s.row("Light", total + "  (sky " + sky + ", block " + block + ")", Level.higherIsBetter(total, 8, 1));
			}
		}
		*///?} else {
		BlockPos pos = new BlockPos(e.x, y, e.z);
		Direction d = e.getHorizontalDirection();
		//?}
		s.row("Facing", facing(d) + String.format("  %.1f / %.1f", MathHelper.wrapDegrees(e.yaw), MathHelper.wrapDegrees(e.pitch)));
		//? if >=1.8 {
		if (client.world.blockExists(pos)) {
			Chunk chunk = client.world.getChunk(pos);
			if (f3.biome.isOn()) {
				s.row("Biome", biome(client, chunk, pos));
			}
			if (f3.light.isOn()) {
				int sky = chunk.getLightAtPos(LightType.SKY, pos);
				int block = chunk.getLightAtPos(LightType.BLOCK, pos);
				int total = chunk.getLightLevel(pos, 0);
				// Mobs spawn at light 7 and below.
				s.row("Light", total + "  (sky " + sky + ", block " + block + ")", Level.higherIsBetter(total, 8, 1));
			}
		}
		//?}
		//? if >=1.9 {
		/*s.row("Dimension", client.world.dimension.getDimensionType().getName());
		*///?} else {
		s.row("Dimension", client.world.dimension.getName());
		//?}
		if (f3.day.isOn()) {
			s.row("Day", Long.toString(client.world.getTimeOfDay() / 24000L));
			//? if <1.8 {
			/*s.row("Local difficulty", String.format("%.2f", client.world.getLocalDifficulty(bx, by, bz)));
			*///?} else {
			s.row("Local difficulty", String.format("%.2f", client.world.getLocalDifficulty(pos).getLocalDifficulty()));
			//?}
		}
		return s;
	}

	//? if >=1.9 {
	/*private static String biome(MinecraftClient client, Chunk chunk, BlockPos pos) {
		return chunk.method_11771(pos, client.world.method_3726()).getName();
	}
	*///?} else if >=1.8 {
	private static String biome(MinecraftClient client, Chunk chunk, BlockPos pos) {
		return chunk.getBiomeAt(pos, client.world.getBiomeSource()).name;
	}
	//?}

	private static String facing(Direction d) {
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

	// ---------------------------------------------------------------- target

	private static Section target(MinecraftClient client, BetterF3 f3) {
		BlockHitResult hit = client.result;
		if (hit == null || client.world == null) {
			return null;
		}
		Section s = new Section("target", "Target");
		//? if <1.8 {
		/*if (hit.hitResult == net.minecraft.util.hit.HitResultType.BLOCK) {
			Block block = client.world.getBlock(hit.x, hit.y, hit.z);
			s.row("Block", String.valueOf(Block.REGISTRY.getId(block)));
			s.row("At", hit.x + " " + hit.y + " " + hit.z);
			if (f3.blockProps.isOn()) {
				s.row("Data", Integer.toString(client.world.getBlockData(hit.x, hit.y, hit.z)));
			}
		} else if (hit.hitResult == net.minecraft.util.hit.HitResultType.ENTITY && hit.entity != null) {
			String type = EntityType.getEntityName(hit.entity);
			s.row("Entity", type == null ? hit.entity.getClass().getSimpleName() : type);
			String name = hit.entity.getTranslationKey();
			if (name != null && !name.equals(type)) {
				s.row("Name", name);
			}
		} else {
			return null;
		}
		*///?} else {
		if (hitIs(hit, true) && hit.getBlockPos() != null) {
			BlockPos pos = hit.getBlockPos();
			BlockState state = client.world.getBlockState(pos);
			if (client.world.getGeneratorType() != LevelGeneratorType.DEBUG) {
				state = state.getBlock().getBlockState(state, client.world, pos);
			}
			s.row("Block", String.valueOf(Block.REGISTRY.getIdentifier(state.getBlock())));
			s.row("At", pos.getX() + " " + pos.getY() + " " + pos.getZ());
			if (f3.blockProps.isOn()) {
				@SuppressWarnings({"unchecked", "rawtypes"})
				Map<Property, Comparable> props = (Map) state.getPropertyMap();
				for (Map.Entry<Property, Comparable> p : props.entrySet()) {
					s.row(p.getKey().getName(), String.valueOf(p.getValue()));
				}
			}
		} else if (hitIs(hit, false) && hit.entity != null) {
			String type = EntityType.getEntityName(hit.entity);
			s.row("Entity", type == null ? hit.entity.getClass().getSimpleName() : type);
			String name = hit.entity.getName().asUnformattedString();
			if (name != null && !name.equals(type)) {
				s.row("Name", name);
			}
		} else {
			return null;
		}
		//?}
		return s;
	}

	/** Whether the crosshair is on a block ({@code block}) or an entity (1.8 and 1.8.1 name the type differently). */
	private static boolean hitIs(BlockHitResult hit, boolean block) {
		//? if <1.8.2 {
		/*return hit.hitResult == (block ? net.minecraft.util.hit.HitResultType.BLOCK : net.minecraft.util.hit.HitResultType.ENTITY);
		*///?} else {
		return hit.type == (block ? BlockHitResult.Type.BLOCK : BlockHitResult.Type.ENTITY);
		//?}
	}

	// ---------------------------------------------------------------- system

	private static Section system(MinecraftClient client, BetterF3 f3) {
		Section s = new Section("system", "System");
		s.row("Java", System.getProperty("java.version") + (client.is64Bit() ? " 64-bit" : " 32-bit"));
		Runtime rt = Runtime.getRuntime();
		long max = rt.maxMemory();
		long total = rt.totalMemory();
		long used = total - rt.freeMemory();
		float frac = used / (float) max;
		s.bar("Memory", mib(used) + " / " + mib(max) + " MB  (" + Math.round(frac * 100) + "%)",
				Level.lowerIsBetter(frac, 0.7, 0.9), frac);
		s.row("Allocated", mib(total) + " MB  (" + Math.round(total * 100f / max) + "%)");
		if (f3.gpu.isOn()) {
			if (gpuName == null) {
				gpuName = nonNull(GL11.glGetString(GL11.GL_RENDERER));
				glVersion = nonNull(GL11.glGetString(GL11.GL_VERSION));
				//? if <1.8.2 {
				/*cpuName = ""; // 1.7.10 to 1.8.1 don't read the processor's name
				*///?} else {
				cpuName = nonNull(GLX.getProcessor());
				//?}
			}
			if (!cpuName.isEmpty()) {
				s.row("CPU", cpuName);
			}
			s.row("GPU", gpuName);
			s.row("OpenGL", glVersion);
			s.row("Display", Display.getWidth() + " x " + Display.getHeight());
		}
		return s;
	}

	private static long mib(long bytes) {
		return bytes / 1024L / 1024L;
	}

	// ---------------------------------------------------------------- server

	/** The server's brand. 1.8.2-1.8.7 don't keep it (the same jar runs there): null. */
	private static String serverBrand(MinecraftClient client) {
		//? if <1.8 {
		/*return null; // 1.7.10 doesn't keep it
		*///?} else {
		try {
			return client.player.getServerBrand();
		} catch (NoSuchMethodError e) {
			return null;
		}
		//?}
	}

	private static Section server(MinecraftClient client, BetterF3 f3) {
		if (client.player == null || client.getNetworkHandler() == null) {
			return null;
		}
		Section s = new Section("server", "Server");
		ServerInfo info = client.getCurrentServerEntry();
		if (client.isInSingleplayer()) {
			s.row("World", "Singleplayer");
		} else if (info != null) {
			s.row("Address", info.address);
		}
		String brand = serverBrand(client);
		if (brand != null && !brand.isEmpty()) {
			s.row("Software", brand);
		}
		//? if <1.8 {
		/*if (!client.isInSingleplayer()) {
			String name = client.player.getGameProfile().getName();
			for (Object o : client.getNetworkHandler().field_7911) {
				net.minecraft.client.class_482 entry = (net.minecraft.client.class_482) o;
				if (entry.field_1679.equals(name)) {
					s.row("Ping", entry.field_1680 + " ms", Level.lowerIsBetter(entry.field_1680, 80, 150));
				}
			}
		}
		s.row("Players", Integer.toString(client.getNetworkHandler().field_7911.size()));
		*///?} else {
		PlayerListEntry me = client.getNetworkHandler().getPlayerListEntry(client.player.getUuid());
		if (me != null && !client.isInSingleplayer()) {
			int ping = me.getLatency();
			s.row("Ping", ping + " ms", Level.lowerIsBetter(ping, 80, 150));
		}
		s.row("Players", Integer.toString(client.getNetworkHandler().getPlayerList().size()));
		//?}
		if (f3.tps.isOn()) {
			double tps = com.swoopclient.common.debug.TpsEstimator.SERVER.tps();
			s.row("TPS (estimated)", Double.isNaN(tps) ? "measuring" : String.format("%.1f", tps),
					Double.isNaN(tps) ? Level.NONE : Level.higherIsBetter(tps, 19, 15));
		}
		if (f3.blocked.isOn()) {
			int n = 0;
			StringBuilder names = new StringBuilder();
			for (Module m : SwoopMod.MODULES.all()) {
				if (m.isBlockedByServer()) {
					if (n++ > 0) {
						names.append(", ");
					}
					names.append(m.name());
				}
			}
			s.row("Turned off here", n == 0 ? "Nothing" : names.toString(), n == 0 ? Level.NONE : Level.WARN);
		}
		return s;
	}

	private static String nonNull(String s) {
		return s == null ? "" : s;
	}
}
