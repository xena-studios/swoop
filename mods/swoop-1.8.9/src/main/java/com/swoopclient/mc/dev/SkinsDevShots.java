package com.swoopclient.mc.dev;

import com.mojang.authlib.GameProfile;
import com.swoopclient.mc.SwoopMod;
import com.swoopclient.mc.menus.SwoopTitleScreen;
import com.swoopclient.mc.cosmetics.LocalSkin;
import com.swoopclient.mc.skins.Skins3D;
import net.minecraft.client.MinecraftClient;
import net.minecraft.client.gui.screen.TitleScreen;
import net.minecraft.client.gui.screen.ingame.SurvivalInventoryScreen;
import net.minecraft.entity.player.ClientPlayerEntity;
import net.minecraft.entity.player.OtherClientPlayerEntity;
import net.minecraft.server.MinecraftServer;
import net.minecraft.world.level.LevelGeneratorType;
import net.minecraft.world.level.LevelInfo;
import org.lwjgl.opengl.Display;

import java.awt.image.BufferedImage;
import java.io.File;
import java.io.FileWriter;
import java.io.IOException;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.UUID;

/**
 * Dev only ({@code SWOOP_SKINS_SHOTS=1}): screenshots of 3D skin layers and an FPS comparison
 * with many players on screen. Opens a flat test world, puts a test skin (original art, made
 * here) on every player, spawns client-side players around the camera, and drives the camera
 * itself. No OS input.
 */
public final class SkinsDevShots {
	private SkinsDevShots() {
	}

	private static final boolean ON = "1".equals(System.getenv("SWOOP_SKINS_SHOTS"));
	private static final int CROWD = Integer.getInteger("swoop.skinsCrowd", 40);
	private static final int MEASURE_TICKS = 300; // 15 s per run
	private static final int WARM_TICKS = 100;

	private static int step = 0;
	private static int ticks = 0;
	private static final List<OtherClientPlayerEntity> spawned = new ArrayList<OtherClientPlayerEntity>();
	private static final List<String> log = new ArrayList<String>();
	private static final int ROUNDS = 10;
	private static final List<Integer> fpsOn = new ArrayList<Integer>();
	private static final List<Integer> fpsOff = new ArrayList<Integer>();
	private static double spawnX, spawnY, spawnZ;

