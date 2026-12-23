package com.swoopclient.mc.perf.dev;

import com.swoopclient.mc.perf.Perf;
import com.swoopclient.common.Category;
import com.swoopclient.common.Module;
import com.swoopclient.mc.core.SwoopCore;
import net.minecraft.client.MinecraftClient;
import net.minecraft.client.gui.screen.TitleScreen;
import net.minecraft.entity.Entity;
import net.minecraft.entity.player.ClientPlayerEntity;
import net.minecraft.server.MinecraftServer;
import net.minecraft.text.LiteralText;
import net.minecraft.world.chunk.Chunk;
import net.minecraft.world.level.LevelGeneratorType;
import net.minecraft.world.level.LevelInfo;
import org.lwjgl.opengl.Display;

import java.io.File;
import java.io.FileWriter;
import java.io.IOException;
import java.awt.image.BufferedImage;
import javax.imageio.ImageIO;
import java.io.Writer;
import java.lang.management.GarbageCollectorMXBean;
import java.lang.management.ManagementFactory;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.Locale;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Development only, and off unless SWOOP_BENCH is set (its value labels the run): a repeatable
 * 1.8.9 benchmark. It creates a fixed-seed world, builds the same "village" every time (99 closed
 * stone houses with chests, villagers and armour stands inside, 50 villagers on the streets), and
 * slowly turns the camera from a fixed spot above it while measuring:
 *
 * <ul>
 *   <li>startup: JVM start to the title screen;</li>
 *   <li>chunks: joining the world to every chunk built;</li>
 *   <li>world: 30 s of play view, FPS, 1% lows, frame times, allocation rate, GCs;</li>
 *   <li>gui: 20 s more with the F3 screen and a full chat (text-heavy);</li>
 *   <li>retained heap after a full GC.</li>
 * </ul>
 *
 * Results go to {@code <game dir>/swoop-bench/<label>.json}, plus HUD-free screenshots at eight
 * fixed angles ({@code screenshots/bench-<label>-<yaw>.png}) for checking that optimisations
 * change nothing on screen. SWOOP_BENCH_MODE=shots skips the timed phases and only takes the
 * screenshots. Then the game quits. Drives the game from inside: no OS input.
 * {@code scripts/perf-check.sh} runs both and compares; see docs/perf.md.
 */
public final class Bench {
	// Entity ids for /summon: 1.11 renamed them (Villager became villager, ArmorStand armor_stand).
	//? if >=1.11 {
	/*private static final String VILLAGER = "villager";
	private static final String ARMOR_STAND = "armor_stand";
	*///?} else {
	private static final String VILLAGER = "Villager";
	private static final String ARMOR_STAND = "ArmorStand";
	//?}

	// Dev only: reached through `if (BuildFlags.DEV)`; left out of release jars.
	public static final String LABEL = System.getenv("SWOOP_BENCH");
	/** SWOOP_BENCH_MODE=shots: skip the timed phases, only take the comparison screenshots. */
	private static final boolean SHOTS_ONLY = "shots".equals(System.getenv("SWOOP_BENCH_MODE"));
	private static final boolean HUD = "1".equals(System.getenv("SWOOP_BENCH_HUD"));
	/** {@code SWOOP_BENCH_MODE=lifecycle}: after the scene settles, put perf.renderer through the renderer's resets. */
	private static final boolean LIFECYCLE = "lifecycle".equals(System.getenv("SWOOP_BENCH_MODE"));
	/** Screenshot angles: eight yaws at the benchmark pitch. */
	private static final int SHOTS = 8;
	private static final int SHOT_HOLD = 30;
	/**
	 * Each angle is shot twice this many ticks apart and the two must match (no pixel moves by
	 * more than 2 in any channel) before the shot counts: a scene that is still changing (light,
	 * late chunks) would otherwise make the comparison flaky. An unstable angle is held and
	 * re-shot, up to {@link #SHOT_TRIES} times.
	 */
	private static final int SHOT_GAP = 20;
	private static final int SHOT_TRIES = 8;
	/** Chunks around the camera whose queued light checks are finished before measuring or shooting. */
	private static final int LIGHT_RADIUS = 13;
	private static final long SEED = 8_198_910L;
	private static final String WORLD = "swoop-bench";


	private static final int WARMUP_TICKS = 100;
	private static final int WORLD_TICKS = 600;
	private static final int GUI_TICKS = 400;

