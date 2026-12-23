package com.swoopclient.mc.dev;

import com.swoopclient.common.cosmetics.CosmeticsFile;
import com.swoopclient.common.menus.MenuItem;
import com.swoopclient.mc.core.SwoopCore;
import com.swoopclient.mc.menus.Shortcuts;
import com.swoopclient.mc.platform.Mc;
import com.swoopclient.mc.cosmetics.Cosmetics;
import net.minecraft.client.Minecraft;
import net.minecraft.client.gui.screens.TitleScreen;

import java.io.File;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.util.Locale;

/**
 * Dev builds only ({@code SWOOP_MODERN_SHOTS=cosmetics:host:port}, opped, on a node with
 * {@code BuildFlags.COSMETICS}): Swoop cosmetics on your own player in third person, from the back
 * and the side: cape only, wings only, both, sneaking, sprinting, flying, flying with wings turned
 * off, the Cape skin part off, an elytra on, and "Show my cosmetics" off. On a server whose Swoop
 * Beacon turns {@code cosmetics} off, one shot instead: both equipped, nothing drawn. Expects the test textures
 * in {@code <game dir>/swoop/cosmetics/} (the launcher writes them there from
 * mods/swoop-common/src/test/resources/cosmetics when started with SWOOP_TEST_COSMETICS)
 * and writes cosmetics.json itself between shots, as the launcher would, so the reload path is what's
 * tested. Holds the player in place and in pose; sneaking and sprinting go through the key mappings'
 * state ({@code setDown}), never OS input. Logs "SWOOP-COSMETICS ..." per shot.
 */
final class CosmeticsShots {
	/** Ticks per shot: the file watch looks once a second, then the pose settles. */
	private static final int STEP = 50;
	/** Each shot: name, what's worn, side view, then sneak / sprint / fly / fly-hidden / capepart-off / elytra / off. */
	private static final String[][] SHOTS = {
			{"cape-back", "cape", "back", ""},
			{"cape-side", "cape", "side", ""},
			{"wings-back", "wings", "back", ""},
			{"wings-side", "wings", "side", ""},
			{"both-back", "both", "back", ""},
			{"both-side", "both", "side", ""},
			{"sneak-back", "both", "back", "sneak"},
			{"sneak-side", "both", "side", "sneak"},
			{"sprint-back", "both", "back", "sprint"},
			{"sprint-side", "both", "side", "sprint"},
			{"fly-side", "both", "side", "fly"},
			{"fly-hidden", "both", "side", "fly-hidden"},
			{"capepart-off", "both", "side", "capepart-off"},
			{"elytra", "both", "back", "elytra"},
			{"cosmetics-off", "both", "side", "off"},
	};

	/** When the server turned cosmetics off (Swoop Beacon policy), one shot with both worn shows nothing is drawn. */
	private static final String[][] SERVER_OFF = {{"server-off", "both", "back", ""}};

	private final String server;
	private String[][] shots = SHOTS;
	private int step;
	private int sub;
	private int shot;
	private double x, y, z;
	private float bodyYaw;
	private double lift;
	private boolean sneak, sprint, fly;
	private float flapMin, flapMax;

	CosmeticsShots(String server) {
		this.server = server;
	}