	public static void tick(MinecraftClient client) {
		if (!ON) {
			return;
		}
		ticks++;
		boolean inventoryShot = step == 3 && ticks > 150 && ticks < 176;
		if (step >= 3 && step < 99 && client.currentScreen != null && !inventoryShot) {
			client.setScreen(null); // focus changes open the pause menu
		}
		switch (step) {
			case 0:
				if ((client.currentScreen instanceof TitleScreen || client.currentScreen instanceof SwoopTitleScreen) && ticks > 40) {
					LocalSkin.everyone = LocalSkin.register("swoop_test_skin", testSkin());
					client.options.vsync = false;
					Display.setVSyncEnabled(false);
					client.options.maxFramerate = 260;
					client.options.pauseOnLostFocus = false;
					client.options.viewDistance = 6;
					client.getCurrentSave().deleteLevel("SwoopSkins");
					LevelInfo info = Shots.world(4242L, false, false, LevelGeneratorType.FLAT)
							.enableCommands();
					client.startIntegratedServer("SwoopSkins", "Swoop skins", info);
					next();
				}
				break;
			case 1:
				if (client.player != null && client.world != null && client.getServer() != null && ticks > 60) {
					setup(client);
					next();
				}
				break;
			case 2: // wait for chunks, then pose for the shots
				if (ticks > 80) {
					ClientPlayerEntity p = client.player;
					spawnX = p.x;
					spawnY = p.y;
					spawnZ = p.z;
					client.options.hudHidden = true;
					client.options.perspective = 2; // third person, from the front
					pin(p, 0, 0);
					next();
				}
				break;
			case 3:
				pin(client.player, 0, 0);
				if (ticks == 30) {
					shot(client, "skins-1-front");
					client.options.perspective = 1; // from behind
				}
				if (ticks == 60) {
					shot(client, "skins-2-back");
					Skins3D.module.setUserEnabled(false);
				}
				if (ticks == 90) {
					shot(client, "skins-3-back-flat");
					Skins3D.module.setUserEnabled(true);
					client.options.perspective = 0;
					client.options.fov = 30f; // narrow view for the close-up
					OtherClientPlayerEntity near = spawn(client, 0, spawnX, spawnY, spawnZ + 1.6, 180f);
					near.yaw = 200f;
				}
				if (ticks == 120) {
					shot(client, "skins-4-closeup");
					clearSpawned(client);
					client.options.fov = 70f;
					// A row of players further and further away: near ones 3D, past 12 blocks flat.
					double[] dist = {3, 7, 11, 15, 22};
					for (int i = 0; i < dist.length; i++) {
						spawn(client, i, spawnX + (i - 2) * 1.2, spawnY, spawnZ + dist[i], 180f);
					}
				}
				if (ticks == 140) {
					command(client, "gamemode 0 " + client.player.getGameProfile().getName()); // the paperdoll is in the survival inventory
				}
				if (ticks == 150) {
					shot(client, "skins-5-lod");
					clearSpawned(client);
					client.options.hudHidden = false;
				}
				if (ticks == 160) {
					client.setScreen(new SurvivalInventoryScreen(client.player));
				}
				if (ticks == 175) {
					shot(client, "skins-6-inventory");
					client.setScreen(null);
					client.options.hudHidden = true;
					// A crowd in a ring around the camera, all inside the 3D distance.
					for (int i = 0; i < CROWD; i++) {
						double a = i * Math.PI * 2 / CROWD;
						double r = 3 + (i % 4) * 1.6;
						spawn(client, i, spawnX + Math.sin(a) * r, spawnY, spawnZ + Math.cos(a) * r,
								(float) Math.toDegrees(-a) + 180f);
					}
				}
				if (ticks == 200) {
					shot(client, "skins-7-crowd");
					next();
				}
				break;
			case 4: { // FPS: alternate off/on in short windows so load drift hits both alike
				int window = 80; // 4 s
				int round = (ticks - WARM_TICKS) / window;
				pin(client.player, (ticks * 1.2f) % 360f, 10f);
				if (ticks < WARM_TICKS) {
					Skins3D.module.setUserEnabled(false);
					break;
				}
				boolean on = round % 2 == 1;
				int inWindow = (ticks - WARM_TICKS) % window;
				if (inWindow == 0) {
					Skins3D.module.setUserEnabled(on);
				}
				if (inWindow >= 20 && inWindow % 20 == 0) { // skip the first second after a switch
					(on ? fpsOn : fpsOff).add(com.swoopclient.mc.core.Mc.fps());
				}
				if (round >= ROUNDS * 2) {
					String line = String.format(Locale.ROOT,
							"crowd=%d medianFps off=%.0f on=%.0f (samples %d/%d) voxels=%d quads=%d",
							CROWD, median(fpsOff), median(fpsOn), fpsOff.size(), fpsOn.size(),
							Skins3D.voxelsBuilt(), Skins3D.quadsBuilt());
					SwoopMod.LOGGER.info("[skins-bench] " + line);
					log.add(line);
					step = 8;
					ticks = 0;
				}
				break;
			}
			case 8:
				write(client);
				Skins3D.module.setUserEnabled(true);
				client.scheduleStop();
				step = 99;
				break;
			default:
				break;
		}
	}

	private static double median(List<Integer> xs) {
		if (xs.isEmpty()) {
			return 0;
		}
		List<Integer> sorted = new ArrayList<Integer>(xs);
		java.util.Collections.sort(sorted);
		int n = sorted.size();
		return n % 2 == 1 ? sorted.get(n / 2) : (sorted.get(n / 2 - 1) + sorted.get(n / 2)) / 2.0;
	}

	static void command(MinecraftClient client, final String cmd) {
		final MinecraftServer server = client.getServer();
		//? if <1.8 {
		/*server.getCommandManager().execute(server, cmd); // 1.7.10's integrated server has no task queue
		*///?} else {
		server.submit(new Runnable() {
			@Override
			public void run() {
				server.getCommandManager().execute(server, cmd);
			}
		});
		//?}
	}

	private static void next() {
		step++;
		ticks = 0;
	}

	private static void setup(MinecraftClient client) {
		final MinecraftServer server = client.getServer();
		final String name = client.player.getGameProfile().getName();
		final String[] cmds = {
				"gamerule doDaylightCycle false", "gamerule doMobSpawning false", "gamerule sendCommandFeedback false",
				"time set 6000", "weather clear 100000", "achievement give achievement.openInventory " + name,
		};
		//? if <1.8 {
		/*for (String c : cmds) {
			server.getCommandManager().execute(server, c);
		}
		*///?} else {
		server.submit(new Runnable() {
			@Override
			public void run() {
				for (String c : cmds) {
					server.getCommandManager().execute(server, c);
				}
			}
		});
		//?}
	}

	private static void pin(ClientPlayerEntity p, float yaw, float pitch) {
		if (p == null) {
			return;
		}
		p.updatePosition(spawnX, spawnY, spawnZ);
		p.prevX = p.prevTickX = spawnX;
		p.prevY = p.prevTickY = spawnY;
		p.prevZ = p.prevTickZ = spawnZ;
		p.velocityX = p.velocityY = p.velocityZ = 0;
		p.yaw = p.prevYaw = yaw;
		p.pitch = p.prevPitch = pitch;
		p.bodyYaw = p.prevBodyYaw = yaw;
		p.headYaw = p.prevHeadYaw = yaw;
	}