	/**
	 * {@code SWOOP_BENCH_SCENE}: {@code town} (default: houses full of chests and mobs, plus glass,
	 * stained glass, ice and leaves on the roofs) or {@code terrain} (no build: the generated
	 * landscape seen from higher up, where terrain drawing dominates).
	 */
	private static final boolean TERRAIN = "terrain".equals(System.getenv("SWOOP_BENCH_SCENE"));
	private static final float PITCH = TERRAIN ? 12f : 20f;
	private static final int CAMERA_Y = TERRAIN ? 132 : 108;

	private enum Phase { TITLE, LOADING, SETUP, CHUNKS, WARMUP, WORLD, GUI, SHOTS, DONE }

	private static Phase phase = Phase.TITLE;
	private static int ticks;
	private static int stableTicks;
	private static long startupMs = -1;
	private static long joinNanos;
	private static long chunksMs = -1;
	private static long phaseStartNanos;
	private static float yawStart;
	private static boolean cameraLocked;
	private static float cameraYaw;
	private static int spotX, spotZ;
	private static boolean pinned;
	/** The scene's last block (town scene): the scene has arrived once the client sees it. */
	private static int[] lastBlock;
	private static int shotWaits;
	private static int shotIndex;
	private static int shotTry;
	private static int shotStep; // 0: hold, 1: first shot taken, waiting SHOT_GAP
	private static int unstableAngles;

	private static final Recorder world = new Recorder("world");
	private static final Recorder gui = new Recorder("gui");
	private static Recorder recording;
	private static long lastFrame;

	private Bench() {
	}

	public static boolean enabled() {
		return LABEL != null && !LABEL.isEmpty();
	}

	/** Start of every frame: record its time and hold the camera on its path. */
	public static void frameStart(MinecraftClient client) {
		long now = System.nanoTime();
		if (recording != null && lastFrame != 0) {
			recording.frame(now - lastFrame);
		}
		lastFrame = now;
		holdCamera(client);
	}

	/** Pins position and view; called at frame start and again right before the world renders. */
	public static void holdCamera(MinecraftClient client) {
		long now = System.nanoTime();
		ClientPlayerEntity p = client.player;
		if (p == null) {
			return;
		}
		if (pinned) {
			// Spectator clicks or keys (if the window grabbed someone's input) can switch the camera.
			if (camera(client) != p) {
				//? if <1.8 {
				/*client.field_6279 = p;
				*///?} else {
				client.setCameraEntity(p);
				//?}
			}
			//? if <1.8 {
			/*p.abilities.flying = true; // creative on 1.7.10 (no spectator mode): no falling between pins
			*///?}
			client.options.perspective = 0;
			double x = spotX + 0.5, y = CAMERA_Y, z = spotZ + 0.5;
			p.updatePosition(x, y, z);
			p.prevTickX = p.prevX = x;
			p.prevTickY = p.prevY = y;
			p.prevTickZ = p.prevZ = z;
			p.velocityX = p.velocityY = p.velocityZ = 0;
		}
		if (!cameraLocked) {
			return;
		}
		float yaw = cameraYaw;
		if (phase == Phase.WORLD || phase == Phase.GUI) {
			double seconds = (now - phaseStartNanos) / 1e9;
			yaw = (float) (yawStart + seconds * 12.0); // a full turn every 30 s
		}
		p.yaw = p.prevYaw = yaw;
		p.pitch = p.prevPitch = PITCH;
		p.renderYaw = p.lastRenderYaw = yaw;
	}

