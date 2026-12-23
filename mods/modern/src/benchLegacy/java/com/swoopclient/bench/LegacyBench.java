package com.swoopclient.bench;

import com.mojang.blaze3d.platform.NativeImage;
import net.fabricmc.loader.api.FabricLoader;
import net.minecraft.client.Minecraft;
import net.minecraft.client.Screenshot;
import net.minecraft.client.gui.screens.TitleScreen;
import net.minecraft.client.player.LocalPlayer;
import net.minecraft.client.server.IntegratedServer;
import net.minecraft.core.BlockPos;
import net.minecraft.network.chat.TextComponent;
import net.minecraft.world.level.GameType;
import net.minecraft.world.level.LevelSettings;
import net.minecraft.world.level.LevelType;
import net.minecraft.world.level.chunk.ChunkAccess;
import net.minecraft.world.level.chunk.ChunkStatus;
import net.minecraft.world.level.levelgen.Heightmap;
import net.minecraft.world.phys.Vec3;
import org.apache.logging.log4j.LogManager;
import org.apache.logging.log4j.Logger;

import java.io.File;
import java.io.IOException;
import java.lang.management.GarbageCollectorMXBean;
import java.lang.management.ManagementFactory;
import java.lang.management.ThreadMXBean;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.Locale;

/**
 * Dev-only benchmark for Minecraft 1.14.4 and 1.15.2 (Fabric), the counterpart of the 26.4
 * {@code ModernBench} (same scene, phases and JSON, so scripts/perf/report_modern.py reads both)
 * with the 1.8.9 benchmark's pixel check added. It ships as its own tiny mod ({@code swoop-bench},
 * built only by dev builds of the 1.14.4 and 1.15.2 Fabric nodes and never shipped), so the same
 * code measures vanilla, and the Swoop pack alike. It uses no Swoop classes and
 * does nothing unless {@code SWOOP_BENCH} is set (its value labels the run). Docs: docs/perf.md
 * ("1.14 and 1.15"); driver: scripts/perf-check-modern.sh.
 *
 * <p>{@code SWOOP_BENCH_MODE=shots}: instead of measuring, a superflat world with the same town
 * (normal terrain decorates in whatever order chunks generate, which differs between runs), and 8
 * HUD-free screenshots at fixed angles, each taken twice 20 ticks apart and kept only once both
 * frames match: {@code screenshots/bench-<label>-<yaw>.png}. scripts/perf/compare.py compares them.
 */
public final class LegacyBench {
	public static final String LABEL = System.getenv("SWOOP_BENCH");
	private static final String CONFIG = System.getenv("SWOOP_BENCH_CONFIG");
	private static final boolean SHOTS = "shots".equals(System.getenv("SWOOP_BENCH_MODE"));
	private static final Logger LOG = LogManager.getLogger("swoop-bench");

	private static final long SEED = 8_198_910L;
	private static final String WORLD = "swoop-bench";
	private static final int BASE_Y = 200;
	private static final int CAMERA_Y = BASE_Y + 9;
	private static final float PITCH_TOWN = 20f;
	private static final float PITCH_TERRAIN = 15f;
	private static final int RENDER_DISTANCE = parseInt(System.getenv("SWOOP_BENCH_RD"), 12);
	private static final int READY_RADIUS = Math.min(RENDER_DISTANCE, 10);

	private static final int SETTLE_TURN_TICKS = 200;
	private static final int WORLD_TICKS = 600;
	private static final int TERRAIN_TICKS = 400;
	private static final int GUI_TICKS = 400;
	private static final int SHOT_ANGLES = 8;

	private enum Phase { TITLE, LOADING, SETUP, CHUNKS, SETTLE, WORLD, TERRAIN, GUI, SHOTS, DONE }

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
	private static boolean fastTurn;
	private static float pitch = PITCH_TOWN;
	private static float fixedYaw;
	private static double cameraY = CAMERA_Y;
	private static Phase next;
	private static int spotX, spotZ;
	private static double loadStart = -1;
	private static long heapPeak;

	// Shots: which angle, which try, and what the frame start should capture.
	private static int shotAngle;
	private static int shotTry;
	private static int shotWait;
	private static boolean captureA, captureB;
	private static NativeImage shotA;
	private static final List<String> shotLog = new ArrayList<String>();