	private static OtherClientPlayerEntity spawn(MinecraftClient client, int i, double x, double y, double z, float yaw) {
		OtherClientPlayerEntity e = new OtherClientPlayerEntity(client.world,
				new GameProfile(UUID.nameUUIDFromBytes(("swoop-skin-test-" + i).getBytes()), "Swoop" + i));
		e.refreshPositionAndAngles(x, y, z, yaw, 0f);
		Shots.allSkinLayers(e); // every skin layer shown, as real players usually have
		e.bodyYaw = e.prevBodyYaw = yaw;
		e.headYaw = e.prevHeadYaw = yaw;
		client.world.addEntity(-4000 - i, e);
		spawned.add(e);
		return e;
	}

	private static void clearSpawned(MinecraftClient client) {
		for (OtherClientPlayerEntity e : spawned) {
			client.world.removeEntity(e);
		}
		spawned.clear();
	}

	static void shot(MinecraftClient client, String name) {
		Shots.save(client, name + ".png");
	}

	private static void write(MinecraftClient client) {
		File out = new File(client.runDirectory, "swoop/skins-bench.txt");
		out.getParentFile().mkdirs();
		try {
			FileWriter w = new FileWriter(out);
			for (String l : log) {
				w.write(l + "\n");
			}
			w.close();
		} catch (IOException e) {
			SwoopMod.LOGGER.warn("couldn't write skins bench", e);
		}
	}

	/** An original test skin: a character in a gold hoodie, with every outer layer used. */
	static BufferedImage testSkin() {
		BufferedImage img = new BufferedImage(64, 64, BufferedImage.TYPE_INT_ARGB);
		int skin = 0xFFD9A066, hair = 0xFF3B2414, shirt = 0xFF2B2B2B, jeans = 0xFF2F4A7A, shoe = 0xFF1A1A1A;
		int hoodie = 0xFFF5A524, hoodieDark = 0xFFC97F0E, white = 0xFFF2F2F2;
		// Inner layer.
		rect(img, 0, 0, 32, 16, skin); // head
		rect(img, 8, 0, 16, 8, hair); // top of head
		rect(img, 0, 8, 32, 10, hair); // hair band around
		rect(img, 9, 12, 11, 13, white); // eyes
		rect(img, 13, 12, 15, 13, white);
		rect(img, 10, 12, 11, 13, 0xFF1F3A66);
		rect(img, 14, 12, 15, 13, 0xFF1F3A66);
		rect(img, 16, 16, 40, 32, shirt); // body
		rect(img, 40, 16, 56, 32, skin); // right arm
		rect(img, 32, 48, 48, 64, skin); // left arm
		rect(img, 0, 16, 16, 32, jeans); // right leg
		rect(img, 16, 48, 32, 64, jeans); // left leg
		rect(img, 0, 29, 16, 32, shoe);
		rect(img, 16, 61, 32, 64, shoe);
		// Hat: a beanie that covers the top and the upper rows of every side.
		for (int y = 0; y < 16; y++) {
			for (int x = 32; x < 64; x++) {
				boolean top = y < 8 && x >= 40 && x < 56;
				boolean band = y >= 8 && y < 11;
				if (top || band) {
					img.setRGB(x, y, ((x + y) % 4 == 0) ? hoodieDark : hoodie);
				}
			}
		}
		rect(img, 47, 6, 49, 8, white); // pom-pom on top
		// Jacket: an open hoodie (the middle columns of the front stay open).
		for (int y = 32; y < 48; y++) {
			for (int x = 16; x < 40; x++) {
				boolean front = y >= 36 && x >= 20 && x < 28;
				boolean open = front && (x == 23 || x == 24);
				if (!open) {
					img.setRGB(x, y, (y % 3 == 0) ? hoodieDark : hoodie);
				}
			}
		}
		// Sleeves: gold with cuffs; trousers: boot cuffs.
		rect(img, 40, 32, 56, 44, hoodie);
		rect(img, 40, 44, 56, 48, hoodieDark);
		rect(img, 48, 48, 64, 60, hoodie);
		rect(img, 48, 60, 64, 64, hoodieDark);
		rect(img, 0, 44, 16, 48, 0xFF6B4A2B);
		rect(img, 0, 60, 16, 64, 0xFF6B4A2B);
		return img;
	}

	private static void rect(BufferedImage img, int x0, int y0, int x1, int y1, int argb) {
		for (int y = y0; y < y1; y++) {
			for (int x = x0; x < x1; x++) {
				img.setRGB(x, y, argb);
			}
		}
	}
}