	/** Every client tick. */
	public static void tick(MinecraftClient client) {
		ticks++;
		// The window can take focus while someone types elsewhere, and focus changes open the
		// pause menu: close any screen (chat, pause, inventory) so the measured view stays clear.
		if (phase.ordinal() >= Phase.SETUP.ordinal() && phase != Phase.DONE) {
			if (client.currentScreen != null) {
				client.setScreen(null);
			}
			// Never hold the mouse: someone may be using the machine, and mouse look would turn the camera.
			if (client.focused) {
				client.grabMouse(); // yarn's name for releasing it: focused = false, cursor freed
			}
		}
		if (phase == Phase.CHUNKS || phase == Phase.WARMUP || phase == Phase.SHOTS) {
			finishLightChecks(client);
		}
		switch (phase) {
			case TITLE:
				if (isTitleScreen(client)) {
					if (startupMs < 0) {
						startupMs = System.currentTimeMillis() - ManagementFactory.getRuntimeMXBean().getStartTime();
						log("startup " + startupMs + " ms (perf override " + Perf.overrideDescription() + ")");
						ticks = 0;
					}
					if (ticks >= 40) {
						startWorld(client);
					}
				}
				break;
			case LOADING:
				if (client.player != null && client.world != null && client.getServer() != null) {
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
					pinned = true; // from here every frame holds the camera at the spot
				}
				if (ticks == 60) {
					cameraLocked = true;
					cameraYaw = 0;
					phase = Phase.CHUNKS;
					ticks = 0;
				}
				break;
			case CHUNKS:
				if (terrainIdle(client)) {
					if (++stableTicks == 1) {
						chunksMs = (System.nanoTime() - joinNanos) / 1_000_000;
					}
					if (stableTicks >= 40) {
						log("chunks built " + chunksMs + " ms after joining");
						phase = Phase.WARMUP;
						ticks = 0;
					}
				} else {
					stableTicks = 0;
				}
				if (ticks % 400 == 0) {
					log("waiting for chunks: " + terrainState(client));
				}
				if (ticks > 2400) {
					log("chunks never settled; continuing (" + terrainState(client) + ")");
					phase = Phase.WARMUP;
					ticks = 0;
				}
				break;
			case WARMUP:
				if (LIFECYCLE) {
					if (ticks >= 300) {
						RenderLifecycle.run(client, ticks - 300);
						if (RenderLifecycle.done()) {
							phase = Phase.DONE;
							finish(client);
						}
					}
				} else if (SHOTS_ONLY) {
					if (ticks >= 300) { // distant chunks keep streaming in after the first settle
						startShots(client);
					}
				} else if (ticks >= WARMUP_TICKS) {
					phase = Phase.WORLD;
					ticks = 0;
					yawStart = 0;
					phaseStartNanos = System.nanoTime();
					world.begin();
					recording = world;
				}
				break;
			case WORLD:
				if (ticks >= WORLD_TICKS) {
					world.end();
					client.options.debugEnabled = true;
					phase = Phase.GUI;
					ticks = 0;
					phaseStartNanos = System.nanoTime();
					gui.begin();
					recording = gui;
				}
				break;
			case GUI:
				if (ticks % 10 == 0) {
					client.inGameHud.getChatHud().addMessage(new LiteralText(
							"§6Swoop§r benchmark line " + ticks + ": the quick brown fox jumps over the lazy dog"));
				}
				if (ticks >= GUI_TICKS) {
					gui.end();
					recording = null;
					client.options.debugEnabled = false;
					PerfShots.clearChat(client);
					startShots(client);
				}
				break;
			case SHOTS:
				shotsTick(client);
				break;
			default:
				break;
		}
	}

	/** HUD off for the shots (FPS counters and the like differ run to run), unless SWOOP_BENCH_HUD. */
	private static void startShots(MinecraftClient client) {
		client.options.hudHidden = !HUD;
		phase = Phase.SHOTS;
		ticks = 0;
		shotIndex = 0;
		shotTry = 0;
		shotStep = 0;
	}

	private static void startWorld(MinecraftClient client) {
		// Measure Swoop's performance modules against vanilla, nothing else: every other Swoop
		// module off (not saved). Done before the world loads because some (visual tweaks)
		// reload the renderer when toggled.
		// SWOOP_BENCH_HUD=1 keeps the HUD elements as the player has them, to measure the HUD's
		// own cost (allocation per frame) on top of the perf modules; in the shots it keeps the
		// HUD on screen (without the FPS counter and clock, which change between shots), to
		// compare how two builds draw it.
		for (Module m : SwoopCore.MODULES.all()) {
			boolean hud = HUD && m.category() == Category.HUD
					&& !(SHOTS_ONLY && (m.id().equals("fps") || m.id().equals("clock")));
			if (m.category() != Category.PERFORMANCE && !hud) {
				m.setUserEnabled(false);
			}
		}
		client.options.vsync = false;
		Display.setVSyncEnabled(false);
		client.options.maxFramerate = 260; // the slider's top: unlimited
		client.options.viewDistance = 12;
		client.options.fancyGraphics = true;
		//? if <1.8 {
		/*client.options.renderClouds = false; // clouds drift with time, which would make the screenshots differ
		*///?} else if <1.8.2 {
		/*client.options.entityShadows = false; // 1.8's yarn names the clouds switch entityShadows
		*///?} else {
		client.options.cloudMode = 0; // clouds drift with time, which would make the screenshots differ
		//?}
		client.options.particle = 0;
		client.options.pauseOnLostFocus = false;
		client.options.debugEnabled = false;
		client.getCurrentSave().deleteLevel(WORLD);
		phase = Phase.LOADING;
		// The town scene stands on a superflat world: 1.8.9 decorates normal terrain (trees, snow,
		// lakes) in whatever order chunks happen to generate, so the horizon of a normal world
		// differs from run to run and breaks the pixel check. The terrain scene needs real terrain.
		LevelGeneratorType type = TERRAIN ? LevelGeneratorType.DEFAULT : LevelGeneratorType.FLAT;
		LevelInfo info = PerfShots.world(SEED, false, true, type).enableCommands();
		log("generating the benchmark world (" + (TERRAIN ? "normal" : "superflat") + ")");
		client.startIntegratedServer(WORLD, "Swoop benchmark", info);
	}

