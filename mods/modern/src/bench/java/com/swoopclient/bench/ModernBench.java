package com.swoopclient.bench;

import java.io.File;
import java.io.IOException;
import java.lang.management.GarbageCollectorMXBean;
import java.lang.management.ManagementFactory;
import java.lang.management.ThreadMXBean;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Comparator;
import java.util.List;
import java.util.Locale;
import java.util.stream.Stream;

import net.fabricmc.loader.api.FabricLoader;
import net.minecraft.client.CameraType;
import net.minecraft.client.Minecraft;
import net.minecraft.client.Screenshot;
import net.minecraft.client.gui.screens.TitleScreen;
import net.minecraft.client.player.LocalPlayer;
import net.minecraft.client.server.IntegratedServer;
import net.minecraft.core.BlockPos;
import net.minecraft.network.chat.Component;
import net.minecraft.world.Difficulty;
import net.minecraft.world.level.GameType;
import net.minecraft.world.level.LevelSettings;
import net.minecraft.world.level.WorldDataConfiguration;
import net.minecraft.world.level.levelgen.Heightmap;
import net.minecraft.world.level.levelgen.WorldOptions;
import net.minecraft.world.level.levelgen.presets.WorldPresets;
import net.minecraft.world.phys.Vec3;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

/**
 * Dev-only benchmark for modern Minecraft (26.4, Fabric), the counterpart of the 1.8.9
 * {@code com.swoopclient.mc.dev.Bench}. It ships as its own tiny mod ({@code swoop-bench}, built only
 * by dev builds of the 26.4.1 Fabric node and never shipped), so the exact same code measures every
 * configuration: the Swoop pack, Fabulously Optimized as launched by Prism, and FO launched by
 * Swoop. It uses no Swoop classes and does nothing unless {@code SWOOP_BENCH} is set (its value
 * labels the run). Docs: docs/bench-modern.md; driver: scripts/bench-modern.sh.
 *
 * <p>Fixed-seed normal world; a floating "town" is built by commands at y 200 above the world
 * spawn (99 closed stone houses, each with 4 chests, 2 villagers and 2 armour stands inside, plus
 * 50 villagers and 50 chests in the open on the streets). The camera is pinned in spectator mode
 * and turns at a fixed rate; it never reads mouse or keyboard input. Phases: startup (JVM start to
 * the title screen), chunks (join to every chunk around the camera present and built, stable 2 s),
 * then for each view a settle (two fast turns, then until nothing is left to build, stable 2 s)
 * and the measured turn: world (30 s, 9 blocks above the town, pitch 20: entities and block
 * entities, most behind walls), terrain (20 s, 30 blocks above the ground under the town, pitch 15:
 * generated landscape to the horizon), gui (20 s, the town view with F3 open and chat filling up).
 * Then a full GC for the retained heap. Results: {@code <game dir>/swoop-bench/<label>.json}.
 */
public final class ModernBench {
	public static final String LABEL = System.getenv("SWOOP_BENCH");
	private static final String CONFIG = System.getenv("SWOOP_BENCH_CONFIG");
	private static final Logger LOG = LoggerFactory.getLogger("swoop-bench");

	private static final long SEED = 8_198_910L;
	private static final String WORLD = "swoop-bench";
	private static final int BASE_Y = 200;
	private static final int CAMERA_Y = BASE_Y + 9;
	private static final float PITCH_TOWN = 20f;
	private static final float PITCH_TERRAIN = 15f;
	/** Render distance for every run (SWOOP_BENCH_RD overrides). */
	private static final int RENDER_DISTANCE = parseInt(System.getenv("SWOOP_BENCH_RD"), 12);
	/** Chunks around the camera that must be present before measuring. */
	private static final int READY_RADIUS = Math.min(RENDER_DISTANCE, 10);

	/** Settle before each measured view: two fast turns (5 s each), then terrain ready for 2 s. */
	private static final int SETTLE_TURN_TICKS = 200;
	private static final int WORLD_TICKS = 600;
	private static final int TERRAIN_TICKS = 400;
	private static final int GUI_TICKS = 400;

	private enum Phase { TITLE, LOADING, SETUP, CHUNKS, SETTLE, WORLD, TERRAIN, GUI, SHOT, DONE }