	private static final Recorder world = new Recorder("world");
	private static final Recorder terrain = new Recorder("terrain");
	private static final Recorder gui = new Recorder("gui");
	private static Recorder recording;
	private static long lastFrame;

	private LegacyBench() {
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

	/** Start of every frame (Minecraft.runTick): record its time, take a pending shot, hold the camera. */
	public static void frameStart(Minecraft client) {
		long now = System.nanoTime();
		if (recording != null && lastFrame != 0) {
			recording.frame(now - lastFrame);
		}
		lastFrame = now;
		if (captureA || captureB) {
			capture(client); // the main target still holds the last frame
		}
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
		client.options.thirdPersonView = 0;
		double x = spotX + 0.5, y = cameraY, z = spotZ + 0.5;
		p.setPos(x, y, z);
		p.xo = p.xOld = x;
		p.yo = p.yOld = y;
		p.zo = p.zOld = z;
		p.setDeltaMovement(Vec3.ZERO);
		float yaw = fixedYaw;
		if (turning) {
			double seconds = (System.nanoTime() - phaseStartNanos) / 1e9;
			yaw = (float) ((seconds * (fastTurn ? 72.0 : 12.0)) % 360.0); // measured: a full turn every 30 s
		}
		p.yRot = yaw;
		p.yRotO = yaw;
		p.xRot = pitch;
		p.xRotO = pitch;
		p.yHeadRot = p.yHeadRotO = yaw;
		p.yBodyRot = p.yBodyRotO = yaw;
	}

	/** Every client tick (end of Minecraft.tick). */
	public static void tick(Minecraft client) {
		ticks++;
		client.options.pauseOnLostFocus = false;
		if (phase.ordinal() >= Phase.SETUP.ordinal() && phase != Phase.DONE) {
			if (client.screen != null) {
				client.setScreen(null);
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
			case TITLE: {
				if (client.getOverlay() != null) {
					return;
				}
				boolean title = client.screen instanceof TitleScreen;
				titleWait++;
				if (title && startupMs < 0) {
					startupMs = System.currentTimeMillis() - ManagementFactory.getRuntimeMXBean().getStartTime();
					log("startup " + startupMs + " ms");
					ticks = 0;
				}
				if ((title && ticks >= 40) || titleWait > 600) {
					startWorld(client);
				}
				break;
			}
			case LOADING:
				if (client.player != null && client.level != null && client.getSingleplayerServer() != null) {
					joinNanos = System.nanoTime();
					phase = Phase.SETUP;
					ticks = 0;
				}
				break;
			case SETUP:
				if (ticks == 20) {
					buildScene(client);
				}
				if (ticks == 40) {
					pinned = true;
				}
				if (ticks == 60) {
					phase = Phase.CHUNKS;
					ticks = 0;
				}
				break;
			case CHUNKS:
				if (terrainReady(client)) {
					if (++stableTicks == 1) {
						chunksMs = (System.nanoTime() - joinNanos) / 1_000_000;
					}
					if (stableTicks >= 40) {
						log("chunks ready " + chunksMs + " ms after joining");
						settle(SHOTS ? Phase.SHOTS : Phase.WORLD, CAMERA_Y, PITCH_TOWN);
					}
				} else {
					stableTicks = 0;
				}
				if (ticks > 2400) {
					log("chunks never settled; continuing");
					settle(SHOTS ? Phase.SHOTS : Phase.WORLD, CAMERA_Y, PITCH_TOWN);
				}
				break;
			case SETTLE:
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
						} else if (next == Phase.GUI) {
							client.options.renderDebug = true;
							begin(Phase.GUI, gui);
						} else {
							loadStart = loadAverage();
							startShots(client);
						}
					}
				}
				break;
			case WORLD:
				if (ticks >= WORLD_TICKS) {
					world.end();
					recording = null;
					int ground = client.level.getHeight(Heightmap.Types.MOTION_BLOCKING, spotX, spotZ);
					settle(Phase.TERRAIN, Math.min(BASE_Y - 60, ground + 30), PITCH_TERRAIN);
				}
				break;
			case TERRAIN:
				if (ticks >= TERRAIN_TICKS) {
					terrain.end();
					recording = null;
					settle(Phase.GUI, CAMERA_Y, PITCH_TOWN);
				}
				break;
			case GUI:
				if (ticks % 10 == 0) {
					client.gui.getChat().addMessage(new TextComponent(
							"§6Swoop§r benchmark line " + ticks + ": the quick brown fox jumps over the lazy dog"));
				}
				if (ticks >= GUI_TICKS) {
					gui.end();
					recording = null;
					client.options.renderDebug = false;
					phase = Phase.DONE;
					finish(client);
				}
				break;
			case SHOTS:
				shotsTick(client);
				break;
			default:
				break;
		}
	}

	// ------------------------------------------------------------ shots

	private static void startShots(Minecraft client) {
		phase = Phase.SHOTS;
		ticks = 0;
		turning = false;
		fastTurn = false;
		client.options.hideGui = true;
		shotAngle = 0;
		shotTry = 0;
		shotWait = 0;
		fixedYaw = 0;
		log("shots: " + SHOT_ANGLES + " angles");
	}

	private static void shotsTick(Minecraft client) {
		if (captureA || captureB) {
			return; // waiting for the next frame
		}
		shotWait++;
		if (shotA == null) {
			// Turned to this angle: wait until it's built and lit, then take the first frame.
			if (shotWait >= 40 && terrainReady(client)) {
				captureA = true;
			}
			if (shotWait > 1200) {
				log("shots: angle " + angle() + " never finished building");
				captureA = true;
			}
		} else if (shotWait >= 20) {
			captureB = true; // the same view 20 ticks later
		}
	}

	private static int angle() {
		return shotAngle * (360 / SHOT_ANGLES);
	}

	private static void capture(Minecraft client) {
		NativeImage img = Screenshot.takeScreenshot(width(client), height(client), client.getMainRenderTarget());
		if (captureA) {
			captureA = false;
			shotA = img;
			shotWait = 0;
			return;
		}
		captureB = false;
		NativeImage a = shotA;
		shotA = null;
		int moved = differing(a, img);
		File dir = new File(client.gameDirectory, "screenshots");
		dir.mkdirs();
		if (moved == 0 || shotTry >= 7) {
			if (moved != 0) {
				shotLog.add(angle() + ": unstable after 8 tries (" + moved + " pixels)");
				log("shots: angle " + angle() + " never settled (" + moved + " pixels moved)");
			} else {
				shotLog.add(angle() + ": ok after " + (shotTry + 1) + " tries");
			}
			write(img, new File(dir, "bench-" + LABEL + "-" + angle() + ".png"));
			a.close();
			img.close();
			shotAngle++;
			shotTry = 0;
			shotWait = 0;
			if (shotAngle >= SHOT_ANGLES) {
				client.options.hideGui = false;
				phase = Phase.DONE;
				finish(client);
				return;
			}
			fixedYaw = angle();
		} else {
			write(a, new File(dir, "bench-" + LABEL + "-" + angle() + "-try" + shotTry + "-a.png"));
			write(img, new File(dir, "bench-" + LABEL + "-" + angle() + "-try" + shotTry + "-b.png"));
			a.close();
			img.close();
			log("shots: angle " + angle() + " still changing (" + moved + " pixels); again");
			shotTry++;
			shotWait = 0;
		}
	}

	/** Pixels where any channel moved by more than 2 between the two frames. */
	private static int differing(NativeImage a, NativeImage b) {
		if (a.getWidth() != b.getWidth() || a.getHeight() != b.getHeight()) {
			return Integer.MAX_VALUE;
		}
		int n = 0;
		for (int y = 0; y < a.getHeight(); y++) {
			for (int x = 0; x < a.getWidth(); x++) {
				int p = a.getPixelRGBA(x, y), q = b.getPixelRGBA(x, y);
				for (int s = 0; s < 24; s += 8) {
					if (Math.abs(((p >> s) & 0xFF) - ((q >> s) & 0xFF)) > 2) {
						n++;
						break;
					}
				}
			}
		}
		return n;
	}

	private static void write(NativeImage img, File file) {
		try {
			img.writeToFile(file);
		} catch (IOException e) {
			log("could not write " + file + ": " + e);
		}
	}

	private static int width(Minecraft client) {
		//? if >=1.15 {
		return client.getWindow().getWidth();
		//?} else {
		/*return client.window.getWidth();
		*///?}
	}

	private static int height(Minecraft client) {
		//? if >=1.15 {
		return client.getWindow().getHeight();
		//?} else {
		/*return client.window.getHeight();
		*///?}
	}

	// ------------------------------------------------------------ phases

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
		client.options.renderDistance = RENDER_DISTANCE;
		client.options.framerateLimit = 260;
		deleteWorld(client);
		phase = Phase.LOADING;
		ticks = 0;
		log("creating the benchmark world (seed " + SEED + ", render distance " + RENDER_DISTANCE + (SHOTS ? ", superflat for shots" : "") + ")");
		LevelSettings settings = new LevelSettings(SEED, GameType.CREATIVE, !SHOTS, false, SHOTS ? LevelType.FLAT : LevelType.NORMAL)
				.enableSinglePlayerCommands();
		client.selectLevel(WORLD, WORLD, settings);
	}

	private static void deleteWorld(Minecraft client) {
		File dir = new File(new File(client.gameDirectory, "saves"), WORLD);
		delete(dir);
	}

	private static void delete(File f) {
		File[] children = f.listFiles();
		if (children != null) {
			for (File c : children) {
				delete(c);
			}
		}
		if (f.exists() && !f.delete()) {
			log("could not delete " + f);
		}
	}

	/** The town, built by commands on the server thread. Same seed, same spot: same scene. */
	private static void buildScene(Minecraft client) {
		final IntegratedServer server = client.getSingleplayerServer();
		String name = client.player.getScoreboardName();
		BlockPos spawn = client.level.getSharedSpawnPos();
		int bx = spawn.getX(), bz = spawn.getZ();
		spotX = bx;
		spotZ = bz;
		int y = BASE_Y;
		final List<String> cmds = new ArrayList<String>();
		cmds.add("difficulty peaceful");
		cmds.add("gamerule doDaylightCycle false");
		cmds.add("gamerule doWeatherCycle false");
		cmds.add("gamerule doMobSpawning false");
		cmds.add("gamerule randomTickSpeed 0");
		cmds.add("gamerule sendCommandFeedback false");
		cmds.add("gamerule commandBlockOutput false");
		cmds.add("gamerule logAdminCommands false");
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
		for (int k = 0; k < 50; k++) {
			int sx = bx - 45 + (k % 10) * 9 + 7;
			int sz = bz - 45 + (k / 10) * 18 + 3;
			cmds.add("summon minecraft:villager " + sx + " " + y + " " + sz + " {NoAI:1b}");
			cmds.add("setblock " + sx + " " + y + " " + (sz + 2) + " minecraft:chest");
		}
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
		cmds.add("gamemode spectator " + name);
		cmds.add("tp " + name + " " + (bx + 0.5) + " " + CAMERA_Y + " " + (bz + 0.5) + " 0 " + PITCH_TOWN);
		log("building the scene at " + bx + " " + y + " " + bz + ": " + houses + " houses, " + cmds.size() + " commands");
		server.execute(new Runnable() {
			@Override
			public void run() {
				for (String c : cmds) {
					server.getCommands().performCommand(server.createCommandSourceStack(), c);
				}
			}
		});
	}

	/** Every chunk column within READY_RADIUS of the camera has arrived and nothing is left to build. */
	private static boolean terrainReady(Minecraft client) {
		if (client.level == null || client.player == null) {
			return false;
		}
		int cx = spotX >> 4, cz = spotZ >> 4;
		for (int i = -READY_RADIUS; i <= READY_RADIUS; i++) {
			for (int j = -READY_RADIUS; j <= READY_RADIUS; j++) {
				ChunkAccess c = client.level.getChunkSource().getChunk(cx + i, cz + j, ChunkStatus.FULL, false);
				if (c == null || c instanceof net.minecraft.world.level.chunk.EmptyLevelChunk) {
					return false;
				}
			}
		}
		return client.levelRenderer.hasRenderedAllChunks();
	}

	private static double loadAverage() {
		return ManagementFactory.getOperatingSystemMXBean().getSystemLoadAverage();
	}

	private static void finish(Minecraft client) {
		double loadEnd = loadAverage();
		System.gc();
		System.gc();
		Runtime rt = Runtime.getRuntime();
		long retainedMb = (rt.totalMemory() - rt.freeMemory()) / (1024 * 1024);
		List<String> jvmArgs = new ArrayList<String>();
		for (String a : ManagementFactory.getRuntimeMXBean().getInputArguments()) {
			if (a.startsWith("-X") || a.startsWith("-XX")) {
				jvmArgs.add(a);
			}
		}
		StringBuilder json = new StringBuilder();
		json.append("{\n");
		json.append("  \"label\": ").append(quote(LABEL)).append(",\n");
		json.append("  \"config\": ").append(quote(CONFIG == null ? "" : CONFIG)).append(",\n");
		json.append("  \"mode\": ").append(quote(SHOTS ? "shots" : "bench")).append(",\n");
		json.append("  \"mods\": ").append(FabricLoader.getInstance().getAllMods().size()).append(",\n");
		json.append("  \"java\": ").append(quote(System.getProperty("java.vendor") + " " + System.getProperty("java.runtime.version"))).append(",\n");
		json.append("  \"jvm_args\": ").append(quote(String.join(" ", jvmArgs))).append(",\n");
		json.append("  \"max_heap_mb\": ").append(rt.maxMemory() / (1024 * 1024)).append(",\n");
		json.append("  \"window\": \"").append(width(client)).append("x").append(height(client)).append("\",\n");
		json.append("  \"render_distance\": ").append(client.options.renderDistance).append(",\n");
		json.append("  \"cpus\": ").append(Runtime.getRuntime().availableProcessors()).append(",\n");
		json.append("  \"startup_ms\": ").append(startupMs).append(",\n");
		json.append("  \"chunks_ms\": ").append(chunksMs).append(",\n");
		json.append("  \"retained_heap_mb\": ").append(retainedMb).append(",\n");
		json.append("  \"peak_heap_mb\": ").append(heapPeak / (1024 * 1024)).append(",\n");
		json.append("  \"load_avg\": ").append(String.format(Locale.ROOT, "%.2f", loadStart)).append(",\n");
		json.append("  \"load_avg_end\": ").append(String.format(Locale.ROOT, "%.2f", loadEnd)).append(",\n");
		json.append("  \"shots\": ").append(quote(String.join("; ", shotLog))).append(",\n");
		json.append("  \"world\": ").append(world.json()).append(",\n");
		json.append("  \"terrain\": ").append(terrain.json()).append(",\n");
		json.append("  \"gui\": ").append(gui.json()).append("\n");
		json.append("}\n");
		File dir = new File(client.gameDirectory, "swoop-bench");
		dir.mkdirs();
		File out = new File(dir, LABEL + ".json");
		try {
			Files.write(out.toPath(), json.toString().getBytes(StandardCharsets.UTF_8));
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

	/** Frame times, CPU and allocation for one phase (as ModernBench's). */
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
			if (bean instanceof com.sun.management.ThreadMXBean) {
				return ((com.sun.management.ThreadMXBean) bean).getThreadAllocatedBytes(Thread.currentThread().getId());
			}
			return 0;
		}

		private static long allocatedAllThreads() {
			ThreadMXBean bean = ManagementFactory.getThreadMXBean();
			if (!(bean instanceof com.sun.management.ThreadMXBean)) {
				return 0;
			}
			long total = 0;
			for (long b : ((com.sun.management.ThreadMXBean) bean).getThreadAllocatedBytes(bean.getAllThreadIds())) {
				total += Math.max(0, b);
			}
			return total;
		}

		private static long processCpu() {
			if (ManagementFactory.getOperatingSystemMXBean() instanceof com.sun.management.OperatingSystemMXBean) {
				return ((com.sun.management.OperatingSystemMXBean) ManagementFactory.getOperatingSystemMXBean()).getProcessCpuTime();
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