	/** The village, built by commands on the server thread. Same seed, same spot: same scene. */
	private static void buildScene(final MinecraftClient client) {
		final MinecraftServer server = client.getServer();
		final String name = client.player.getGameProfile().getName();
		// The world spawn, not the player: 1.8.9 scatters players around it at random.
		//? if <1.8 {
		/*// A fixed spot near the origin: 1.7.10 puts a superflat world's spawn hundreds of blocks out,
		// where float rounding in the two drawing paths moves texels by a pixel here and there.
		final int bx = 8;
		final int bz = 8;
		spotX = bx;
		spotZ = bz;
		// 1.7.10 lacks /fill, spectator mode, armour stands and NoAI: Town1710 builds the same layout.
		int built = Town1710.build(server, name, bx, bz, CAMERA_Y, TERRAIN);
		log(TERRAIN ? "terrain scene: no build, camera at y " + CAMERA_Y : "building the scene: " + built + " houses");
		if (true) {
			return;
		}
		*///?} else {
		final int bx = client.world.getSpawnPos().getX();
		final int bz = client.world.getSpawnPos().getZ();
		spotX = bx;
		spotZ = bz;
		//?}
		final List<String> cmds = new ArrayList<String>();
		cmds.add("gamerule doDaylightCycle false");
		cmds.add("gamerule doMobSpawning false");
		cmds.add("gamerule randomTickSpeed 0"); // grass spreading or ice melting would change the scene between runs
		cmds.add("gamerule sendCommandFeedback false");
		cmds.add("gamerule commandBlockOutput false");
		cmds.add("gamerule logAdminCommands false");
		cmds.add("time set 6000");
		cmds.add("weather clear 100000");
		cmds.add("achievement give achievement.openInventory " + name); // no tutorial toast in the shots
		int houses = 0;
		if (TERRAIN) {
			cmds.add("gamemode 3 " + name);
			cmds.add("tp " + name + " " + (bx + 0.5) + " " + CAMERA_Y + " " + (bz + 0.5) + " 0 " + PITCH);
			log("terrain scene: no build, camera at y " + CAMERA_Y);
			submit(server, cmds);
			return;
		}
		cmds.add("fill " + (bx - 46) + " 99 " + (bz - 46) + " " + (bx + 46) + " 99 " + (bz + 46) + " stone");
		for (int i = 0; i < 10; i++) {
			for (int j = 0; j < 10; j++) {
				int x0 = bx - 45 + i * 9;
				int z0 = bz - 45 + j * 9;
				if (x0 <= bx && bx <= x0 + 6 && z0 <= bz && bz <= z0 + 6) {
					continue; // the camera's own spot stays open
				}
				houses++;
				cmds.add("fill " + x0 + " 100 " + z0 + " " + (x0 + 6) + " 104 " + (z0 + 6) + " stone 0 hollow");
				int[][] corners = {{1, 1}, {5, 1}, {1, 5}, {5, 5}};
				for (int[] c : corners) {
					cmds.add("setblock " + (x0 + c[0]) + " 101 " + (z0 + c[1]) + " chest");
				}
				cmds.add("summon " + VILLAGER + " " + (x0 + 3) + " 101 " + (z0 + 2) + " {NoAI:1b}");
				cmds.add("summon " + VILLAGER + " " + (x0 + 3) + " 101 " + (z0 + 4) + " {NoAI:1b}");
				cmds.add("summon " + ARMOR_STAND + " " + (x0 + 2) + " 101 " + (z0 + 3) + " {NoGravity:1b}");
				cmds.add("summon " + ARMOR_STAND + " " + (x0 + 4) + " 101 " + (z0 + 3) + " {NoGravity:1b}");
			}
		}
		// Villagers in the open, on the streets between houses: these must stay visible.
		for (int k = 0; k < 50; k++) {
			int sx = bx - 45 + (k % 10) * 9 + 7;
			int sz = bz - 45 + (k / 10) * 18 + 3;
			cmds.add("summon " + VILLAGER + " " + sx + " 100 " + sz + " {NoAI:1b}");
		}
		// Glass, stained glass, ice and leaves on the roofs around the camera, one group per shot
		// angle, so the pixel check covers cutout and translucent blocks (no water: its animated
		// texture would differ between runs).
		for (int a = 0; a < 8; a++) {
			double t = Math.toRadians(a * 45 + 90);
			int gx = bx + (int) Math.round(-Math.sin(t) * 13);
			int gz = bz + (int) Math.round(Math.cos(t) * 13);
			cmds.add("fill " + (gx - 1) + " 105 " + (gz - 1) + " " + (gx + 1) + " 105 " + (gz + 1) + " glass");
			cmds.add("fill " + (gx - 1) + " 106 " + (gz - 1) + " " + (gx + 1) + " 107 " + (gz + 1) + " stained_glass " + (a * 2));
			cmds.add("setblock " + gx + " 106 " + gz + " ice");
			cmds.add("fill " + (gx + 2) + " 105 " + (gz - 1) + " " + (gx + 2) + " 107 " + (gz + 1) + " leaves 4"); // 4: never decays
			lastBlock = new int[] {gx + 2, 107, gz + 1};
		}
		cmds.add("gamemode 3 " + name); // spectator: no gravity, no collisions, no hand
		cmds.add("tp " + name + " " + (bx + 0.5) + " " + CAMERA_Y + " " + (bz + 0.5) + " 0 " + PITCH);
		log("building the scene: " + houses + " houses, " + cmds.size() + " commands");
		submit(server, cmds);
	}