	private static Phase phase = Phase.TITLE;
	private static int ticks;
	private static int titleWait;
	private static int stableTicks;
	private static long startupMs = -1;
	private static long joinNanos;
	private static long chunksMs = -1;
	private static long phaseStartNanos;
	private static boolean pinned;
	private static boolean turning;
	/** Unlimited: the slider's top. Polydium moves that to 1500, so the script passes it for OneClient. */
	private static final int FPS_LIMIT = parseInt(System.getenv("SWOOP_BENCH_FPS_LIMIT"), 260);
	/** SWOOP_BENCH_SHOTS: a folder for one picture of each view, taken after it was measured. */
	private static final String SHOTS = System.getenv("SWOOP_BENCH_SHOTS");
	private static String shotName;
	private static Runnable afterShot;
	private static boolean fastTurn;
	private static float pitch = PITCH_TOWN;
	private static double cameraY = CAMERA_Y;
	/** What the settle phase leads to. */
	private static Phase next;
	private static int spotX, spotZ;
	private static double loadStart = -1;
	private static long heapPeak;

	private static final Recorder world = new Recorder("world");
	private static final Recorder terrain = new Recorder("terrain");
	private static final Recorder gui = new Recorder("gui");
	private static Recorder recording;
	private static long lastFrame;

	private ModernBench() {
	}

	public static boolean enabled() {
		return LABEL != null && !LABEL.isEmpty();
	}

	private static int parseInt(String v, int fallback) {
		try {
			return v == null || v.isEmpty() ? fallback : Integer.parseInt(v.trim());
		} catch (NumberFormatException e) {
			return fallback;
		}
	}

	/**
	 * SWOOP_BENCH_AB names an experiment (a bench mixin asks {@link #trying}). It is on for half a
	 * second, then off, in ABBA order through every measured view, and the log compares the two:
	 * whole runs differ by a few per cent anyway, this shows effects well under one.
	 */
	private static final String AB = System.getenv("SWOOP_BENCH_AB");
	private static boolean trying;
	private static int abSkip, abFrames, abSegment;
	private static long abNanos;
	private static final List<double[]> AB_SEGMENTS = new ArrayList<>();

	public static boolean trying(String experiment) {
		return trying && AB.contains(experiment);
	}

	private static void abFrame(long nanos) {
		int segment = ticks / 10;
		if (segment != abSegment) {
			if (abFrames > 0) {
				AB_SEGMENTS.add(new double[] {trying ? 1 : 0, abNanos / 1e6 / abFrames});
			}
			abSegment = segment;
			trying = segment % 4 == 1 || segment % 4 == 2;
			abSkip = 8; // frames in flight, caches
			abFrames = 0;
			abNanos = 0;
		} else if (abSkip > 0) {
			abSkip--;
		} else {
			abFrames++;
			abNanos += nanos;
		}
	}

	/** Pairs of neighbouring half seconds: mean difference and its standard error. */
	private static void abReport(String view) {
		double sum = 0, squares = 0, off = 0;
		int n = 0;
		for (int i = 0; i + 1 < AB_SEGMENTS.size(); i += 2) {
			double[] a = AB_SEGMENTS.get(i), b = AB_SEGMENTS.get(i + 1);
			if (a[0] == b[0]) {
				continue;
			}
			double d = a[0] == 1 ? a[1] - b[1] : b[1] - a[1];
			off += a[0] == 1 ? b[1] : a[1];
			sum += d;
			squares += d * d;
			n++;
		}
		AB_SEGMENTS.clear();
		trying = false;
		abFrames = 0;
		if (n > 1) {
			double mean = sum / n, error = Math.sqrt(Math.max(0, squares / n - mean * mean) / (n - 1));
			log(String.format(java.util.Locale.ROOT, "ab %s %s: off %.4f ms, on %+.4f ms (+- %.4f), %+.2f %%, %d pairs",
					AB, view, off / n, mean, error, 100 * mean / (off / n), n));
		}
	}

	/** SWOOP_BENCH_MOBS: walking mobs of many kinds in the town, and BenchMobsMixin's check of each. */
	public static final boolean MOBS = System.getenv("SWOOP_BENCH_MOBS") != null;
	private static long mobsSkipped, mobsAsked, mobsWrong;

