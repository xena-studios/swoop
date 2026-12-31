package com.swoopclient.mc.dev;

import com.swoopclient.common.Module;
import com.swoopclient.mc.core.SwoopCore;
import com.swoopclient.mc.menus.Shortcuts;
import com.swoopclient.mc.platform.Mc;
import com.swoopclient.mc.platform.Opts;
import com.swoopclient.mc.tweaks.Tweaks;
import com.swoopclient.common.menus.MenuItem;
import net.minecraft.client.Minecraft;
import net.minecraft.client.gui.screens.TitleScreen;
import net.minecraft.world.entity.Entity;

/**
 * Dev builds only ({@code SWOOP_MODERN_SHOTS=tweaks:host:port}, the player opped on that
 * server): joins, then shows each tweak off and on, setting the scene with server commands sent
 * from the game. Logs "SWOOP-TWEAKS ..." facts for the checks that aren't visual.
 */
final class TweaksShots {
	/** Hurts the test golem (the damage command is 1.19.4+; before, a weak harming effect). */
	//? if >=1.19.4 {
	private static final String HURT_GOLEM = "damage @e[type=iron_golem,limit=1] 1";
	//?} else {
	/*private static final String HURT_GOLEM = "effect give @e[type=iron_golem,limit=1] instant_damage 1 0 true";
	*///?}

	private final String server;
	private int step;
	private int sub;
	/** Runs every tick while a shot waits to be captured (keeps a hurt flash or particles going). */
	Runnable during;

	TweaksShots(String server) {
		this.server = server;
	}

	private static void cmd(Minecraft client, String c) {
		Mc.command(c);
	}

	private static void look(Minecraft client, float yaw, float pitch) {
		Mc.setRotation(client.player, yaw, pitch);
		client.player.yRotO = yaw;
		client.player.xRotO = pitch;
	}

	private static Entity golem(Minecraft client) {
		for (Entity e : Mc.entities()) {
			if (e.getType().getDescriptionId().endsWith("iron_golem")) {
				return e;
			}
		}
		return null;
	}

	private static void numbers(boolean on) {
		for (String id : new String[] {"lowfps", "frametime", "tps"}) {
			set(SwoopCore.MODULES.get(id), on);
		}
	}

	private static void set(Module m, boolean on) {
		m.setUserEnabled(on);
	}

