package com.swoopclient.mc.core.dev;

import com.swoopclient.common.Category;
import com.swoopclient.common.Module;
import com.swoopclient.common.cosmetics.CosmeticsFile;
import com.swoopclient.mc.core.BuildFlags;
import com.swoopclient.mc.core.Integrations;
import com.swoopclient.mc.core.SwoopCore;
import com.swoopclient.mc.core.Profiles;
import com.swoopclient.mc.cosmetics.Cosmetics;
import com.swoopclient.mc.gui.SwoopSettingsScreen;
import com.swoopclient.mc.platform.Mc;
import com.swoopclient.mc.serverapi.ServerApiClient;
import net.minecraft.client.Minecraft;
import net.minecraft.client.gui.screens.TitleScreen;

import java.io.File;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;

/**
 * Dev builds only: Swoop Core on its own ({@code SWOOP_MODERN_SHOTS=core:host:port}, the full
 * mod not installed). The full mod's walks can't run here (their driver is in the full jar), so
 * Core has this one: the Right Shift panel over the title screen (Swoop's modules missing, Core's
 * there), Profiles, "Other mods" and the Cosmetics page; then on the server (best with Swoop
 * Beacon: its notice, policy and waypoints) the world with the notice toast, and the Swoop cape
 * and wings from the front and the back. Logs "SWOOP-CORE ..." lines with what it found, and
 * "SWOOP-SHOT <name>" for each capture (scripts/modern-shots.sh, as for the full mod's walks).
 * Cosmetics need the test textures in {@code <game dir>/swoop/cosmetics/}: launch with
 * SWOOP_TEST_COSMETICS (modern-shots.sh sets it; docs/cosmetics.md, "Checks").
 */
public final class CoreShots {
	private static final String RAW = System.getenv("SWOOP_MODERN_SHOTS");
	private static final boolean ON = RAW != null && RAW.startsWith("core:");
	private static int step;
	private static int wait = 60;
	private static String pending;
	private static int pendingTicks;

	private CoreShots() {
	}

	public static void tick(Minecraft client) {
		if (!ON) {
			return;
		}
		client.options.pauseOnLostFocus = false;
		if (pending != null) {
			if (!acked(pending) && ++pendingTicks < 600) {
				return;
			}
			pending = null;
		}
		if (Mc.screen() instanceof net.minecraft.client.gui.screens.DisconnectedScreen) {
			log("disconnected");
			SwoopCore.LOG.info("SWOOP-SHOT done (disconnected)");
			client.stop();
			return;
		}
		if (wait > 0) {
			wait--;
			return;
		}
		if (step == 0 && (Mc.loading() || !(Mc.screen() instanceof TitleScreen))) {
			return;
		}
		switch (step) {
			case 0: {
				StringBuilder ids = new StringBuilder();
				for (Module m : SwoopCore.MODULES.all()) {
					ids.append(m.id()).append(' ');
				}
				log("features={} modules=[{}] cosmetics={}", SwoopCore.features(), ids.toString().trim(),
						BuildFlags.COSMETICS && Cosmetics.module != null);
				log("other mods: {}", Integrations.NOTE.description());
				boolean used = SwoopCore.menuKey(); // Right Shift over the title screen
				log("menuKey on title used={} screen={}", used, Mc.screen());
				next(20);
				break;
			}
			case 1:
				shot("core-panel", 10);
				break;
			case 2:
				panel().debugSection(SwoopSettingsScreen.Section.PROFILES);
				log("profiles file {} count {}", Profiles.file(), Profiles.store().all().size());
				next(20);
				break;
			case 3:
				shot("core-profiles", 10);
				break;
			case 4:
				panel().debugSection(SwoopSettingsScreen.Section.MODS);
				panel().debugTab(Category.QOL);
				next(20);
				break;
			case 5:
				shot("core-qol", 10);
				break;
			case 6:
			case 7:
				next(0);
				break;
			case 8:
				if (Cosmetics.module != null) {
					panel().debugOpen(Cosmetics.module);
				}
				next(20);
				break;
			case 9:
				shot("core-cosmetics-page", 10);
				break;
			case 10:
				wear(client);
				join(client, RAW.substring(RAW.indexOf(':') + 1));
				next(0);
				break;
			case 11:
				if (client.player == null || pendingTicks++ < 60) {
					return; // in the world for 3 s: the server's notice and policy have arrived
				}
				pendingTicks = 0;
				Mc.setScreen(null);
				StringBuilder blocked = new StringBuilder();
				for (Module m : SwoopCore.MODULES.all()) {
					if (m.isBlockedByServer()) {
						blocked.append(m.id()).append(' ');
					}
				}
				log("api blocked=[{}] waypoints={} profile={}", blocked.toString().trim(), ServerApiClient.waypoints().all().size(),
						Profiles.cached().active() == null ? "none" : Profiles.cached().active().name());
				Mc.command("time set 6000");
				Mc.command("weather clear");
				next(10);
				break;
			case 12:
				shot("core-world", 20);
				break;
			case 13:
			case 14:
				next(0);
				break;
			case 15:
				camera(client, 2); // third person, facing the player: the wings and the cape's edge
				next(40);
				break;
			case 16:
				log("cosmetics cape={} wings={}", Cosmetics.capeFor(client.player),
						Cosmetics.module != null && Cosmetics.wingsFor(client.player.getId()) != null);
				shot("core-cosmetics-front", 10);
				break;
			case 17:
				camera(client, 1);
				next(40);
				break;
			case 18:
				shot("core-cosmetics-back", 10);
				break;
			default:
				camera(client, 0);
				SwoopCore.LOG.info("SWOOP-SHOT done");
				client.stop();
				break;
		}
	}

