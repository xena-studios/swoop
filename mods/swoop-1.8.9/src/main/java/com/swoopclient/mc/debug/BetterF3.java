package com.swoopclient.mc.debug;

import com.swoopclient.common.Category;
import com.swoopclient.common.Module;
import com.swoopclient.common.Modules;
import com.swoopclient.common.debug.SectionLayout;
import com.swoopclient.common.debug.TpsEstimator;
import com.swoopclient.common.settings.BoolSetting;
import com.swoopclient.common.settings.EnumSetting;
import com.swoopclient.common.settings.NumberSetting;
import com.swoopclient.mc.hud.Hud;
import net.minecraft.client.MinecraftClient;
import net.minecraft.client.util.Window;

import java.util.ArrayList;
import java.util.List;

/**
 * Better F3: Swoop's debug screen. Grouped, labelled sections with colour-coded values,
 * smoother graphs and a pinned-lines HUD element. Shows exactly what vanilla's F3 would under
 * reduced debug info (no position or target when the server or player asks for less).
 */
public final class BetterF3 extends Module {
	// Before MODULE: the constructor below reads them during class initialisation.
	static final String[] SECTION_IDS = {"performance", "position", "target", "system", "server"};
	private static final String[] SECTION_NAMES = {"Performance", "Position", "Target", "System", "Server"};
	public static final BetterF3 MODULE = new BetterF3();
	/** A few debug lines kept on screen during play. */
	public static final DebugPinsModule PINS = new DebugPinsModule();


	public final BoolSetting vanilla;
	public final BoolSetting compact;
	public final NumberSetting textSize;
	public final EnumSetting backgrounds;
	public final EnumSetting graphs;
	public final BoolSetting frameGraph;
	public final BoolSetting fpsGraph;
	public final BoolSetting memoryGraph;
	public final EnumSetting[] side = new EnumSetting[SECTION_IDS.length];
	public final NumberSetting[] order = new NumberSetting[SECTION_IDS.length];
	// Lines that can be turned off.
	public final BoolSetting frameTimes;
	public final BoolSetting chunks;
	public final BoolSetting entities;
	public final BoolSetting particles;
	public final BoolSetting chunkPos;
	public final BoolSetting light;
	public final BoolSetting biome;
	public final BoolSetting day;
	public final BoolSetting blockProps;
	public final BoolSetting gpu;
	public final BoolSetting tps;
	public final BoolSetting blocked;

	final TpsEstimator tpsEstimator = new TpsEstimator();
	final MemoryHistory memory = new MemoryHistory();

	private BetterF3() {
		super("betterf3", "Better F3", Category.QOL, true);
		describe("A clearer F3: grouped sections, colours and smoother graphs.");
		notServerBlockable(); // it never shows more than vanilla's F3 would
		vanilla = add(new BoolSetting("vanilla", "Use vanilla debug screen", false));
		compact = add(new BoolSetting("compact", "Compact", false));
		textSize = add(new NumberSetting("textSize", "Text size", 1, 0.5, 1.5, 0.05).suffix("x"));
		backgrounds = add(new EnumSetting("backgrounds", "Backgrounds", "panels",
				new String[] {"panels", "lines", "none"},
				new String[] {"Panel per section", "Behind each line", "None"}));
		graphs = add(new EnumSetting("graphs", "Graphs", "key",
				new String[] {"key", "always", "never"},
				new String[] {"With F3 + Alt", "Always with F3", "Never"}));
		frameGraph = add(new BoolSetting("frameGraph", "Frame time graph", true));
		fpsGraph = add(new BoolSetting("fpsGraph", "FPS graph", true));
		memoryGraph = add(new BoolSetting("memoryGraph", "Memory graph", true));
		String[] defaultSide = {"left", "left", "right", "right", "left"};
		for (int i = 0; i < SECTION_IDS.length; i++) {
			side[i] = add(new EnumSetting(SECTION_IDS[i] + "Side", SECTION_NAMES[i], defaultSide[i],
					new String[] {SectionLayout.LEFT, SectionLayout.RIGHT, SectionLayout.HIDDEN},
					new String[] {"Left", "Right", "Hidden"}));
			order[i] = add(new NumberSetting(SECTION_IDS[i] + "Order", SECTION_NAMES[i] + " order", i + 1, 1, 5, 1));
		}
		frameTimes = add(new BoolSetting("frameTimes", "Frame times", true));
		chunks = add(new BoolSetting("chunks", "Chunks", true));
		entities = add(new BoolSetting("entities", "Entities", true));
		particles = add(new BoolSetting("particles", "Particles", true));
		chunkPos = add(new BoolSetting("chunkPos", "Chunk position", true));
		light = add(new BoolSetting("light", "Light", true));
		biome = add(new BoolSetting("biome", "Biome", true));
		day = add(new BoolSetting("day", "Day and difficulty", false));
		blockProps = add(new BoolSetting("blockProps", "Block properties", true));
		gpu = add(new BoolSetting("gpu", "GPU and display", true));
		tps = add(new BoolSetting("tps", "Server TPS", true));
		blocked = add(new BoolSetting("blocked", "Modules a server turned off", true));
		for (int i = 0; i < SECTION_IDS.length; i++) {
			final int k = i;
			order[i].visibleWhen(() -> !side[k].is(SectionLayout.HIDDEN));
		}
		frameGraph.visibleWhen(() -> !graphs.is("never"));
		fpsGraph.visibleWhen(() -> !graphs.is("never"));
		memoryGraph.visibleWhen(() -> !graphs.is("never"));
	}

	public static void register(Modules modules) {
		modules.register(MODULE);
		Hud.add(PINS);
	}

	/** Whether Swoop draws the debug screen (otherwise vanilla does). */
	public static boolean replacesVanilla() {
		return MODULE.isActive() && !MODULE.vanilla.isOn();
	}

	/** Every client tick: sample what the graphs and the TPS estimate need. */
	public static void tick(MinecraftClient client) {
		if (com.swoopclient.mc.core.BuildFlags.DEV) com.swoopclient.mc.dev.F3DevShots.tick(client);
		DebugScreen.tick(client);
		if (client.world != lastWorld) {
			lastWorld = client.world;
			MODULE.tpsEstimator.reset(); // another world or server
		}
		MODULE.memory.sample();
	}

	private static Object lastWorld;

	/** A world time packet from the server, as it arrives on the network thread. */
	public static void onServerTime(long worldTicks) {
		MODULE.tpsEstimator.sample(worldTicks, System.nanoTime());
	}

	/** Draws the debug screen in place of vanilla's. */
	public static void render(MinecraftClient client, Window window) {
		DebugScreen.render(client, window, MODULE);
	}

	/** Whether position, target and other location details must be hidden, as in vanilla. */
	public static boolean reducedDebugInfo(MinecraftClient client) {
		//? if <1.8 {
		/*return false; // 1.8 added reduced debug info
		*///?} else {
		return client.player != null && client.player.getReducedDebugInfo() || client.options.reducedDebugInfo;
		//?}
	}

	/** Section ids on {@code side} ("left"/"right"), in order. */
	List<String> column(String which) {
		List<SectionLayout.Slot> slots = new ArrayList<SectionLayout.Slot>();
		for (int i = 0; i < SECTION_IDS.length; i++) {
			slots.add(new SectionLayout.Slot(SECTION_IDS[i], side[i].get(), order[i].getInt()));
		}
		return SectionLayout.column(slots, which);
	}
}
