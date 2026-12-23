package com.swoopclient.mc.core.dev;

import com.swoopclient.common.cosmetics.CosmeticsFile;
import com.swoopclient.mc.core.SwoopCore;
import com.swoopclient.mc.core.Platform;
import com.swoopclient.mc.cosmetics.Cosmetics;
import net.minecraft.client.MinecraftClient;
import net.minecraft.client.gui.screen.TitleScreen;
import net.minecraft.client.util.ScreenshotUtils;
import net.minecraft.server.MinecraftServer;
import net.minecraft.world.level.LevelGeneratorType;
import net.minecraft.world.level.LevelInfo;

import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;

/**
 * Dev only ({@code SWOOP_CORE_SHOTS=1}): what Swoop Core draws by itself, for a run with Swoop
 * Core alone. Opens a flat test world, wears the test cape and wings (writes cosmetics.json as the
 * launcher would; the launcher puts the test textures in {@code <game dir>/swoop/cosmetics/}
 * when started with SWOOP_TEST_COSMETICS, docs/cosmetics.md), saves the
 * player from behind in third person, then quits. Logs "[core-shots] ..." lines
 * and saves screenshots/core-*.png. Lives in Core (the full mod's dev drivers aren't there with
 * Core alone); release builds leave it out like {@code mc.dev}.
 */
public final class CoreDevShots {
	private CoreDevShots() {
	}

	private static final boolean ON = "1".equals(System.getenv("SWOOP_CORE_SHOTS"));

	private static int step;
	private static int ticks;
	private static double x, y, z;

	public static void tick(MinecraftClient client) {
		if (!ON) {
			return;
		}
		ticks++;
		if (step >= 2 && step < 99 && client.currentScreen != null) {
			client.setScreen(null); // focus changes open the pause menu
		}
		switch (step) {
			case 0:
				if (client.currentScreen instanceof TitleScreen && ticks > 40) {
					log("title screen: " + client.currentScreen.getClass().getName());
					client.options.pauseOnLostFocus = false;
					client.options.viewDistance = 4;
					client.getCurrentSave().deleteLevel("SwoopCoreShots");
					client.startIntegratedServer("SwoopCoreShots", "Swoop Core shots", world());
					next();
				}
				break;
			case 1:
				if (client.player != null && client.world != null && client.getServer() != null && ticks > 60) {
					for (String c : new String[] {"gamerule doDaylightCycle false", "gamerule doMobSpawning false",
							"gamerule sendCommandFeedback false", "time set 6000", "weather clear 100000"}) {
						command(client, c);
					}
					wear();
					next();
				}
				break;
			case 2:
				if (ticks == 1) {
					x = client.player.x;
					y = client.player.y;
					z = client.player.z;
					client.options.hudHidden = true;
					client.options.perspective = 1; // third person, from behind
				}
				hold(client);
				if (ticks == 60) {
					log("cosmetics: module=" + Cosmetics.module.isActive() + " cape=" + Cosmetics.capeFor(client.player)
							+ " wings=" + (Cosmetics.wingsFor(client.player) != null));
					shot(client, "core-1-cosmetics-back");
				}
				if (ticks == 62) {
					client.options.hudHidden = false;
					client.options.perspective = 0;
					log("done");
					client.scheduleStop();
					step = 99;
				}
				break;
			default:
				break;
		}
	}

	private static LevelInfo world() {
		//? if >=1.10 || <1.8.2 {
		/*return new LevelInfo(1234L, net.minecraft.world.GameMode.CREATIVE, false, false, LevelGeneratorType.FLAT).enableCommands();
		*///?} else {
		return new LevelInfo(1234L, LevelInfo.GameMode.CREATIVE, false, false, LevelGeneratorType.FLAT).enableCommands();
		//?}
	}

	/** Keeps the player still, facing south, so the back view is the same every run. */
	private static void hold(MinecraftClient client) {
		if (client.player == null) {
			return;
		}
		client.player.updatePosition(x, y, z);
		client.player.velocityX = client.player.velocityY = client.player.velocityZ = 0;
		client.player.yaw = client.player.prevYaw = 0f;
		client.player.pitch = client.player.prevPitch = 10f;
		client.player.bodyYaw = client.player.prevBodyYaw = 0f;
		client.player.headYaw = client.player.prevHeadYaw = 0f;
	}

	private static void command(MinecraftClient client, final String cmd) {
		final MinecraftServer server = client.getServer();
		server.submit(new Runnable() {
			@Override
			public void run() {
				server.getCommandManager().execute(server, cmd);
			}
		});
	}

	/** The test cape and wings, as the launcher writes them. */
	private static void wear() {
		String json = "{\n  \"version\": 1,\n  \"player\": \"00000000000000000000000000000000\",\n"
				+ "  \"equipped\": {\"cape\": \"cape-test\", \"wings\": \"wings-test\"},\n"
				+ "  \"textures\": {\"cape-test\": \"cosmetics/cape-test.png\", \"wings-test\": \"cosmetics/wings-test.png\"}\n}\n";
		File f = CosmeticsFile.file(Platform.gameDir());
		f.getParentFile().mkdirs();
		try {
			FileOutputStream out = new FileOutputStream(f);
			try {
				out.write(json.getBytes("UTF-8"));
			} finally {
				out.close();
			}
		} catch (IOException e) {
			log("couldn't write " + f + ": " + e);
		}
	}

	private static void shot(MinecraftClient c, String name) {
		//? if >=1.9 {
		/*ScreenshotUtils.method_12154(c.runDirectory, name + ".png", c.width, c.height, c.getFramebuffer());
		*///?} else {
		ScreenshotUtils.saveScreenshot(c.runDirectory, name + ".png", c.width, c.height, c.getFramebuffer());
		//?}
	}

	private static void next() {
		step++;
		ticks = 0;
	}

	private static void log(String s) {
		SwoopCore.LOGGER.info("[core-shots] " + s);
	}
}