	public static void mob(net.minecraft.world.entity.Entity e, boolean skipped, boolean shown) {
		mobsAsked++;
		mobsSkipped += skipped ? 1 : 0;
		if (shown && mobsWrong++ < 20) {
			log("mobs: WRONG " + e);
		}
	}

	private static final boolean PASSES = System.getenv("SWOOP_BENCH_PASSES") != null;
	private static int traceFrames;
	private static Phase traced = Phase.TITLE;

	/** One frame of the town and one of the terrain, for BenchPassesMixin. */
	public static boolean tracing() {
		return PASSES && traceFrames > 0;
	}

	public static void trace(String line) {
		log("trace " + phase + ": " + line);
	}

	/** Start of every frame (Minecraft.runTick): record its time and hold the camera on its path. */
	public static void frameStart(Minecraft client) {
		long now = System.nanoTime();
		if (PASSES) {
			if (traceFrames > 0) {
				traceFrames--;
			} else if (recording != null && ticks == 100 && !traced.equals(phase)) {
				traced = phase;
				traceFrames = 1;
				trace("frame starts");
			}
		}
		if (recording != null && lastFrame != 0) {
			recording.frame(now - lastFrame);
			if (AB != null) {
				abFrame(now - lastFrame);
			}
		}
		lastFrame = now;
		holdCamera(client);
	}

	/** Pins position and view; at frame start and again right before the frame renders. */
	public static void holdCamera(Minecraft client) {
		LocalPlayer p = client.player;
		if (p == null || !pinned) {
			return;
		}
		if (client.getCameraEntity() != p) {
			client.setCameraEntity(p);
		}
		if (client.options.getCameraType() != CameraType.FIRST_PERSON) {
			client.options.setCameraType(CameraType.FIRST_PERSON);
		}
		double x = spotX + 0.5, y = cameraY, z = spotZ + 0.5;
		p.setPos(x, y, z);
		p.xo = p.xOld = x;
		p.yo = p.yOld = y;
		p.zo = p.zOld = z;
		p.setDeltaMovement(Vec3.ZERO);
		float yaw = 0f;
		if (turning) {
			double seconds = (System.nanoTime() - phaseStartNanos) / 1e9;
			yaw = (float) ((seconds * (fastTurn ? 72.0 : 12.0)) % 360.0); // measured: a full turn every 30 s
		}
		p.setYRot(yaw);
		p.yRotO = yaw;
		p.setXRot(pitch);
		p.xRotO = pitch;
		p.yHeadRot = p.yHeadRotO = yaw;
		p.yBodyRot = p.yBodyRotO = yaw;
	}