	String tick(Minecraft client) {
		during = null;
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
				cmd(client, "gamerule sendCommandFeedback false");
				cmd(client, "gamerule send_command_feedback false");
				cmd(client, "gamemode creative");
				cmd(client, "time set 18000");
				cmd(client, "weather clear");
				cmd(client, "kill @e[type=!player]");
				// The test servers' spawn can be far from 0, 0: keep the spot loaded for fill and summon.
				cmd(client, "forceload add -16 -16 16 16");
				cmd(client, "tp @s 0 " + DevShots.GROUND + " 0 0 0");
				cmd(client, "fill -3 " + (DevShots.GROUND - 1) + " -3 3 " + (DevShots.GROUND - 1) + " 8 stone");
				cmd(client, "fill -3 " + DevShots.GROUND + " -3 3 " + (DevShots.GROUND + 3) + " 8 air");
				cmd(client, "summon iron_golem 0 " + DevShots.GROUND + " 4 {NoAI:1b}");
				//? if >=1.17 {
				cmd(client, "item replace entity @s weapon.mainhand with diamond_sword");
				//?} else {
				/*cmd(client, "replaceitem entity @s weapon.mainhand diamond_sword");
				*///?}
				for (Module m : new Module[] {Tweaks.crosshair, Tweaks.fullbright, Tweaks.hitboxes, Tweaks.itemModel, Tweaks.hitColor,
						Tweaks.particles, Tweaks.lowFire, Tweaks.clearWater, Tweaks.noFog, Tweaks.zoom, Tweaks.toggleSprint}) {
					set(m, false);
				}
				return "";
			case 2:
				if (sub++ < 40) {
					look(client, 0, 10);
					return "";
				}
				sub = 0;
				step++;
				return "tweaks-off";
			case 3:
				Tweaks.crossStyle.set("circle");
				Tweaks.crossColor.set(0xFFF5A524);
				set(Tweaks.crosshair, true);
				set(Tweaks.fullbright, true);
				set(Tweaks.hitboxes, true);
				Tweaks.itemScale.set(60.0);
				Tweaks.itemX.set(40.0);
				set(Tweaks.itemModel, true);
				SwoopCore.saveConfig();
				step = 20;
				return "tweaks-on";
			case 20: // the hitboxes' other parts, and the elements with the debug numbers
				Tweaks.hbEyes.set(true);
				Tweaks.hbLook.set(false);
				numbers(true);
				sub = 0;
				step++;
				return "";
			case 21:
				if (sub++ < 160) {
					return ""; // a few seconds of server time for the TPS
				}
				step++;
				return "hitbox-eyes";
			case 22:
				Tweaks.hbEyes.set(false);
				Tweaks.hbLook.set(true);
				numbers(false);
				step = 4;
				return "";
			case 4:
				Tweaks.devForceZoom = true;
				set(Tweaks.zoom, true);
				step++;
				return "zoom";
			case 5: { // hit colour: keep hurting the golem while the shot is taken
				Tweaks.devForceZoom = false;
				Tweaks.hitColorValue.set(0x8000A0FF);
				set(Tweaks.hitColor, true);
				during = () -> {
					if (client.player.tickCount % 4 == 0) {
						cmd(client, HURT_GOLEM);
					}
				};
				step++;
				return "hitcolour";
			}
			case 6: { // particles: crits x5 on every hit
				Tweaks.critMultiplier.set(5.0);
				Tweaks.alwaysCrits.set(true);
				set(Tweaks.particles, true);
				during = () -> {
					Entity g = golem(client);
					if (g != null && client.player.tickCount % 3 == 0) {
						client.gameMode.attack(client.player, g);
					}
				};
				step++;
				return "particles";
			}
			case 7: // fire, vanilla then low
				cmd(client, "gamemode survival");
				cmd(client, "effect give @s fire_resistance 120 0 true");
				cmd(client, "effect give @s resistance 120 4 true");
				cmd(client, "setblock 0 " + DevShots.GROUND + " 0 fire");
				step++;
				during = () -> {
					if (client.player.tickCount % 10 == 0) {
						cmd(client, "execute unless block 0 " + DevShots.GROUND + " 0 fire run setblock 0 " + DevShots.GROUND + " 0 fire");
					}
				};
				return "fire-vanilla";
			case 8:
				set(Tweaks.lowFire, true);
				look(client, 0, 10);
				during = () -> {
					if (client.player.tickCount % 10 == 0) {
						cmd(client, "execute unless block 0 " + DevShots.GROUND + " 0 fire run setblock 0 " + DevShots.GROUND + " 0 fire");
					}
				};
				step++;
				return "fire-low";
			case 9: // under water, vanilla then clear
				cmd(client, "setblock 0 " + DevShots.GROUND + " 0 air");
				cmd(client, "gamemode creative");
				cmd(client, "kill @e[type=iron_golem]");
				cmd(client, "fill -3 " + DevShots.GROUND + " -3 3 " + (DevShots.GROUND + 4) + " 8 water");
				cmd(client, "tp @s 0 " + (DevShots.GROUND + 1) + " 2 0 0");
				step++;
				return "water-vanilla";
			case 10:
				set(Tweaks.clearWater, true);
				step++;
				return "water-clear";
			case 11: // distance fog, vanilla then none
				cmd(client, "fill -3 " + DevShots.GROUND + " -3 3 " + (DevShots.GROUND + 4) + " 8 air");
				cmd(client, "time set 6000");
				set(Tweaks.fullbright, false);
				Opts.setRenderDistance(2);
				look(client, 0, -5);
				step++;
				sub = 0;
				return "";
			case 12:
				if (sub++ < 60) {
					return "";
				}
				step++;
				return "fog-vanilla";
			case 13:
				set(Tweaks.noFog, true);
				step++;
				return "fog-none";
			case 14: // toggle sprint drives vanilla's toggle
				set(Tweaks.toggleSprint, true);
				step++;
				sub = 0;
				return "";
			case 15:
				if (sub++ < 3) {
					return "";
				}
				SwoopCore.LOG.info("SWOOP-TWEAKS togglesprint swoop={} vanillaSprint={} vanillaSneak={}", Tweaks.toggleSprint.isActive(),
						Opts.toggleSprint(), Opts.toggleCrouch());
				//? if >=1.15 {
				client.options.keySprint.setDown(true);
				//?} else {
				/*net.minecraft.client.KeyMapping.click(client.options.keySprint.getDefaultKey()); // a tap: Swoop holds Sprint
				*///?}
				step++;
				return "sprint-status";
			default:
				SwoopCore.LOG.info("SWOOP-TWEAKS sprint status: {}", Tweaks.status(client));
				//? if >=1.15 {
				client.options.keySprint.setDown(false);
				//?} else {
				/*net.minecraft.client.KeyMapping.click(client.options.keySprint.getDefaultKey()); // a second tap lets go
				*///?}
				for (Module m : new Module[] {Tweaks.crosshair, Tweaks.fullbright, Tweaks.hitboxes, Tweaks.itemModel, Tweaks.hitColor,
						Tweaks.particles, Tweaks.lowFire, Tweaks.clearWater, Tweaks.noFog, Tweaks.zoom, Tweaks.toggleSprint}) {
					set(m, false);
				}
				Opts.setRenderDistance(12);
				SwoopCore.saveConfig();
				return null;
		}
	}
}
