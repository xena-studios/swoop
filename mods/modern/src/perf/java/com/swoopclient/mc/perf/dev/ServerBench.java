package com.swoopclient.mc.perf.dev;

import com.swoopclient.mc.perf.PerfMc;
import com.swoopclient.common.Category;
import com.swoopclient.mc.core.SwoopCore;
import com.mojang.blaze3d.platform.NativeImage;
import net.minecraft.client.CameraType;
import net.minecraft.client.Minecraft;
import net.minecraft.client.Screenshot;
import net.minecraft.client.player.LocalPlayer;
import net.minecraft.world.level.chunk.ChunkAccess;
import net.minecraft.world.level.levelgen.Heightmap;
import net.minecraft.world.phys.Vec3;
//? if >=1.20.5 {
import net.minecraft.world.level.chunk.status.ChunkStatus;
//?} else {
/*import net.minecraft.world.level.chunk.ChunkStatus;
*///?}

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
 * Development only (left out of release jars): the benchmark for the performance modules on Forge 1.17.1
 * and 1.20.3 to 26.4.1 (docs/perf.md, "Forge 1.17.1 and 1.20.3 to 26.4.1"). Same scene, phases and
 * JSON as the 1.14/1.15 {@code LegacyBench} and the 26.4 {@code ModernBench} (so
 * scripts/perf/report_modern.py reads all three), but the town is built by the driver
 * (scripts/perf-check-forge.sh) on a vanilla dedicated server before the game joins it, so this
 * side needs no world creation (which changes in almost every version): it only joins, waits for
 * the scene, pins the camera and measures. Built into Swoop Core's dev jar, so every
 * configuration carries it; {@code SWOOP_PERF=none} turns the performance modules off.
 *
 * <p>{@code SWOOP_BENCH=<label>} turns it on. {@code SWOOP_BENCH_MODE=shots}: instead of
 * measuring, 8 HUD-free screenshots at fixed angles over the town (on a superflat server), each
 * taken twice 20 ticks apart and kept only once both frames match: {@code
 * screenshots/bench-<label>-<yaw>.png}, compared by scripts/perf/compare.py.
 */
public final class ServerBench {
	public static final String LABEL = System.getenv("SWOOP_BENCH");
	public static final boolean ENABLED = LABEL != null && !LABEL.isEmpty();
	private static final String CONFIG = System.getenv("SWOOP_BENCH_CONFIG");
	private static final boolean SHOTS = "shots".equals(System.getenv("SWOOP_BENCH_MODE"));

	/** The town's centre (the driver builds it around x 0, z 0, on a floor at y 199). */
	private static final int SPOT_X = 0, SPOT_Z = 0;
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

	private enum Phase { JOINING, SETUP, CHUNKS, SETTLE, WORLD, TERRAIN, GUI, SHOTS, DONE }

	private static Phase phase = Phase.JOINING;
	private static int ticks;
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
	private static double loadStart = -1;
	private static long heapPeak;

	// Shots: which angle, which try, and the frames taken so far.
	private static int shotAngle;
	private static int shotTry;
	private static int shotWait;
	private static boolean captureA, captureB;
	private static volatile NativeImage shotA, shotB;
	private static boolean waitingForImage;
	private static final List<String> shotLog = new ArrayList<String>();

	private static final Recorder world = new Recorder("world");
	private static final Recorder terrain = new Recorder("terrain");
	private static final Recorder gui = new Recorder("gui");
	private static Recorder recording;
	private static long lastFrame;
	/** Client ticks run since the last frame started (a frame's ticks run inside its runTick). */
	private static int ticksThisFrame;