	/** Every client tick (end of Minecraft.tick). */
	public static void tick(Minecraft client) {
		ticks++;
		// No input reaches the game, so vanilla would treat it as AFK and cap the frame rate.
		client.getFramerateLimitTracker().onInputReceived();
		client.options.pauseOnLostFocus = false;
		if (phase.ordinal() >= Phase.SETUP.ordinal() && phase != Phase.DONE) {
			// Keep the measured view clear: close any screen (pause, chat) and never hold the mouse.
			if (client.gui.screen() != null) {
				client.gui.setScreen(null);
			}
			if (client.mouseHandler.isMouseGrabbed()) {
				client.mouseHandler.releaseMouse();
			}
		}
		if (recording != null) {
			Runtime rt = Runtime.getRuntime();
			heapPeak = Math.max(heapPeak, rt.totalMemory() - rt.freeMemory());
		}
		switch (phase) {
			case TITLE -> {
				if (client.gui.overlay() != null) {
					return;
				}
				boolean title = client.gui.screen() instanceof TitleScreen;
				titleWait++;
				if (title && startupMs < 0) {
					startupMs = System.currentTimeMillis() - ManagementFactory.getRuntimeMXBean().getStartTime();
					log("startup " + startupMs + " ms");
					ticks = 0;
				}
				// Settle on the title screen for 2 s; if some first-run screen sits in front of it,
				// go on after 30 s anyway (startup then stays -1).
				if ((title && ticks >= 40) || titleWait > 600) {
					startWorld(client);
				}
			}
			case LOADING -> {
				if (client.player != null && client.level != null && client.getSingleplayerServer() != null) {
					joinNanos = System.nanoTime();
					phase = Phase.SETUP;
					ticks = 0;
				}
			}
			case SETUP -> {
				if (ticks == 20) {
					buildScene(client);
				}
				if (ticks == 40) {
					pinned = true; // from here every frame holds the camera at the spot
				}
				if (ticks == 60) {
					phase = Phase.CHUNKS;
					ticks = 0;
				}
			}
			case CHUNKS -> {
				if (terrainReady(client)) {
					if (++stableTicks == 1) {
						chunksMs = (System.nanoTime() - joinNanos) / 1_000_000;
					}
					if (stableTicks >= 40) {
						log("chunks ready " + chunksMs + " ms after joining");
						settle(Phase.WORLD, CAMERA_Y, PITCH_TOWN);
					}
				} else {
					stableTicks = 0;
				}
				if (ticks > 2400) {
					log("chunks never settled; continuing");
					settle(Phase.WORLD, CAMERA_Y, PITCH_TOWN);
				}
			}
			case SETTLE -> {
				if (ticks == SETTLE_TURN_TICKS) {
					fastTurn = false;
					stableTicks = 0;
				}
				if (ticks > SETTLE_TURN_TICKS) {
					stableTicks = terrainReady(client) ? stableTicks + 1 : 0;
					if (stableTicks >= 40 || ticks > SETTLE_TURN_TICKS + 600) {
						if (stableTicks < 40) {
							log("terrain still building before " + next + "; measuring anyway");
						}
						if (next == Phase.WORLD) {
							loadStart = loadAverage();
							begin(Phase.WORLD, world);
						} else if (next == Phase.TERRAIN) {
							begin(Phase.TERRAIN, terrain);
						} else {
							client.debugEntries.setOverlayVisible(true);
							begin(Phase.GUI, gui);
						}
					}
				}
			}
			case WORLD -> {
				if (ticks >= WORLD_TICKS) {
					world.end();
					abReport("town");
					recording = null;
					// Under the floating town, 30 blocks above the generated ground.
					int ground = client.level.getHeight(Heightmap.Types.MOTION_BLOCKING, spotX, spotZ);
					shot("town", () -> settle(Phase.TERRAIN, Math.min(BASE_Y - 60, ground + 30), PITCH_TERRAIN));
				}
			}
			case TERRAIN -> {
				if (ticks >= TERRAIN_TICKS) {
					terrain.end();
					abReport("terrain");
					recording = null;
					shot("terrain", () -> settle(Phase.GUI, CAMERA_Y, PITCH_TOWN));
				}
			}
			case GUI -> {
				if (ticks % 10 == 0) {
					client.gui.hud.getChat().addClientSystemMessage(Component.literal(
							"§6Swoop§r benchmark line " + ticks + ": the quick brown fox jumps over the lazy dog"));
				}
				if (ticks >= GUI_TICKS) {
					gui.end();
					abReport("f3");
					recording = null;
					shot("f3", () -> {
						client.debugEntries.setOverlayVisible(false);
						if (SHOTS != null && !SHOTS.isEmpty()) {
							holdToWall(client);
						}
						shot("hand", () -> {
							phase = Phase.DONE;
							finish(client);
						});
					});
				}
			}
			case SHOT -> {
				if (ticks == 40) {
					saveShot(client);
				}
				if (ticks == 60) {
					afterShot.run();
				}
			}
			default -> {
			}
		}
	}

	/** Holds the view still for a picture of it, when pictures were asked for, then goes on. */
	private static void shot(String name, Runnable then) {
		if (SHOTS == null || SHOTS.isEmpty()) {
			then.run();
			return;
		}
		shotName = name;
		afterShot = then;
		turning = false;
		phase = Phase.SHOT;
		ticks = 0;
	}

	/** An item in the hand, half a block from a wall: it has to be drawn over the wall, not in it. */
	private static void holdToWall(Minecraft client) {
		String name = client.player.getScoreboardName();
		IntegratedServer server = client.getSingleplayerServer();
		pitch = 0;
		int z = spotZ + 1;
		server.execute(() -> {
			for (String c : new String[] {"gamemode creative " + name, "item replace entity " + name + " weapon.mainhand with minecraft:diamond_sword",
					"fill " + (spotX - 3) + " " + (CAMERA_Y - 1) + " " + z + " " + (spotX + 3) + " " + (CAMERA_Y + 4) + " " + z + " minecraft:oak_planks"}) {
				server.getCommands().performPrefixedCommand(server.createCommandSourceStack(), c);
			}
		});
	}

