package com.swoopclient.mc.dev;

import com.swoopclient.common.menus.MenuItem;
import com.swoopclient.mc.core.SwoopCore;
import com.swoopclient.mc.debug.BetterF3;
import com.swoopclient.mc.menus.Shortcuts;
import com.swoopclient.mc.platform.Mc;
import com.swoopclient.mc.platform.Opts;
import com.swoopclient.mc.tweaks.HitColour;
import com.swoopclient.mc.tweaks.Tweaks;
import net.minecraft.client.Minecraft;
import net.minecraft.client.gui.screens.TitleScreen;

/**
 * Dev builds only ({@code SWOOP_MODERN_SHOTS=polish:host:port}, player opped): rechecks that
 * earlier walks left open. No Fog from high above a flat world at render distance 2 (the fog
 * wall is then close, so the difference is plain), the hit colour on a golem hurt every other
 * tick, and Better F3 with whatever other mods add to F3 (Embeddium on Forge). Logs
 * "SWOOP-POLISH ..." lines.
 */
final class PolishShots {
	/** Hurts the test golem (the damage command is 1.19.4+; before, a weak harming effect). */
	//? if >=1.19.4 {
	private static final String HURT_GOLEM = "damage @e[type=iron_golem,limit=1] 1";
	//?} else {
	/*private static final String HURT_GOLEM = "effect give @e[type=iron_golem,limit=1] instant_damage 1 0 true";
	*///?}

	private final String server;
	private int step;
	private int sub;

	PolishShots(String server) {
		this.server = server;
	}

	private static void cmd(Minecraft client, String c) {
		Mc.command(c);
	}

	private static void look(Minecraft client, float yaw, float pitch) {
		Mc.setRotation(client.player, yaw, pitch);
	}

	private static void f3(Minecraft client, boolean on) {
		//? if >=1.21.9 {
		//? if >=1.21.11 {
		if (client.debugEntries.isOverlayVisible() != on) {
		//?} else {
		/*if (client.debugEntries.isF3Visible() != on) {
		*///?}
			//? if >=1.21.11 {
			client.debugEntries.toggleDebugOverlay();
			//?} else {
			/*client.debugEntries.toggleF3Visible();
			*///?}
		}
		//?} else if >=1.20.2 {
		/*if (client.getDebugOverlay().showDebugScreen() != on) {
			client.getDebugOverlay().toggleOverlay();
		}
		*///?} else {
		/*client.options.renderDebug = on;
		*///?}
	}

	/** "" to go on after a few ticks, "." on the next tick, a shot name to capture, null when done. */
	String tick(Minecraft client) {
		switch (step++) {
			case 0:
				Shortcuts.run(new TitleScreen(), new MenuItem("dev", MenuItem.Kind.JOIN_SERVER, server, "Dev", false, false, "server"));
				sub = 0;
				return "";
			case 1:
				if (client.player == null || sub++ < 40) {
					step--;
					return ".";
				}
				if (Mc.screen() != null) {
					Mc.setScreen(null);
				}
				for (String c : new String[] {"gamemode creative", "difficulty peaceful", "time set 6000", "weather clear",
						"kill @e[type=!player]", "tp @s 0 -54 0 0 0"}) {
					cmd(client, c);
				}
				//? if >=1.17 {
				client.player.getAbilities().flying = true;
				//?} else {
				/*client.player.abilities.flying = true;
				*///?}
				Tweaks.noFog.setUserEnabled(false);
				Tweaks.fullbright.setUserEnabled(false);
				Tweaks.hitboxes.setUserEnabled(false);
				Opts.setRenderDistance(2);
				sub = 0;
				return "";
			case 2: // chunks load at the new distance; fog as vanilla draws it
				if (sub++ < 80) {
					step--;
					return ".";
				}
				look(client, 0, 6);
				SwoopCore.LOG.info("SWOOP-POLISH fog renderDistance={} effective={}", Opts.renderDistance(),
						//? if >=1.18 {
						client.options.getEffectiveRenderDistance());
						//?} else {
						/*Opts.renderDistance());
						*///?}
				return "fog-vanilla";
			case 3:
				Tweaks.noFog.setUserEnabled(true);
				SwoopCore.saveConfig();
				return "";
			case 4:
				return "fog-none";
			case 5: // hit colour on a golem, hurt every other tick
				Tweaks.noFog.setUserEnabled(false);
				Opts.setRenderDistance(8);
				// The test servers' spawn can be far from 0, 0: keep the spot loaded for fill and summon.
				cmd(client, "forceload add -16 -16 16 16");
				cmd(client, "tp @s 0 " + DevShots.GROUND + " 0 0 10");
				cmd(client, "summon iron_golem 0 " + DevShots.GROUND + " 4 {NoAI:1b}");
				Tweaks.hitColorValue.set(0x8000A0FF);
				Tweaks.hitColor.setUserEnabled(true);
				SwoopCore.saveConfig();
				sub = 0;
				return "";
			case 6:
				if (sub++ < 40) {
					if (sub > 20 && sub % 2 == 0) {
						cmd(client, HURT_GOLEM);
					}
					look(client, 0, 10);
					step--;
					return ".";
				}
				// Keep it hurt while the shot is taken (the tint lasts 10 ticks after each hit).
				DevShots.during = () -> {
					if (client.player.tickCount % 3 == 0) {
						cmd(client, HURT_GOLEM);
					}
				};
				SwoopCore.LOG.info("SWOOP-POLISH hitcolour wanted={} ", Integer.toHexString(HitColour.wanted()));
				return "hitcolour";
			case 7:
				DevShots.during = null;
				Tweaks.hitColor.setUserEnabled(false);
				cmd(client, "kill @e[type=iron_golem]");
				BetterF3.module.setUserEnabled(true);
				f3(client, true);
				return "";
			case 8:
				return "f3-swoop";
			default:
				f3(client, false);
				Opts.setRenderDistance(12);
				SwoopCore.saveConfig();
				return null;
		}
	}
}