	private ServerBench() {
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
			recording.frame(now - lastFrame, ticksThisFrame);
		}
		lastFrame = now;
		ticksThisFrame = 0;
		if ((captureA || captureB) && !waitingForImage) {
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
		//? if >=1.17 {
		if (client.options.getCameraType() != CameraType.FIRST_PERSON) {
			client.options.setCameraType(CameraType.FIRST_PERSON);
		}
		//?}
		double x = SPOT_X + 0.5, y = cameraY, z = SPOT_Z + 0.5;
		p.setPos(x, y, z);
		p.xo = p.xOld = x;
		p.yo = p.yOld = y;
		p.zo = p.zOld = z;
		p.setDeltaMovement(Vec3.ZERO);
		float yaw = fixedYaw;
		if (turning) {
			double seconds = (System.nanoTime() - phaseStartNanos) / 1e9;
			yaw = (float) ((seconds * (fastTurn ? 72.0 : 12.0)) % 360.0); // a full turn every 30 s
		}
		p.setYRot(yaw);
		p.yRotO = yaw;
		p.setXRot(pitch);
		p.xRotO = pitch;
		p.yHeadRot = p.yHeadRotO = yaw;
		p.yBodyRot = p.yBodyRotO = yaw;
	}

	/** The settings walk's world check (PerfWalk): the benchmark's camera spot over the town, looking along yaw 0. */
	public static void pinForWalk(Minecraft client) {
		pinned = true;
		turning = false;
		fixedYaw = 0;
		holdCamera(client);
	}

	/** The performance modules' own work in one client tick (its tick hook), in nanoseconds. */
	public static void modTick(long nanos) {
		if (recording != null) {
			recording.modTick(nanos);
		}
	}