	private static void submit(final MinecraftServer server, final List<String> cmds) {
		//? if <1.8 {
		/*Town1710.submit(new Runnable() {
		*///?} else {
		server.submit(new Runnable() {
		//?}
			@Override
			public void run() {
				for (String c : cmds) {
					server.getCommandManager().execute(server, c);
				}
			}
		});
	}

	/**
	 * One angle at a time: hold, wait for the terrain to be idle, shoot, wait {@link #SHOT_GAP}
	 * ticks, shoot again, and keep the shot only if both frames match. Otherwise hold and retry.
	 */
	private static void shotsTick(MinecraftClient client) {
		cameraYaw = shotIndex * (360f / SHOTS);
		if (ticks < SHOT_HOLD) {
			return;
		}
		if (!terrainIdle(client) && ++shotWaits < 2400) { // up to 2 min in all: busy machines build slowly
			ticks = SHOT_HOLD - 1; // keep holding until chunks at this angle are done
			return;
		}
		String name = "bench-" + LABEL + "-" + (int) cameraYaw + ".png";
		String first = "bench-" + LABEL + "-" + (int) cameraYaw + "-a.png";
		if (shotStep == 0) {
			PerfShots.save(client, first);
			shotStep = 1;
			ticks = SHOT_HOLD - SHOT_GAP; // the second shot comes SHOT_GAP ticks later
			return;
		}
		PerfShots.save(client, name);
		File dir = new File(client.runDirectory, "screenshots");
		File a = new File(dir, first);
		File b = new File(dir, name);
		long changed = changedPixels(a, b);
		Entity cam = camera(client);
		log(String.format(Locale.ROOT, "shot %s (try %d): %d px changed between the two frames | %s | camera %s at %.1f %.1f %.1f yaw %.1f pitch %.1f | %d fps",
				name, shotTry + 1, changed, client.worldRenderer.getChunksDebugString(), cam == client.player ? "player" : String.valueOf(cam),
				cam.x, cam.y, cam.z, cam.yaw, cam.pitch, fps(client)));
		if (changed != 0) {
			// Keep the pair for diagnosis: <name>-try<n>-a.png / -b.png.
			String base = name.substring(0, name.length() - 4) + "-try" + (shotTry + 1);
			a.renameTo(new File(dir, base + "-a.png"));
			try {
				java.nio.file.Files.copy(b.toPath(), new File(dir, base + "-b.png").toPath(), java.nio.file.StandardCopyOption.REPLACE_EXISTING);
			} catch (IOException ignored) {
			}
		} else {
			a.delete();
		}
		shotStep = 0;
		if (changed != 0 && ++shotTry < SHOT_TRIES) {
			ticks = 0; // the scene was still changing: hold this angle again and re-shoot
			return;
		}
		if (changed != 0) {
			unstableAngles++;
			log("shot " + name + " UNSTABLE after " + SHOT_TRIES + " tries");
		}
		shotTry = 0;
		ticks = 0;
		if (++shotIndex >= SHOTS) {
			if (unstableAngles > 0) {
				log("shots: " + unstableAngles + " unstable angle(s)");
			}
			phase = Phase.DONE;
			finish(client);
		}
	}

