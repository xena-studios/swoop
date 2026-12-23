package com.swoopclient.mc.dev;

import com.swoopclient.common.cosmetics.CosmeticsFile;
import com.swoopclient.common.cosmetics.WingFlap;
import com.swoopclient.mc.SwoopMod;
import com.swoopclient.mc.core.Platform;
import com.swoopclient.mc.menus.SwoopTitleScreen;
import com.swoopclient.mc.cosmetics.Cosmetics;
import net.minecraft.client.MinecraftClient;
import net.minecraft.client.gui.screen.TitleScreen;
import net.minecraft.client.option.KeyBinding;
//? if >=1.8 {
import net.minecraft.client.render.entity.PlayerModelPart;
//?}
import net.minecraft.entity.player.ClientPlayerEntity;
import net.minecraft.world.level.LevelGeneratorType;
import net.minecraft.world.level.LevelInfo;

import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.util.Locale;

/**
 * Dev only ({@code SWOOP_COSMETICS_SHOTS=1}): Swoop cosmetics on your own player in third person,
 * from the back and the side, with the cape only, wings only, both, sneaking, sprinting and
 * flying, and with the settings and the Cape skin part turned off. Expects the test textures in
 * {@code <game dir>/swoop/cosmetics/} (the launcher writes them there from
 * mods/swoop-common/src/test/resources/cosmetics when started with SWOOP_TEST_COSMETICS) and
 * writes cosmetics.json itself between shots,
 * the way the launcher would, so the reload path is what's tested. Opens a flat test world and
 * drives the player itself (key states through {@link KeyBinding#setKeyPressed}); no OS input.
 * Logs "[cosmetics] ..." lines and saves screenshots/cosmetics-*.png.
 */
public final class CosmeticsDevShots {
	private CosmeticsDevShots() {
	}

	private static final boolean ON = "1".equals(System.getenv("SWOOP_COSMETICS_SHOTS"));
	/** Ticks between steps: more than a second, so the file watch picks a change up. */
	private static final int STEP = 30;

	private static int step = 0;
	private static int ticks = 0;
	private static int shot = 0;
	private static double spawnX, spawnY, spawnZ;
	/** The pose the current shot holds: camera yaw, body yaw, height above the ground. */
	private static float cameraYaw, bodyYaw;
	private static double lift;
	private static boolean sneak, sprint, fly;
	private static float flapMin, flapMax;