	private static void saveShot(Minecraft client) {
		Path file = Path.of(SHOTS, LABEL + "-" + shotName + ".png");
		Screenshot.takeScreenshot(client.gameRenderer.mainRenderTarget(), image -> {
			try (image) {
				Files.createDirectories(file.getParent());
				image.writeToFile(file);
			} catch (IOException e) {
				log("could not save " + file + ": " + e);
			}
		});
	}

	/** Moves the camera to the next view and turns it fast until that view is built. */
	private static void settle(Phase then, double y, float viewPitch) {
		next = then;
		cameraY = y;
		pitch = viewPitch;
		phase = Phase.SETTLE;
		ticks = 0;
		stableTicks = 0;
		turning = true;
		fastTurn = true;
		phaseStartNanos = System.nanoTime();
		log("settling for " + then + " at y " + y);
	}

	private static void begin(Phase measured, Recorder r) {
		phase = measured;
		ticks = 0;
		fastTurn = false;
		phaseStartNanos = System.nanoTime();
		r.begin();
		recording = r;
	}

	private static void startWorld(Minecraft client) {
		// The launch script writes these to options.txt too; set them again in case a mod's
		// defaults changed anything at startup.
		client.options.renderDistance().set(RENDER_DISTANCE);
		client.options.framerateLimit().set(FPS_LIMIT);
		client.options.enableVsync().set(false);
		deleteWorld(client);
		phase = Phase.LOADING;
		ticks = 0;
		log("creating the benchmark world (seed " + SEED + ", render distance " + RENDER_DISTANCE + ")");
		LevelSettings settings = new LevelSettings(WORLD, GameType.CREATIVE,
				new LevelSettings.DifficultySettings(MOBS ? Difficulty.EASY : Difficulty.PEACEFUL, false, false), true, WorldDataConfiguration.DEFAULT);
		client.createWorldOpenFlows().createFreshLevel(WORLD, settings, new WorldOptions(SEED, true, false),
				WorldPresets::createNormalWorldDimensions, new TitleScreen());
	}

	private static void deleteWorld(Minecraft client) {
		Path dir = client.gameDirectory.toPath().resolve("saves").resolve(WORLD);
		if (!Files.exists(dir)) {
			return;
		}
		try (Stream<Path> walk = Files.walk(dir)) {
			walk.sorted(Comparator.reverseOrder()).forEach(f -> f.toFile().delete());
		} catch (IOException e) {
			log("could not delete the old world: " + e);
		}
	}