	/** Pixels where some channel differs by more than 2 (GPU rounding noise), or -1 if unreadable. */
	private static long changedPixels(File a, File b) {
		try {
			BufferedImage x = ImageIO.read(a);
			BufferedImage y = ImageIO.read(b);
			if (x == null || y == null || x.getWidth() != y.getWidth() || x.getHeight() != y.getHeight()) {
				return -1;
			}
			long n = 0;
			for (int j = 0; j < x.getHeight(); j++) {
				for (int i = 0; i < x.getWidth(); i++) {
					int p = x.getRGB(i, j), q = y.getRGB(i, j);
					if (Math.abs(((p >> 16) & 255) - ((q >> 16) & 255)) > 2
							|| Math.abs(((p >> 8) & 255) - ((q >> 8) & 255)) > 2
							|| Math.abs((p & 255) - (q & 255)) > 2) {
						n++;
					}
				}
			}
			return n;
		} catch (IOException e) {
			return -1;
		}
	}

	/**
	 * Finish every loaded chunk's queued light checks now. 1.8.9 rechecks each chunk's light in
	 * the background after it arrives, 8 of its 4096 checks per tick (World ticks Chunk
	 * {@code method_3923}), so for ~25 s light (and smooth-lighting shades) can still change and
	 * sections get rebuilt. Running them to the end makes the scene's lighting final, so every
	 * run shoots the same scene. A call returns at once when a chunk's checks are done.
	 */
	private static void finishLightChecks(MinecraftClient client) {
		Entity cam = camera(client);
		if (client.world == null || cam == null) {
			return;
		}
		int cx = (int) Math.floor(cam.x) >> 4, cz = (int) Math.floor(cam.z) >> 4;
		for (int i = -LIGHT_RADIUS; i <= LIGHT_RADIUS; i++) {
			for (int j = -LIGHT_RADIUS; j <= LIGHT_RADIUS; j++) {
				Chunk c = client.world.getChunk(cx + i, cz + j);
				if (c.isEmpty()) {
					continue;
				}
				for (int k = 0; k < 4096 / 8; k++) {
					c.method_3923();
				}
			}
		}
	}

	private static final Pattern PENDING = Pattern.compile("pC: (\\d+), pU: (\\d+)");

	/**
	 * Terrain ready: every chunk column within 10 chunks of the camera has arrived from the
	 * server, and nothing is waiting to be built or uploaded. ("Nothing pending" alone isn't
	 * enough: on a busy machine the server can be slow to send chunks, and then there's simply
	 * nothing to build yet.)
	 */
	private static boolean terrainIdle(MinecraftClient client) {
		Entity cam = camera(client);
		if (client.world == null || cam == null) {
			return false;
		}
		// 1.9+ only searches for visible sections again when something asks it to: with the camera
		// pinned, sections that arrived after the last search would never show.
		//? if >=1.9 {
		/*client.worldRenderer.scheduleTerrainUpdate();
		*///?}
		// The scene is built by one server task; on 1.12 its blocks can reach the client well after
		// the surrounding chunks did, so wait until the last block is there too.
		//? if >=1.9 {
		/*if (lastBlock != null && client.world.getBlockState(new net.minecraft.util.math.BlockPos(lastBlock[0], lastBlock[1], lastBlock[2]))
				.getBlock() == net.minecraft.block.Blocks.AIR) {
			return false;
		}
		*///?}
		int cx = (int) Math.floor(cam.x) >> 4, cz = (int) Math.floor(cam.z) >> 4;
		for (int i = -10; i <= 10; i++) {
			for (int j = -10; j <= 10; j++) {
				if (client.world.getChunk(cx + i, cz + j).isEmpty()) {
					return false;
				}
			}
		}
		//? if <1.8 {
		/*// 1.7.10 builds sections on the client thread, those in view first; its debug line doesn't
		// count the ones waiting. Ready when none in view is waiting.
		return pendingInView(client) == 0;
		*///?} else {
		Matcher m = PENDING.matcher(client.worldRenderer.getChunksDebugString());
		return m.find() && Integer.parseInt(m.group(1)) == 0 && Integer.parseInt(m.group(2)) == 0;
		//?}
	}