	/** Every client tick (end of Minecraft.tick). */
	public static void tick(Minecraft client) {
		ticks++;
		ticksThisFrame++;
		//? if >=1.21.2 {
		// No input reaches the game, so it would count as idle and cap the frame rate.
		client.getFramerateLimitTracker().onInputReceived();
		//?}
		client.options.pauseOnLostFocus = false;
		if (startupMs < 0 && !PerfMc.loading(client)) {
			startupMs = System.currentTimeMillis() - ManagementFactory.getRuntimeMXBean().getStartTime();
			log("startup " + startupMs + " ms");
		}
		if (phase.ordinal() >= Phase.SETUP.ordinal() && phase != Phase.DONE) {
			// Keep the measured view clear: close any screen (pause, chat) and never hold the mouse.
			if (PerfMc.screen(client) != null) {
				if (PerfMc.screen(client) instanceof net.minecraft.client.gui.screens.DisconnectedScreen) {
					log("disconnected; giving up");
					client.stop();
					phase = Phase.DONE;
					return;
				}
				PerfMc.setScreen(client, null);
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
			case JOINING:
				if (client.player != null && client.level != null) {
					joinNanos = System.nanoTime();
					phase = Phase.SETUP;
					ticks = 0;
					log("joined the server");
				} else if (PerfMc.screen(client) instanceof net.minecraft.client.gui.screens.DisconnectedScreen) {
					log("disconnected before joining; giving up");
					phase = Phase.DONE;
					client.stop();
				} else if (ticks > 20 * 300) {
					log("never joined; giving up");
					phase = Phase.DONE;
					client.stop();
				}
				break;
			case SETUP:
				if (ticks == 20) {
					pinned = true; // from here every frame holds the camera at the spot
				}
				if (ticks == 40) {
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
					log("chunks never settled (" + readiness(client) + "); continuing");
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
							log("terrain still building before " + next + " (" + readiness(client) + "); measuring anyway");
						}
						if (next == Phase.WORLD) {
							loadStart = loadAverage();
							begin(Phase.WORLD, world);
						} else if (next == Phase.TERRAIN) {
							begin(Phase.TERRAIN, terrain);
						} else if (next == Phase.GUI) {
							debugScreen(client, true);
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
					// Under the floating town, 30 blocks above the generated ground.
					int ground = client.level.getHeight(Heightmap.Types.MOTION_BLOCKING, SPOT_X, SPOT_Z);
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
					chat(client, "§6Swoop§r benchmark line " + ticks + ": the quick brown fox jumps over the lazy dog");
				}
				if (ticks >= GUI_TICKS) {
					gui.end();
					recording = null;
					debugScreen(client, false);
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

	// ------------------------------------------------------------ version helpers

	private static void debugScreen(Minecraft client, boolean on) {
		//? if >=1.21.11 {
		client.debugEntries.setOverlayVisible(on);
		//?} else if >=1.21.9 {
		/*client.debugEntries.setF3Visible(on);
		*///?} else if >=1.20.2 {
		/*if (client.getDebugOverlay().showDebugScreen() != on) {
			client.getDebugOverlay().toggleOverlay();
		}
		*///?} else {
		/*client.options.renderDebug = on;
		*///?}
	}

	private static void chat(Minecraft client, String line) {
		//? if >=26.2 {
		client.gui.hud.getChat().addClientSystemMessage(PerfMc.text(line));
		//?} else if >=26.1 {
		/*client.gui.getChat().addClientSystemMessage(PerfMc.text(line));
		*///?} else {
		/*client.gui.getChat().addMessage(PerfMc.text(line));
		*///?}
	}

	private static void hideHud(Minecraft client, boolean hidden) {
		//? if >=26.2 {
		if (client.gui.hud.isHidden() != hidden) {
			client.gui.hud.toggle();
		}
		//?} else {
		/*client.options.hideGui = hidden;
		*///?}
	}

	private static com.mojang.blaze3d.pipeline.RenderTarget mainTarget(Minecraft client) {
		//? if >=26.2 {
		return client.gameRenderer.mainRenderTarget();
		//?} else {
		/*return client.getMainRenderTarget();
		*///?}
	}

	private static int pixel(NativeImage img, int x, int y) {
		//? if >=1.21.2 {
		return img.getPixel(x, y);
		//?} else {
		/*return img.getPixelRGBA(x, y);
		*///?}
	}

	private static boolean renderedAll(Minecraft client) {
		//? if >=1.20.2 {
		return client.levelRenderer.hasRenderedAllSections();
		//?} else {
		/*return client.levelRenderer.hasRenderedAllChunks();
		*///?}
	}

	// ------------------------------------------------------------ shots

	private static void startShots(Minecraft client) {
		phase = Phase.SHOTS;
		ticks = 0;
		turning = false;
		fastTurn = false;
		hideHud(client, true);
		shotAngle = 0;
		shotTry = 0;
		shotWait = 0;
		fixedYaw = 0;
		log("shots: " + SHOT_ANGLES + " angles");
	}

	private static void shotsTick(Minecraft client) {
		if (captureA || captureB || waitingForImage) {
			return; // waiting for the next frame (or the screenshot to arrive)
		}
		if (shotB != null) {
			compareShots(client);
			return;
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
		final boolean first = captureA;
		captureA = false;
		captureB = false;
		waitingForImage = true;
		//? if >=1.21.5 {
		Screenshot.takeScreenshot(mainTarget(client), img -> {
			if (first) {
				shotA = img;
			} else {
				shotB = img;
			}
			shotWait = 0;
			waitingForImage = false;
		});
		//?} else {
		/*NativeImage img = Screenshot.takeScreenshot(mainTarget(client));
		if (first) {
			shotA = img;
		} else {
			shotB = img;
		}
		shotWait = 0;
		waitingForImage = false;
		*///?}
	}

	/** Saves the next frame to screenshots/<name>.png (for the settings walk). */
	static void save(Minecraft client, final String name) {
		final File file = new File(new File(client.gameDirectory, "screenshots"), name + ".png");
		file.getParentFile().mkdirs();
		//? if >=1.21.5 {
		Screenshot.takeScreenshot(mainTarget(client), img -> {
			write(img, file);
			img.close();
		});
		//?} else {
		/*NativeImage img = Screenshot.takeScreenshot(mainTarget(client));
		write(img, file);
		img.close();
		*///?}
		log("saved " + file.getName());
	}

	private static void compareShots(Minecraft client) {
		NativeImage a = shotA, b = shotB;
		shotA = null;
		shotB = null;
		int moved = differing(a, b);
		File dir = new File(client.gameDirectory, "screenshots");
		dir.mkdirs();
		if (moved == 0 || shotTry >= 7) {
			if (moved != 0) {
				shotLog.add(angle() + ": unstable after 8 tries (" + moved + " pixels)");
				log("shots: angle " + angle() + " never settled (" + moved + " pixels moved)");
			} else {
				shotLog.add(angle() + ": ok after " + (shotTry + 1) + " tries");
			}
			write(b, new File(dir, "bench-" + LABEL + "-" + angle() + ".png"));
			a.close();
			b.close();
			shotAngle++;
			shotTry = 0;
			shotWait = 0;
			if (shotAngle >= SHOT_ANGLES) {
				hideHud(client, false);
				phase = Phase.DONE;
				finish(client);
				return;
			}
			fixedYaw = angle();
		} else {
			write(a, new File(dir, "bench-" + LABEL + "-" + angle() + "-try" + shotTry + "-a.png"));
			write(b, new File(dir, "bench-" + LABEL + "-" + angle() + "-try" + shotTry + "-b.png"));
			a.close();
			b.close();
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
				int p = pixel(a, x, y), q = pixel(b, x, y);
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

	/**
	 * Every chunk column within READY_RADIUS of the camera (a circle) has arrived, the scene's last block
	 * (the glass over the camera, the last thing the driver places) is there, and nothing is left
	 * to build.
	 */
	private static boolean terrainReady(Minecraft client) {
		if (client.level == null || client.player == null) {
			return false;
		}
		int cx = SPOT_X >> 4, cz = SPOT_Z >> 4;
		for (int i = -READY_RADIUS; i <= READY_RADIUS; i++) {
			for (int j = -READY_RADIUS; j <= READY_RADIUS; j++) {
				if (i * i + j * j > READY_RADIUS * READY_RADIUS) {
					continue; // servers send a circle of chunks from 1.20.2
				}
				ChunkAccess c = client.level.getChunkSource().getChunk(cx + i, cz + j, ChunkStatus.FULL, false);
				if (c == null || c instanceof net.minecraft.world.level.chunk.EmptyLevelChunk) {
					return false;
				}
			}
		}
		if (client.level.getBlockState(new net.minecraft.core.BlockPos(SPOT_X, BASE_Y + 12, SPOT_Z)).isAir()) {
			return false; // the town isn't complete yet
		}
		return renderedAll(client);
	}

	/** What terrainReady is waiting for, for the log. */
	private static String readiness(Minecraft client) {
		if (client.level == null || client.player == null) {
			return "not in a world";
		}
		int missing = 0;
		int cx = SPOT_X >> 4, cz = SPOT_Z >> 4;
		for (int i = -READY_RADIUS; i <= READY_RADIUS; i++) {
			for (int j = -READY_RADIUS; j <= READY_RADIUS; j++) {
				if (i * i + j * j > READY_RADIUS * READY_RADIUS) {
					continue; // servers send a circle of chunks from 1.20.2
				}
				ChunkAccess c = client.level.getChunkSource().getChunk(cx + i, cz + j, ChunkStatus.FULL, false);
				if (c == null || c instanceof net.minecraft.world.level.chunk.EmptyLevelChunk) {
					missing++;
				}
			}
		}
		boolean town = !client.level.getBlockState(new net.minecraft.core.BlockPos(SPOT_X, BASE_Y + 12, SPOT_Z)).isAir();
		return missing + " chunk columns missing, town " + (town ? "there" : "not there") + ", all sections built " + renderedAll(client);
	}

	private static double loadAverage() {
		return ManagementFactory.getOperatingSystemMXBean().getSystemLoadAverage();
	}

	/** Forge's mod count (by reflection; the loader's API moved between versions). */
	private static int modCount() {
		try {
			Class<?> list = Class.forName("net.minecraftforge.fml.ModList");
			Object mods;
			try {
				mods = list.getMethod("getMods").invoke(list.getMethod("get").invoke(null));
			} catch (NoSuchMethodException e) {
				mods = list.getMethod("getMods").invoke(null);
			}
			return ((java.util.Collection<?>) mods).size();
		} catch (Throwable e) {
			return -1;
		}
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
		json.append("  \"mods\": ").append(modCount()).append(",\n");
		json.append("  \"perf\": ").append(quote(String.valueOf(SwoopCore.MODULES.in(Category.PERFORMANCE).size()) + " modules, override "
				+ com.swoopclient.mc.perf.Perf.overrideDescription())).append(",\n");
		json.append("  \"java\": ").append(quote(System.getProperty("java.vendor") + " " + System.getProperty("java.runtime.version"))).append(",\n");
		json.append("  \"jvm_args\": ").append(quote(String.join(" ", jvmArgs))).append(",\n");
		json.append("  \"max_heap_mb\": ").append(rt.maxMemory() / (1024 * 1024)).append(",\n");
		json.append("  \"render_distance\": ").append(RENDER_DISTANCE).append(",\n");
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
			SwoopCore.LOG.warn("Could not write benchmark results", e);
		}
		log("results " + out + "\n" + json);
		client.stop();
	}

	private static String quote(String s) {
		return "\"" + s.replace("\\", "\\\\").replace("\"", "\\\"") + "\"";
	}

	static void log(String msg) {
		SwoopCore.LOG.info("[swoop-bench] {}", msg);
	}

	/** Frame times, CPU and allocation for one phase (as ModernBench's). */
	private static final class Recorder {
		private final String name;
		private long[] frames = new long[1 << 16];
		private byte[] frameTicks = new byte[1 << 16];
		private int count;
		private long[] modTicks = new long[1 << 12];
		private int modTickCount;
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
			modTickCount = 0;
			startNanos = System.nanoTime();
			allocStart = allocated();
			allocAllStart = allocatedAllThreads();
			cpuStart = ManagementFactory.getThreadMXBean().getCurrentThreadCpuTime();
			procCpuStart = processCpu();
			gcCountStart = gcCount();
			gcTimeStart = gcTime();
			startProfile();
			log("measuring " + name);
		}

		/**
		 * {@code SWOOP_BENCH_JFR=<dir>}: a Java Flight Recorder recording ("profile" settings) of
		 * this phase alone, written to {@code <dir>/<label>-<phase>.jfr} (docs/perf.md: where the
		 * frame time goes).
		 */
		private jdk.jfr.Recording jfr;

		private void startProfile() {
			String dir = System.getenv("SWOOP_BENCH_JFR");
			if (dir == null || dir.isEmpty()) {
				return;
			}
			try {
				jfr = new jdk.jfr.Recording(jdk.jfr.Configuration.getConfiguration("profile"));
				jfr.start();
			} catch (Exception e) {
				log("no JFR recording: " + e);
				jfr = null;
			}
		}

		private void stopProfile() {
			if (jfr == null) {
				return;
			}
			try {
				jfr.stop();
				java.nio.file.Path out = new File(System.getenv("SWOOP_BENCH_JFR"), LABEL + "-" + name + ".jfr").toPath();
				jfr.dump(out);
				log("profile " + out);
			} catch (Exception e) {
				log("could not write the JFR recording: " + e);
			} finally {
				jfr.close();
				jfr = null;
			}
		}

		void modTick(long nanos) {
			if (modTickCount < modTicks.length) {
				modTicks[modTickCount++] = nanos;
			}
		}

		void frame(long nanos, int ticks) {
			if (count == frames.length) {
				frames = Arrays.copyOf(frames, frames.length * 2);
				frameTicks = Arrays.copyOf(frameTicks, frameTicks.length * 2);
			}
			frameTicks[count] = (byte) Math.min(ticks, 127);
			frames[count++] = nanos;
		}

		/**
		 * {@code SWOOP_BENCH_FRAMES=<dir>}: every frame of this phase as {@code <dir>/<label>-<phase>.csv}
		 * (frame time in microseconds, client ticks run in that frame), to see what the slow frames are.
		 */
		private void dumpFrames() {
			String dir = System.getenv("SWOOP_BENCH_FRAMES");
			if (dir == null || dir.isEmpty()) {
				return;
			}
			StringBuilder sb = new StringBuilder("us,ticks\n");
			for (int i = 0; i < count; i++) {
				sb.append(frames[i] / 1000).append(',').append(frameTicks[i]).append('\n');
			}
			try {
				Files.write(new File(dir, LABEL + "-" + name + ".csv").toPath(), sb.toString().getBytes(StandardCharsets.UTF_8));
			} catch (IOException e) {
				log("could not write the frame times: " + e);
			}
		}

		void end() {
			durationNanos = System.nanoTime() - startNanos;
			allocBytes = allocated() - allocStart;
			allocAllBytes = allocatedAllThreads() - allocAllStart;
			cpuNanos = ManagementFactory.getThreadMXBean().getCurrentThreadCpuTime() - cpuStart;
			procCpuNanos = processCpu() - procCpuStart;
			gcCount = gcCount() - gcCountStart;
			gcTimeMs = gcTime() - gcTimeStart;
			stopProfile();
			dumpFrames();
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
			// Frames with a client tick in them against the rest, and how many of the slowest 1 %
			// had one (a tick lands in about one frame in fps/20).
			long tickSum = 0, otherSum = 0;
			int tickFrames = 0;
			for (int i = 0; i < count; i++) {
				if (frameTicks[i] > 0) {
					tickSum += frames[i];
					tickFrames++;
				} else {
					otherSum += frames[i];
				}
			}
			long cutoff = sorted[count - onePct];
			int slowWithTick = 0, slowSeen = 0;
			for (int i = 0; i < count && slowSeen < onePct; i++) {
				if (frames[i] >= cutoff) {
					slowSeen++;
					if (frameTicks[i] > 0) {
						slowWithTick++;
					}
				}
			}
			double tickMs = tickFrames == 0 ? 0 : tickSum / 1e6 / tickFrames;
			double otherMs = count == tickFrames ? 0 : otherSum / 1e6 / (count - tickFrames);
			double slowTickShare = slowSeen == 0 ? 0 : slowWithTick / (double) slowSeen;
			// The performance modules' tick hook: mean, 99th percentile and worst, in microseconds.
			long[] mod = Arrays.copyOf(modTicks, modTickCount);
			Arrays.sort(mod);
			long modSum = 0;
			for (long m : mod) {
				modSum += m;
			}
			double modAvg = mod.length == 0 ? 0 : modSum / 1e3 / mod.length;
			double modP99 = mod.length == 0 ? 0 : mod[Math.min(mod.length - 1, (int) (mod.length * 0.99))] / 1e3;
			double modMax = mod.length == 0 ? 0 : mod[mod.length - 1] / 1e3;
			double p50 = sorted[count / 2] / 1e6;
			double p99 = sorted[Math.min(count - 1, (int) (count * 0.99))] / 1e6;
			double max = sorted[count - 1] / 1e6;
			return String.format(Locale.ROOT,
					"{\"frames\": %d, \"seconds\": %.2f, \"avg_fps\": %.1f, \"low1_fps\": %.1f, \"p50_ms\": %.3f, \"p99_ms\": %.3f, \"max_ms\": %.1f, "
							+ "\"cpu_ms_frame\": %.3f, \"proc_cpu_ms_frame\": %.3f, \"alloc_kb_frame\": %.1f, \"alloc_mb_s\": %.1f, "
							+ "\"alloc_all_mb_s\": %.1f, \"gc_count\": %d, \"gc_ms\": %d, "
							+ "\"tick_frame_ms\": %.3f, \"other_frame_ms\": %.3f, \"low1_tick_share\": %.2f, "
							+ "\"mod_tick_us\": %.1f, \"mod_tick_p99_us\": %.1f, \"mod_tick_max_us\": %.1f}",
					count, seconds, count / seconds, lowFps, p50, p99, max,
					cpuNanos / 1e6 / count, procCpuNanos / 1e6 / count, allocBytes / 1024.0 / count,
					allocBytes / (1024.0 * 1024.0) / seconds, allocAllBytes / (1024.0 * 1024.0) / seconds, gcCount, gcTimeMs,
					tickMs, otherMs, slowTickShare, modAvg, modP99, modMax);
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