	String tick(Minecraft client) {
		switch (step) {
			case 0:
				Shortcuts.run(new TitleScreen(), new MenuItem("dev", MenuItem.Kind.JOIN_SERVER, server, "Dev", false, false, "server"));
				step++;
				return "";
			case 1:
				if (client.player == null || sub++ < 80) {
					if (client.player != null && sub > 60 && Mc.screen() != null) {
						Mc.setScreen(null);
					}
					return "";
				}
				sub = 0;
				step++;
				Mc.command("gamerule send_command_feedback false");
				Mc.command("gamerule sendCommandFeedback false"); // before 26.x
				Mc.command("time set 6000");
				Mc.command("weather clear");
				Mc.command("gamemode creative");
				Mc.command("kill @e[type=!player]");
				chest("air");
				Mc.command("tp @s 0 " + DevShots.GROUND + " 0");
				SwoopCore.LOG.info("SWOOP-COSMETICS module={} blocked={} show={}", Cosmetics.module != null && Cosmetics.module.isActive(),
						Cosmetics.module != null && Cosmetics.module.isBlockedByServer(), Cosmetics.show != null && Cosmetics.show.isOn());
				return "";
			case 2:
				if (sub++ < 40) {
					return "";
				}
				x = Mc.x(client.player);
				y = Mc.y(client.player);
				z = Mc.z(client.player);
				DevShots.camera(client, 1);
				Mc.setHudHidden(true);
				DevShots.during = () -> hold(client);
				if (Cosmetics.module.isBlockedByServer()) {
					shots = SERVER_OFF;
				}
				sub = 0;
				step++;
				return "";
			case 3:
				return walk(client);
			default:
				DevShots.during = null;
				release(client);
				Mc.setHudHidden(false);
				DevShots.camera(client, 0);
				return null;
		}
	}

	private String walk(Minecraft client) {
		if (shot >= shots.length) {
			step = 99;
			return "";
		}
		String[] s = shots[shot];
		String mode = s[3];
		int t = sub++;
		if (t == 0) {
			release(client); // the last shot's pose, held until it was captured
			wear(client, s[1]);
			bodyYaw = s[2].equals("side") ? 90f : 0f;
			sneak = mode.equals("sneak");
			sprint = mode.equals("sprint");
			fly = mode.startsWith("fly");
			lift = fly ? 2.0 : 0.0;
			Cosmetics.wingsWhileFlying.set(!mode.equals("fly-hidden"));
			Cosmetics.show.set(!mode.equals("off"));
			//? if >=1.21.2 || <1.17 {
			client.options.setModelPart(net.minecraft.world.entity.player.PlayerModelPart.CAPE, !mode.equals("capepart-off"));
			//?} else {
			/*client.options.toggleModelPart(net.minecraft.world.entity.player.PlayerModelPart.CAPE, !mode.equals("capepart-off"));
			*///?}
			client.options.broadcastOptions();
			chest(mode.equals("elytra") ? "elytra" : "air");
			flapMin = Float.MAX_VALUE;
			flapMax = -Float.MAX_VALUE;
			return "";
		}
		if (t > 10 && t < STEP) {
			sample(client);
		}
		if (t == STEP) {
			Cosmetics.Wings w = Cosmetics.wingsFor(client.player.getId());
			SwoopCore.LOG.info(String.format(Locale.ROOT,
					"SWOOP-COSMETICS %s: cape=%s wings=%s crouching=%s sprinting=%s flying=%s capePart=%s beat %s over %d ticks, sweep %s",
					s[0], Cosmetics.capeFor(client.player), w != null, crouching(client.player), client.player.isSprinting(),
					abilities(client.player).flying,
					client.player.isModelPartShown(net.minecraft.world.entity.player.PlayerModelPart.CAPE),
					flapMin > flapMax ? "-" : String.format(Locale.ROOT, "%.1f..%.1f deg", flapMin, flapMax), STEP - 11,
					w == null ? "-" : String.format(Locale.ROOT, "%.0f deg", w.flap.sweep())));
			sub = 0;
			shot++;
			return "cosmetics-" + String.format(Locale.ROOT, "%02d", shot) + "-" + s[0];
		}
		return "";
	}

	private void sample(Minecraft client) {
		Cosmetics.Wings w = Cosmetics.wingsFor(client.player.getId());
		if (w == null) {
			return;
		}
		float v = w.flap.lift();
		flapMin = Math.min(flapMin, v);
		flapMax = Math.max(flapMax, v);
	}