	/** The town, built by commands on the server thread. Same seed, same spot: same scene. */
	private static void buildScene(Minecraft client) {
		IntegratedServer server = client.getSingleplayerServer();
		String name = client.player.getScoreboardName();
		BlockPos spawn = client.level.getRespawnData().pos();
		int bx = spawn.getX(), bz = spawn.getZ();
		spotX = bx;
		spotZ = bz;
		int y = BASE_Y;
		List<String> cmds = new ArrayList<>();
		cmds.add("gamerule advance_time false");
		cmds.add("gamerule advance_weather false");
		cmds.add("gamerule spawn_mobs false");
		cmds.add("gamerule random_tick_speed 0");
		cmds.add("gamerule send_command_feedback false");
		cmds.add("gamerule command_block_output false");
		cmds.add("gamerule log_admin_commands false");
		cmds.add("time set 6000");
		cmds.add("weather clear");
		cmds.add("fill " + (bx - 46) + " " + (y - 1) + " " + (bz - 46) + " " + (bx + 46) + " " + (y - 1) + " " + (bz + 46) + " minecraft:stone");
		int houses = 0;
		for (int i = 0; i < 10; i++) {
			for (int j = 0; j < 10; j++) {
				int x0 = bx - 45 + i * 9;
				int z0 = bz - 45 + j * 9;
				if (x0 <= bx && bx <= x0 + 6 && z0 <= bz && bz <= z0 + 6) {
					continue; // the camera's own spot stays open
				}
				houses++;
				cmds.add("fill " + x0 + " " + y + " " + z0 + " " + (x0 + 6) + " " + (y + 4) + " " + (z0 + 6) + " minecraft:stone hollow");
				int[][] corners = {{1, 1}, {5, 1}, {1, 5}, {5, 5}};
				for (int[] c : corners) {
					cmds.add("setblock " + (x0 + c[0]) + " " + (y + 1) + " " + (z0 + c[1]) + " minecraft:chest");
				}
				cmds.add("summon minecraft:villager " + (x0 + 3) + " " + (y + 1) + " " + (z0 + 2) + " {NoAI:1b}");
				cmds.add("summon minecraft:villager " + (x0 + 3) + " " + (y + 1) + " " + (z0 + 4) + " {NoAI:1b}");
				cmds.add("summon minecraft:armor_stand " + (x0 + 2) + " " + (y + 1) + " " + (z0 + 3) + " {NoGravity:1b}");
				cmds.add("summon minecraft:armor_stand " + (x0 + 4) + " " + (y + 1) + " " + (z0 + 3) + " {NoGravity:1b}");
			}
		}
		// In the open on the streets between houses: these stay visible.
		for (int k = 0; k < 50; k++) {
			int sx = bx - 45 + (k % 10) * 9 + 7;
			int sz = bz - 45 + (k / 10) * 18 + 3;
			cmds.add("summon minecraft:villager " + sx + " " + y + " " + sz + " {NoAI:1b}");
			cmds.add("setblock " + sx + " " + y + " " + (sz + 2) + " minecraft:chest");
		}
		// Glass, stained glass, ice and leaves on the roofs around the camera (translucent and cutout layers).
		String[] colours = {"white", "orange", "magenta", "light_blue", "yellow", "lime", "pink", "cyan"};
		for (int a = 0; a < 8; a++) {
			double t = Math.toRadians(a * 45 + 90);
			int gx = bx + (int) Math.round(-Math.sin(t) * 13);
			int gz = bz + (int) Math.round(Math.cos(t) * 13);
			cmds.add("fill " + (gx - 1) + " " + (y + 5) + " " + (gz - 1) + " " + (gx + 1) + " " + (y + 5) + " " + (gz + 1) + " minecraft:glass");
			cmds.add("fill " + (gx - 1) + " " + (y + 6) + " " + (gz - 1) + " " + (gx + 1) + " " + (y + 7) + " " + (gz + 1) + " minecraft:" + colours[a] + "_stained_glass");
			cmds.add("setblock " + gx + " " + (y + 6) + " " + gz + " minecraft:ice");
			cmds.add("fill " + (gx + 2) + " " + (y + 5) + " " + (gz - 1) + " " + (gx + 2) + " " + (y + 7) + " " + (gz + 1) + " minecraft:oak_leaves[persistent=true]");
		}
		if (MOBS) {
			String[] kinds = {"zombie", "cow", "chicken", "bat", "phantom", "ghast", "happy_ghast", "enderman", "horse", "spider", "slime", "guardian",
					"elder_guardian", "shulker", "sniffer", "illusioner", "allay", "bee", "wolf", "iron_golem", "ravager", "warden", "parrot", "breeze"};
			for (int k = 0; k < 144; k++) {
				double a = Math.toRadians(k * 2.5);
				cmds.add("summon minecraft:" + kinds[k % kinds.length] + " " + (bx + (int) (Math.cos(a) * (6 + k % 5 * 9))) + " " + (y + 8 + k % 7)
						+ " " + (bz + (int) (Math.sin(a) * (6 + k % 5 * 9))) + " {PersistenceRequired:1b"
						+ (k % 11 == 0 ? ",equipment:{head:{id:\"minecraft:dragon_head\"}}" : "") + "}");
			}
		}
		cmds.add("gamemode spectator " + name); // no gravity, no collisions, no hand
		cmds.add("tp " + name + " " + (bx + 0.5) + " " + CAMERA_Y + " " + (bz + 0.5) + " 0 " + PITCH_TOWN);
		log("building the scene at " + bx + " " + y + " " + bz + ": " + houses + " houses, " + cmds.size() + " commands");
		server.execute(() -> {
			for (String c : cmds) {
				server.getCommands().performPrefixedCommand(server.createCommandSourceStack(), c);
			}
		});
	}