	//? if <1.8 {
	/*// Sections waiting to be built that are in view (1.7.10's section renderer is its yarn BufferBuilder).
	private static int pendingInView(MinecraftClient client) {
		int n = 0;
		for (Object o : ((com.swoopclient.mc.perf.mixin.WorldRendererAccessor) client.worldRenderer).swoopPerf$dirty()) {
			if (o != null && ((net.minecraft.client.render.BufferBuilder) o).field_1790) {
				n++;
			}
		}
		return n;
	}
	*///?}

	/** What terrainIdle is waiting for, for the log. */
	private static String terrainState(MinecraftClient client) {
		Entity cam = camera(client);
		if (client.world == null || cam == null) {
			return "no world";
		}
		int cx = (int) Math.floor(cam.x) >> 4, cz = (int) Math.floor(cam.z) >> 4;
		int missing = 0;
		for (int i = -10; i <= 10; i++) {
			for (int j = -10; j <= 10; j++) {
				if (client.world.getChunk(cx + i, cz + j).isEmpty()) {
					missing++;
				}
			}
		}
		//? if <1.8 {
		/*int pending = ((com.swoopclient.mc.perf.mixin.WorldRendererAccessor) client.worldRenderer).swoopPerf$dirty().size();
		return missing + " chunk columns missing, " + pending + " sections waiting (" + pendingInView(client) + " in view)";
		*///?} else {
		return missing + " chunk columns missing, " + client.worldRenderer.getChunksDebugString();
		//?}
	}

	private static void finish(MinecraftClient client) {
		System.gc();
		System.gc();
		Runtime rt = Runtime.getRuntime();
		long retainedMb = (rt.totalMemory() - rt.freeMemory()) / (1024 * 1024);
		StringBuilder json = new StringBuilder();
		json.append("{\n");
		json.append("  \"label\": \"").append(LABEL).append("\",\n");
		json.append("  \"perf\": \"").append(Perf.overrideDescription()).append("\",\n");
		json.append("  \"window\": \"").append(client.width).append("x").append(client.height).append("\",\n");
		json.append("  \"startup_ms\": ").append(startupMs).append(",\n");
		json.append("  \"chunks_ms\": ").append(chunksMs).append(",\n");
		json.append("  \"retained_heap_mb\": ").append(retainedMb).append(",\n");
		json.append("  \"load_avg\": ").append(String.format(Locale.ROOT, "%.2f", ManagementFactory.getOperatingSystemMXBean().getSystemLoadAverage())).append(",\n");
		json.append("  \"world\": ").append(world.json()).append(",\n");
		json.append("  \"gui\": ").append(gui.json()).append("\n");
		json.append("}\n");
		File dir = new File(client.runDirectory, "swoop-bench");
		dir.mkdirs();
		writeModuleList(new File(dir, "modules.txt"));
		File out = new File(dir, LABEL + ".json");
		try {
			Writer w = new FileWriter(out);
			try {
				w.write(json.toString());
			} finally {
				w.close();
			}
		} catch (IOException e) {
			SwoopCore.LOGGER.warn("Could not write benchmark results", e);
		}
		log("results " + out + "\n" + json);
		client.scheduleStop();
	}

	/** The perf module ids, one per line, so scripts can test each without a hardcoded list. */
	private static void writeModuleList(File file) {
		StringBuilder ids = new StringBuilder();
		for (Module m : SwoopCore.MODULES.in(Category.PERFORMANCE)) {
			ids.append(m.id()).append('\n');
		}
		try {
			Writer w = new FileWriter(file);
			try {
				w.write(ids.toString());
			} finally {
				w.close();
			}
		} catch (IOException e) {
			SwoopCore.LOGGER.warn("Could not write the module list", e);
		}
	}