	/** Each shot: name, what's worn, side view, then sneak / sprint / fly. */
	private static final Object[][] SHOTS = {
			{"cape-back", "cape", false, ""},
			{"cape-side", "cape", true, ""},
			{"wings-back", "wings", false, ""},
			{"wings-side", "wings", true, ""},
			{"both-back", "both", false, ""},
			{"both-side", "both", true, ""},
			{"sneak-back", "both", false, "sneak"},
			{"sneak-side", "both", true, "sneak"},
			{"sprint-back", "both", false, "sprint"},
			{"sprint-side", "both", true, "sprint"},
			{"fly-side", "both", true, "fly"},
			{"fly-hidden", "both", true, "fly-hidden"},
			{"capepart-off", "both", true, "capepart-off"},
			//? if >=1.9 {
			/*{"elytra-back", "both", false, "elytra"},
			*///?}
			{"cosmetics-off", "both", true, "off"},
	};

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
				if ((client.currentScreen instanceof TitleScreen || client.currentScreen instanceof SwoopTitleScreen) && ticks > 40) {
					client.options.pauseOnLostFocus = false;
					client.options.viewDistance = 4;
					client.getCurrentSave().deleteLevel("SwoopCosmetics");
					LevelInfo info = Shots.world(4343L, false, false, LevelGeneratorType.FLAT).enableCommands();
					client.startIntegratedServer("SwoopCosmetics", "Swoop cosmetics", info);
					next();
				}
				break;
			case 1:
				if (client.player != null && client.world != null && client.getServer() != null && ticks > 60) {
					String name = client.player.getGameProfile().getName();
					for (String c : new String[] {"gamerule doDaylightCycle false", "gamerule doMobSpawning false",
							"gamerule sendCommandFeedback false", "time set 6000", "weather clear 100000",
							"achievement give achievement.openInventory " + name}) {
						SkinsDevShots.command(client, c);
					}
					next();
				}
				break;
			case 2:
				if (ticks > 60) {
					ClientPlayerEntity p = client.player;
					spawnX = p.x;
					spawnY = p.y;
					spawnZ = p.z;
					client.options.hudHidden = true;
					client.options.perspective = 1; // third person, from behind
					log("module=" + Cosmetics.module.isActive() + " show=" + Cosmetics.show.isOn());
					next();
				}
				break;
			case 3:
				walk(client);
				break;
			default:
				break;
		}
		if (step == 3) {
			hold(client);
		}
	}

	/** One shot every {@link #STEP} ticks: set it up, wait, save it, put things back. */
	private static void walk(MinecraftClient client) {
		if (shot >= SHOTS.length) {
			release(client);
			client.options.perspective = 0;
			client.options.hudHidden = false;
			log("done");
			client.scheduleStop();
			step = 99;
			return;
		}
		Object[] s = SHOTS[shot];
		String name = (String) s[0];
		String mode = (String) s[3];
		int t = ticks % (STEP * 2);
		if (t == 1) {
			wear(client, (String) s[1]);
			cameraYaw = 0f;
			bodyYaw = (Boolean) s[2] ? 90f : 0f;
			sneak = mode.equals("sneak");
			sprint = mode.equals("sprint");
			fly = mode.startsWith("fly");
			lift = fly ? 2.0 : 0.0;
			Cosmetics.wingsWhileFlying.set(!mode.equals("fly-hidden"));
			Cosmetics.show.set(!mode.equals("off"));
			//? if >=1.8 {
			client.options.setPlayerModelPart(PlayerModelPart.CAPE, !mode.equals("capepart-off"));
			// 1.9+: an elytra hides the wings and wears the cape's texture.
			String who = client.player.getGameProfile().getName();
			SkinsDevShots.command(client, "replaceitem entity " + who + " slot.armor.chest "
					+ (mode.equals("elytra") ? "minecraft:elytra" : "minecraft:air"));
			//?}
			flapMin = Float.MAX_VALUE;
			flapMax = -Float.MAX_VALUE;
		}
		if (t > STEP && t < STEP * 2 - 2) {
			sampleFlap();
		}
		if (t == STEP * 2 - 2) {
			Cosmetics.Wings w = Cosmetics.wingsFor(client.player);
			log(String.format(Locale.ROOT, "%s: cape=%s wings=%s sneaking=%s sprinting=%s flying=%s capePart=%s beat %s over %d ticks, sweep %s",
					name, Cosmetics.capeFor(client.player), w != null, client.player.isSneaking(), client.player.isSprinting(),
					//? if <1.8 {
					/*client.player.abilities.flying, true,
					*///?} else {
					client.player.abilities.flying, client.player.isPartVisible(PlayerModelPart.CAPE),
					//?}
					flapMin > flapMax ? "-" : String.format(Locale.ROOT, "%.1f..%.1f deg", flapMin, flapMax), STEP - 3,
					w == null ? "-" : String.format(Locale.ROOT, "%.0f deg", w.flap.sweep())));
			SkinsDevShots.shot(client, "cosmetics-" + String.format(Locale.ROOT, "%02d", shot + 1) + "-" + name);
		}
		if (t == STEP * 2 - 1) {
			release(client);
			shot++;
		}
	}

	private static void sampleFlap() {
		Cosmetics.Wings w = Cosmetics.wingsFor(MinecraftClient.getInstance().player);
		if (w == null) {
			return;
		}
		WingFlap f = w.flap;
		flapMin = Math.min(flapMin, f.lift());
		flapMax = Math.max(flapMax, f.lift());
	}

	/** Keeps the player in place and in pose; keys for sneaking and sprinting stay held. */
	private static void hold(MinecraftClient client) {
		ClientPlayerEntity p = client.player;
		if (p == null) {
			return;
		}
		key(client.options.sneakKey, sneak);
		key(client.options.forwardKey, sprint);
		key(client.options.sprintKey, sprint);
		if (sprint) {
			p.setSprinting(true);
		}
		if (fly) {
			p.abilities.flying = true;
		}
		double y = spawnY + lift;
		p.updatePosition(spawnX, y, spawnZ);
		p.prevX = p.prevTickX = spawnX;
		p.prevY = p.prevTickY = y;
		p.prevZ = p.prevTickZ = spawnZ;
		p.velocityX = p.velocityY = p.velocityZ = 0;
		p.yaw = p.prevYaw = cameraYaw;
		p.pitch = p.prevPitch = 10f;
		p.bodyYaw = p.prevBodyYaw = bodyYaw;
		p.headYaw = p.prevHeadYaw = bodyYaw;
	}

	private static void release(MinecraftClient client) {
		sneak = false;
		sprint = false;
		fly = false;
		key(client.options.sneakKey, false);
		key(client.options.forwardKey, false);
		key(client.options.sprintKey, false);
		if (client.player != null) {
			client.player.setSprinting(false);
			client.player.abilities.flying = false;
		}
	}

	private static void key(KeyBinding k, boolean down) {
		KeyBinding.setKeyPressed(k.getCode(), down);
	}

	/** Writes cosmetics.json as the launcher would: "cape", "wings" or "both" equipped. */
	static void wear(MinecraftClient client, String what) {
		boolean cape = what.equals("cape") || what.equals("both");
		boolean wings = what.equals("wings") || what.equals("both");
		StringBuilder equipped = new StringBuilder();
		if (cape) {
			equipped.append("\"cape\": \"cape-test\"");
		}
		if (wings) {
			equipped.append(cape ? ", " : "").append("\"wings\": \"wings-test\"");
		}
		String json = "{\n  \"version\": 1,\n  \"player\": \"00000000000000000000000000000000\",\n  \"equipped\": {" + equipped
				+ "},\n  \"textures\": {\"cape-test\": \"cosmetics/cape-test.png\", \"wings-test\": \"cosmetics/wings-test.png\"}\n}\n";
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

	private static void next() {
		step++;
		ticks = 0;
	}

	private static void log(String s) {
		SwoopMod.LOGGER.info("[cosmetics] " + s);
	}
}