	/**
	 * Every chunk column within {@link #READY_RADIUS} of the camera has arrived and the renderer
	 * (vanilla's, or Sodium's through its override of this method) has nothing left to build.
	 */
	private static boolean terrainReady(Minecraft client) {
		if (client.level == null || client.player == null) {
			return false;
		}
		int cx = spotX >> 4, cz = spotZ >> 4;
		for (int i = -READY_RADIUS; i <= READY_RADIUS; i++) {
			for (int j = -READY_RADIUS; j <= READY_RADIUS; j++) {
				if (!client.level.hasChunk(cx + i, cz + j)) {
					return false;
				}
			}
		}
		return client.levelRenderer.hasRenderedAllSections();
	}

	private static double loadAverage() {
		return ManagementFactory.getOperatingSystemMXBean().getSystemLoadAverage();
	}

	private static void finish(Minecraft client) {
		if (MOBS) {
			log("mobs: asked " + mobsAsked + ", skipped " + mobsSkipped + ", wrong " + mobsWrong);
		}
		double loadEnd = loadAverage();
		System.gc();
		System.gc();
		Runtime rt = Runtime.getRuntime();
		long retainedMb = (rt.totalMemory() - rt.freeMemory()) / (1024 * 1024);
		List<String> jvmArgs = new ArrayList<>();
		for (String a : ManagementFactory.getRuntimeMXBean().getInputArguments()) {
			if (a.startsWith("-X") || a.startsWith("-XX")) {
				jvmArgs.add(a);
			}
		}
		StringBuilder json = new StringBuilder();
		json.append("{\n");
		json.append("  \"label\": ").append(quote(LABEL)).append(",\n");
		json.append("  \"config\": ").append(quote(CONFIG == null ? "" : CONFIG)).append(",\n");
		json.append("  \"mods\": ").append(FabricLoader.getInstance().getAllMods().size()).append(",\n");
		json.append("  \"java\": ").append(quote(System.getProperty("java.vendor") + " " + System.getProperty("java.runtime.version"))).append(",\n");
		json.append("  \"jvm_args\": ").append(quote(String.join(" ", jvmArgs))).append(",\n");
		json.append("  \"max_heap_mb\": ").append(rt.maxMemory() / (1024 * 1024)).append(",\n");
		json.append("  \"window\": \"").append(client.getWindow().getWidth()).append("x").append(client.getWindow().getHeight()).append("\",\n");
		json.append("  \"render_distance\": ").append(client.options.renderDistance().get()).append(",\n");
		json.append("  \"cpus\": ").append(Runtime.getRuntime().availableProcessors()).append(",\n");
		json.append("  \"startup_ms\": ").append(startupMs).append(",\n");
		json.append("  \"chunks_ms\": ").append(chunksMs).append(",\n");
		json.append("  \"retained_heap_mb\": ").append(retainedMb).append(",\n");
		json.append("  \"peak_heap_mb\": ").append(heapPeak / (1024 * 1024)).append(",\n");
		json.append("  \"load_avg\": ").append(String.format(Locale.ROOT, "%.2f", loadStart)).append(",\n");
		json.append("  \"load_avg_end\": ").append(String.format(Locale.ROOT, "%.2f", loadEnd)).append(",\n");
		json.append("  \"world\": ").append(world.json()).append(",\n");
		json.append("  \"terrain\": ").append(terrain.json()).append(",\n");
		json.append("  \"gui\": ").append(gui.json()).append("\n");
		json.append("}\n");
		File dir = new File(client.gameDirectory, "swoop-bench");
		dir.mkdirs();
		File out = new File(dir, LABEL + ".json");
		try {
			Files.writeString(out.toPath(), json.toString(), StandardCharsets.UTF_8);
		} catch (IOException e) {
			LOG.warn("Could not write benchmark results", e);
		}
		log("results " + out + "\n" + json);
		client.stop();
	}

	private static String quote(String s) {
		return "\"" + s.replace("\\", "\\\\").replace("\"", "\\\"") + "\"";
	}

	static void log(String msg) {
		LOG.info("[swoop-bench] {}", msg);
	}

	/** Frame times, CPU and allocation for one phase. */
	private static final class Recorder {
		private final String name;
		private long[] frames = new long[1 << 16];
		private int count;
		private long startNanos, durationNanos;
		private long allocStart, allocBytes;
		private long allocAllStart, allocAllBytes;
		private long cpuStart, cpuNanos;
		private long procCpuStart, procCpuNanos;
		private long gcCountStart, gcCount;
		private long gcTimeStart, gcTimeMs;