	private static SwoopSettingsScreen panel() {
		if (!(Mc.screen() instanceof SwoopSettingsScreen)) {
			Mc.setScreen(new SwoopSettingsScreen(new TitleScreen()));
		}
		return (SwoopSettingsScreen) Mc.screen();
	}

	private static void log(String format, Object... args) {
		SwoopCore.LOG.info("SWOOP-CORE " + format, args);
	}

	private static void next(int ticks) {
		step++;
		wait = ticks;
	}

	private static void shot(String name, int nextWaitTicks) {
		SwoopCore.LOG.info("SWOOP-SHOT {}", name);
		step++;
		pending = name;
		pendingTicks = 0;
		wait = nextWaitTicks;
	}

	/** modern-shots.sh writes the shot's name to swoop-shots.ack in the game folder once captured. */
	private static boolean acked(String name) {
		try {
			File f = new File(Mc.client().gameDirectory, "swoop-shots.ack");
			return f.isFile() && new String(Files.readAllBytes(f.toPath()), StandardCharsets.UTF_8).trim().equals(name);
		} catch (Exception e) {
			return false;
		}
	}

	/** Both test cosmetics, as the launcher would write them. */
	private static void wear(Minecraft client) {
		String json = "{\n  \"version\": 1,\n  \"player\": \"00000000000000000000000000000000\",\n"
				+ "  \"equipped\": {\"cape\": \"cape-test\", \"wings\": \"wings-test\"},\n"
				+ "  \"textures\": {\"cape-test\": \"cosmetics/cape-test.png\", \"wings-test\": \"cosmetics/wings-test.png\"}\n}\n";
		File f = CosmeticsFile.file(client.gameDirectory);
		try {
			f.getParentFile().mkdirs();
			Files.write(f.toPath(), json.getBytes(StandardCharsets.UTF_8));
		} catch (Exception e) {
			log("couldn't write {}: {}", f, e.toString());
		}
	}

	private static void join(Minecraft client, String address) {
		Mc.connect(address);
	}

	/** Camera view: 0 first person, 1 third person behind, 2 third person in front (F5 order). */
	private static void camera(Minecraft client, int view) {
		//? if >=1.16 {
		client.options.setCameraType(net.minecraft.client.CameraType.values()[view]);
		//?} else {
		/*client.options.thirdPersonView = view;
		*///?}
	}
}