	/** The title screen: vanilla's, or one that replaces it (Swoop's), told apart by name so no other mod is needed. */
	private static boolean isTitleScreen(MinecraftClient client) {
		return client.currentScreen instanceof TitleScreen
				|| client.currentScreen != null && client.world == null && client.currentScreen.getClass().getSimpleName().endsWith("TitleScreen");
	}

	/** The entity the camera follows. */
	private static Entity camera(MinecraftClient client) {
		//? if <1.8 {
		/*return client.field_6279;
		*///?} else {
		return client.getCameraEntity();
		//?}
	}

	/** The frame rate the game shows (1.7.10 keeps it private: read from its debug line). */
	private static int fps(MinecraftClient client) {
		//? if <1.8 {
		/*String s = client.fpsDebugString;
		int n = 0;
		for (int i = 0; i < s.length() && s.charAt(i) >= '0' && s.charAt(i) <= '9'; i++) {
			n = n * 10 + (s.charAt(i) - '0');
		}
		return n;
		*///?} else {
		return MinecraftClient.getCurrentFps();
		//?}
	}

	static void log(String msg) {
		SwoopCore.LOGGER.info("[bench] {}", msg);
	}

	/** Frame times and allocation for one phase. */
	private static final class Recorder {
		private final String name;
		private long[] frames = new long[1 << 16];
		private int count;
		private long startNanos;
		private long durationNanos;
		private long allocStart;
		private long allocBytes;
		private long allocAllStart;
		private long cpuStart;
		private long cpuNanos;
		private long allocAllBytes;
		private long gcCountStart;
		private long gcTimeStart;
		private long gcCount;
		private long gcTimeMs;

		Recorder(String name) {
			this.name = name;
		}

		void begin() {
			count = 0;
			startNanos = System.nanoTime();
			allocStart = allocated();
			allocAllStart = allocatedAllThreads();
			cpuStart = ManagementFactory.getThreadMXBean().getCurrentThreadCpuTime();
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
			double avgFps = count / seconds;
			int onePct = Math.max(1, count / 100);
			long slowSum = 0;
			for (int i = count - onePct; i < count; i++) {
				slowSum += sorted[i];
			}
			double lowFps = 1e9 / (slowSum / (double) onePct);
			double p50 = sorted[count / 2] / 1e6;
			double p99 = sorted[Math.min(count - 1, (int) (count * 0.99))] / 1e6;
			double allocMbS = allocBytes / (1024.0 * 1024.0) / seconds;
			double allocAllMbS = allocAllBytes / (1024.0 * 1024.0) / seconds;
			// Client-thread CPU per frame: shows CPU savings even when the GPU limits the frame rate.
			double cpuMsPerFrame = cpuNanos / 1e6 / count;
			return String.format(Locale.ROOT,
					"{\"frames\": %d, \"cpu_ms_frame\": %.3f, \"avg_fps\": %.1f, \"low1_fps\": %.1f, \"p50_ms\": %.3f, \"p99_ms\": %.3f, "
							+ "\"alloc_mb_s\": %.1f, \"alloc_all_mb_s\": %.1f, \"gc_count\": %d, \"gc_ms\": %d}",
					count, cpuMsPerFrame, avgFps, lowFps, p50, p99, allocMbS, allocAllMbS, gcCount, gcTimeMs);
		}

		private static long allocated() {
			java.lang.management.ThreadMXBean bean = ManagementFactory.getThreadMXBean();
			if (bean instanceof com.sun.management.ThreadMXBean) {
				return ((com.sun.management.ThreadMXBean) bean).getThreadAllocatedBytes(Thread.currentThread().getId());
			}
			return 0;
		}

		/** Bytes allocated by every live thread (chunk builders, culling, server...). */
		private static long allocatedAllThreads() {
			java.lang.management.ThreadMXBean bean = ManagementFactory.getThreadMXBean();
			if (!(bean instanceof com.sun.management.ThreadMXBean)) {
				return 0;
			}
			long[] ids = bean.getAllThreadIds();
			long total = 0;
			for (long b : ((com.sun.management.ThreadMXBean) bean).getThreadAllocatedBytes(ids)) {
				total += Math.max(0, b);
			}
			return total;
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