		Recorder(String name) {
			this.name = name;
		}

		void begin() {
			count = 0;
			startNanos = System.nanoTime();
			allocStart = allocated();
			allocAllStart = allocatedAllThreads();
			cpuStart = ManagementFactory.getThreadMXBean().getCurrentThreadCpuTime();
			procCpuStart = processCpu();
			gcCountStart = gcCount();
			gcTimeStart = gcTime();
			log("measuring " + name);
		}

		void frame(long nanos) {
			if (count == frames.length) {
				frames = Arrays.copyOf(frames, frames.length * 2);
			}
			frames[count++] = nanos;
		}

		void end() {
			durationNanos = System.nanoTime() - startNanos;
			allocBytes = allocated() - allocStart;
			allocAllBytes = allocatedAllThreads() - allocAllStart;
			cpuNanos = ManagementFactory.getThreadMXBean().getCurrentThreadCpuTime() - cpuStart;
			procCpuNanos = processCpu() - procCpuStart;
			gcCount = gcCount() - gcCountStart;
			gcTimeMs = gcTime() - gcTimeStart;
		}

		String json() {
			if (count == 0) {
				return "null";
			}
			long[] sorted = Arrays.copyOf(frames, count);
			Arrays.sort(sorted);
			double seconds = durationNanos / 1e9;
			int onePct = Math.max(1, count / 100);
			long slowSum = 0;
			for (int i = count - onePct; i < count; i++) {
				slowSum += sorted[i];
			}
			double lowFps = 1e9 / (slowSum / (double) onePct);
			double p50 = sorted[count / 2] / 1e6;
			double p99 = sorted[Math.min(count - 1, (int) (count * 0.99))] / 1e6;
			double max = sorted[count - 1] / 1e6;
			return String.format(Locale.ROOT,
					"{\"frames\": %d, \"seconds\": %.2f, \"avg_fps\": %.1f, \"low1_fps\": %.1f, \"p50_ms\": %.3f, \"p99_ms\": %.3f, \"max_ms\": %.1f, "
							+ "\"cpu_ms_frame\": %.3f, \"proc_cpu_ms_frame\": %.3f, \"alloc_kb_frame\": %.1f, \"alloc_mb_s\": %.1f, "
							+ "\"alloc_all_mb_s\": %.1f, \"gc_count\": %d, \"gc_ms\": %d}",
					count, seconds, count / seconds, lowFps, p50, p99, max,
					cpuNanos / 1e6 / count, procCpuNanos / 1e6 / count, allocBytes / 1024.0 / count,
					allocBytes / (1024.0 * 1024.0) / seconds, allocAllBytes / (1024.0 * 1024.0) / seconds, gcCount, gcTimeMs);
		}

		private static long allocated() {
			ThreadMXBean bean = ManagementFactory.getThreadMXBean();
			if (bean instanceof com.sun.management.ThreadMXBean sun) {
				return sun.getCurrentThreadAllocatedBytes();
			}
			return 0;
		}

		/** Bytes allocated by every live thread (chunk builders, server, mods' workers...). */
		private static long allocatedAllThreads() {
			ThreadMXBean bean = ManagementFactory.getThreadMXBean();
			if (!(bean instanceof com.sun.management.ThreadMXBean sun)) {
				return 0;
			}
			long total = 0;
			for (long b : sun.getThreadAllocatedBytes(bean.getAllThreadIds())) {
				total += Math.max(0, b);
			}
			return total;
		}

		/** CPU time of the whole game process (every thread, the integrated server included). */
		private static long processCpu() {
			if (ManagementFactory.getOperatingSystemMXBean() instanceof com.sun.management.OperatingSystemMXBean os) {
				return os.getProcessCpuTime();
			}
			return 0;
		}

		private static long gcCount() {
			long n = 0;
			for (GarbageCollectorMXBean gc : ManagementFactory.getGarbageCollectorMXBeans()) {
				n += Math.max(0, gc.getCollectionCount());
			}
			return n;
		}

		private static long gcTime() {
			long n = 0;
			for (GarbageCollectorMXBean gc : ManagementFactory.getGarbageCollectorMXBeans()) {
				n += Math.max(0, gc.getCollectionTime());
			}
			return n;
		}
	}
}
