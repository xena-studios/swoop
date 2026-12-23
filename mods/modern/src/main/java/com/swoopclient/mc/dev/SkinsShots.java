package com.swoopclient.mc.dev;

import com.swoopclient.common.menus.MenuItem;
import com.swoopclient.mc.core.SwoopCore;
import com.swoopclient.mc.menus.Shortcuts;
import com.swoopclient.mc.platform.Mc;
import com.swoopclient.mc.platform.Opts;
import com.swoopclient.mc.skins.Skins3D;
import net.minecraft.client.Minecraft;
import net.minecraft.client.gui.screens.TitleScreen;

/**
 * Dev builds only ({@code SWOOP_MODERN_SHOTS=skins:host:port}, opped): the player's own skin
 * flat and in 3D (front camera), then on 26.x a crowd of mannequins (player models with
 * skins) to measure what 3D layers cost: "SWOOP-SKINS fps off=.. on=.." averaged over 10 s each.
 */
final class SkinsShots {
	private final String server;
	private int step;
	private int sub;
	private long sum;
	private int samples;
	private double off;
	private long frames0;
	/** Frames drawn (counted from the frame-rate sampling). */
	private long frames;

	SkinsShots(String server) {
		this.server = server;
	}

	private static void cmd(Minecraft client, String c) {
		Mc.command(c);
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
				cmd(client, "gamerule sendCommandFeedback false");
				cmd(client, "gamerule send_command_feedback false");
				cmd(client, "time set 6000");
				cmd(client, "gamemode creative");
				cmd(client, "kill @e[type=!player]");
				// The test servers' spawn can be far from 0, 0: keep the spot loaded for fill and summon.
				cmd(client, "forceload add -16 -16 16 16");
				cmd(client, "tp @s 0 " + DevShots.GROUND + " 0");
				DevShots.camera(client, 2);
				Skins3D.module.setUserEnabled(false);
				return "";
			case 2:
				if (sub++ < 40) {
					return "";
				}
				step++;
				return "skins-flat";
			case 3:
				Skins3D.module.setUserEnabled(true);
				Skins3D.thickness.set(2.0); // exaggerated, so the shot shows the cubes
				step++;
				sub = 0;
				return "";
			case 4:
				if (sub++ < 40) {
					return ""; // the skin loads in the background
				}
				step++;
				SwoopCore.LOG.info("SWOOP-SKINS self {}", Skins3D.debugState());
				return "skins-3d";
			case 5: { // a crowd, for the cost
				Skins3D.thickness.set(1.0);
				//? if >=1.21.2 {
				DevShots.camera(client, 0);
				for (int x = -3; x <= 3; x++) {
					for (int z = 2; z <= 8; z++) {
						cmd(client, "summon mannequin " + x * 2 + " " + DevShots.GROUND + " " + z);
					}
				}
				Opts.setVsync(false);
				Opts.setFramerateLimit(260);
				Mc.setRotation(client.player, 0, 10);
				step++;
				sub = 0;
				sum = 0;
				samples = 0;
				Skins3D.module.setUserEnabled(false);
				return "";
				//?} else {
				/*step = 99;
				return "";
				*///?}
			}
			case 6: // 5 s to settle, then 10 s with flat layers
			case 8: // then the same with 3D layers
				if (sub++ < 100) {
					return "";
				}
				sum += Mc.fps();
				frames += Mc.fps() / 20;
				samples++;
				if (samples < 200) {
					return "";
				}
				if (step == 6) {
					off = sum / (double) samples;
					Skins3D.statParts = 0;
					Skins3D.statQuads = 0;
					Skins3D.statNanos = 0;
					frames0 = frames;
					Skins3D.module.setUserEnabled(true);
					step = 8;
					sub = 0;
					sum = 0;
					samples = 0;
					return "skins-crowd-flat";
				}
				long f = Math.max(1, frames - frames0);
				SwoopCore.LOG.info("SWOOP-SKINS fps off={} on={} players=49 frames={} 3D parts/frame={} quads/frame={} cpu us/frame={} state={}",
						Math.round(off), Math.round(sum / (double) samples), f, Skins3D.statParts / f, Skins3D.statQuads / f,
						Skins3D.statNanos / f / 1000.0, Skins3D.debugState());
				step = 99;
				return "skins-crowd-3d";
			default:
				DevShots.camera(client, 0);
				//? if >=1.21.2 {
				Opts.setVsync(true);
				Opts.setFramerateLimit(120);
				//?}
				return null;
		}
	}
}
