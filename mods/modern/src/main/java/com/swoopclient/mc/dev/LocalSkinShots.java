package com.swoopclient.mc.dev;

import com.mojang.authlib.GameProfile;
import com.swoopclient.common.menus.MenuItem;
import com.swoopclient.mc.core.SwoopCore;
import com.swoopclient.mc.menus.Shortcuts;
import com.swoopclient.mc.platform.Mc;
import com.swoopclient.mc.cosmetics.LocalSkin;
import net.minecraft.client.Minecraft;
import net.minecraft.client.gui.screens.TitleScreen;
import net.minecraft.client.gui.screens.inventory.InventoryScreen;
import net.minecraft.client.player.AbstractClientPlayer;
import net.minecraft.client.player.RemotePlayer;

import java.util.UUID;

/**
 * Dev builds only ({@code SWOOP_MODERN_SHOTS=localskin:host:port}, opped): the offline skin from
 * the launcher ({@code -Dswoop.localSkin}) on your own player and nobody else. A client-side
 * player stands to your left and, on 26.x, a mannequin (a server entity with a player model) to
 * your right; shots from the front and back (third person, set the way F5 does), first person
 * and the inventory, then "SWOOP-LOCALSKIN ..." logs every player's skin and model. A second
 * client started with {@code localskin-other:host:port} as "OtherTest" (without a skin) joins and
 * waits; the first one brings it alongside, a real player with their own skin.
 */
final class LocalSkinShots {
	private final String server;
	private int step;
	private int sub;
	private final boolean idle;
	private RemotePlayer other;

	LocalSkinShots(String server, boolean idle) {
		this.server = server;
		this.idle = idle;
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
				if (idle) {
					step = 50;
					return "";
				}
				cmd(client, "gamerule sendCommandFeedback false");
				cmd(client, "gamerule send_command_feedback false");
				cmd(client, "time set 6000");
				cmd(client, "gamemode creative");
				cmd(client, "kill @e[type=!player]");
				// The test servers' spawn can be far from 0, 0: keep the spot loaded for fill and summon.
				cmd(client, "forceload add -16 -16 16 16");
				cmd(client, "tp @s 0.5 " + DevShots.GROUND + " 0.5 0 0");
				return "";
			case 2: {
				if (sub++ < 20) {
					return "";
				}
				// Someone else beside you, with their own (default) skin.
				//? if >=1.19.3 || <1.19 {
				other = new RemotePlayer(client.level, new GameProfile(UUID.nameUUIDFromBytes("swoop-local-skin-other".getBytes()), "Other"));
				//?} else {
				/*other = new RemotePlayer(client.level, new GameProfile(UUID.nameUUIDFromBytes("swoop-local-skin-other".getBytes()), "Other"), null);
				*///?}
				other.setId(-4100);
				//? if >=1.20.2 {
				//? if >=1.21.5 {
				other.snapTo(1.8, DevShots.GROUND, 0.5, 0f, 0f);
				//?} else {
				/*other.moveTo(1.8, DevShots.GROUND, 0.5, 0f, 0f);
				*///?}
				client.level.addEntity(other);
				cmd(client, "summon mannequin -0.8 " + DevShots.GROUND + " 0.5");
				cmd(client, "tp OtherTest 3.1 " + DevShots.GROUND + " 0.5 0 0");
				//?} else {
				/*other.moveTo(1.8, DevShots.GROUND, 0.5, 0f, 0f);
				client.level.putNonPlayerEntity(other.getId(), other);
				cmd(client, "tp OtherTest -0.8 " + DevShots.GROUND + " 0.5 0 0");
				*///?}
				other.setYHeadRot(0f);
				other.setYBodyRot(0f);
				DevShots.during = () -> {
					Mc.setRotation(client.player, 0f, 0f);
					client.player.setYHeadRot(0f);
					client.player.setYBodyRot(0f);
				};
				hideHud(client, true);
				DevShots.camera(client, 2); // F5 twice
				sub = 0;
				step++;
				return "";
			}
			case 3:
				if (sub++ < 40) {
					return "";
				}
				step++;
				return "localskin-1-front";
			case 4:
				DevShots.camera(client, 1);
				sub = 0;
				step++;
				return "";
			case 5:
				if (sub++ < 20) {
					return "";
				}
				step++;
				return "localskin-2-back";
			case 6:
				DevShots.camera(client, 0);
				hideHud(client, false);
				sub = 0;
				step++;
				return "";
			case 7:
				if (sub++ < 20) {
					return "";
				}
				step++;
				cmd(client, "gamemode survival"); // the paperdoll is in the survival inventory
				return "localskin-3-first-person";
			case 8:
				if (sub++ < 30) {
					return "";
				}
				Mc.setScreen(new InventoryScreen(client.player));
				sub = 0;
				step++;
				return "";
			case 9:
				if (sub++ < 20) {
					return "";
				}
				step++;
				StringBuilder all = new StringBuilder();
				for (net.minecraft.world.entity.Entity e : Mc.entities()) {
					if (e instanceof AbstractClientPlayer) {
						all.append(' ').append(e.getName().getString()).append('=').append(describe((AbstractClientPlayer) e));
					} else if (e.getType().toString().contains("mannequin")) {
						all.append(' ').append("mannequin=").append(e.getType());
					}
				}
				SwoopCore.LOG.info("SWOOP-LOCALSKIN active={} slim={} self={} other={} | rendered:{}", LocalSkin.active(), LocalSkin.slim(),
						describe(client.player), describe(other), all);
				return "localskin-4-inventory";
			case 50: // the other client: stay a while, then leave
				return sub++ < 3600 ? "" : null;
			default:
				Mc.setScreen(null);
				DevShots.during = null;
				cmd(client, "gamemode creative");
				return null;
		}
	}

	/** F1. */
	private static void hideHud(Minecraft client, boolean hidden) {
		Mc.setHudHidden(hidden);
	}

	private static String describe(AbstractClientPlayer p) {
		//? if >=1.21.9 {
		return p.getSkin().body().texturePath() + "/" + p.getSkin().model();
		//?} else if >=1.20.2 {
		/*return p.getSkin().texture() + "/" + p.getSkin().model();
		*///?} else {
		/*return p.getSkinTextureLocation() + "/" + p.getModelName();
		*///?}
	}
}