	// Keeps the player in place and in pose; the keys for sneaking and sprinting stay down. Runs every
	// tick (DevShots.during), also while a shot waits to be captured.
	private void hold(Minecraft client) {
		net.minecraft.client.player.LocalPlayer p = client.player;
		if (p == null) {
			return;
		}
		down(sneakKey(client), sneak);
		down(client.options.keyUp, sprint);
		down(client.options.keySprint, sprint);
		if (sprint) {
			p.setSprinting(true);
		}
		if (fly) {
			abilities(p).flying = true;
		}
		double py = y + lift;
		p.setPos(x, py, z);
		p.xo = p.xOld = x;
		p.yo = p.yOld = py;
		p.zo = p.zOld = z;
		//? if >=1.14 {
		p.setDeltaMovement(0, 0, 0);
		//?} else {
		/*p.velocityX = p.velocityY = p.velocityZ = 0;
		*///?}
		Mc.setRotation(p, 0f, 10f);
		p.yRotO = 0f;
		p.xRotO = 10f;
		p.yBodyRot = p.yBodyRotO = bodyYaw;
		p.yHeadRot = p.yHeadRotO = bodyYaw;
	}

	private void release(Minecraft client) {
		sneak = false;
		sprint = false;
		fly = false;
		down(sneakKey(client), false);
		down(client.options.keyUp, false);
		down(client.options.keySprint, false);
		if (client.player != null) {
			client.player.setSprinting(false);
			abilities(client.player).flying = false;
		}
	}

	// Writes cosmetics.json as the launcher would: "cape", "wings" or "both" equipped.
	private static void wear(Minecraft client, String what) {
		boolean cape = what.equals("cape") || what.equals("both");
		boolean wings = what.equals("wings") || what.equals("both");
		String equipped = (cape ? "\"cape\": \"cape-test\"" : "") + (cape && wings ? ", " : "") + (wings ? "\"wings\": \"wings-test\"" : "");
		String json = "{\n  \"version\": 1,\n  \"player\": \"00000000000000000000000000000000\",\n  \"equipped\": {" + equipped
				+ "},\n  \"textures\": {\"cape-test\": \"cosmetics/cape-test.png\", \"wings-test\": \"cosmetics/wings-test.png\"}\n}\n";
		File f = CosmeticsFile.file(client.gameDirectory);
		try {
			f.getParentFile().mkdirs();
			Files.write(f.toPath(), json.getBytes(StandardCharsets.UTF_8));
		} catch (Exception e) {
			SwoopCore.LOG.info("SWOOP-COSMETICS couldn't write {}: {}", f, e.toString());
		}
	}

	private static net.minecraft.client.KeyMapping sneakKey(Minecraft client) {
		//? if >=1.15 {
		return client.options.keyShift;
		//?} else {
		/*return client.options.keySneak;
		*///?}
	}

	private static void down(net.minecraft.client.KeyMapping key, boolean down) {
		//? if >=1.15 {
		key.setDown(down);
		//?} else {
		/*net.minecraft.client.KeyMapping.set(key.getDefaultKey(), down); // the test game keeps the default keys
		*///?}
	}

	private static boolean crouching(net.minecraft.world.entity.player.Player p) {
		//? if >=1.15 {
		return p.isCrouching();
		//?} else if >=1.14 {
		/*return p.isVisuallySneaking();
		*///?} else {
		/*return p.isSneaking();
		*///?}
	}

	private static net.minecraft.world.entity.player.Abilities abilities(net.minecraft.world.entity.player.Player p) {
		//? if >=1.17 {
		return p.getAbilities();
		//?} else {
		/*return p.abilities;
		*///?}
	}

	/** Puts an item in the chest slot (the command changed in 1.17). */
	private static void chest(String item) {
		//? if >=1.17 {
		Mc.command("item replace entity @s armor.chest with " + item);
		//?} else {
		/*Mc.command("replaceitem entity @s armor.chest " + item);
		*///?}
	}
}
