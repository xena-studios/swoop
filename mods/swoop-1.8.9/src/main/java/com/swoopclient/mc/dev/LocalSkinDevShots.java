package com.swoopclient.mc.dev;

import com.mojang.authlib.GameProfile;
import com.swoopclient.mc.SwoopMod;
import com.swoopclient.mc.menus.SwoopTitleScreen;
import com.swoopclient.mc.cosmetics.LocalSkin;
import net.minecraft.client.MinecraftClient;
import net.minecraft.client.gui.screen.TitleScreen;
import net.minecraft.client.gui.screen.ingame.SurvivalInventoryScreen;
import net.minecraft.client.network.AbstractClientPlayerEntity;
import net.minecraft.entity.player.ClientPlayerEntity;
import net.minecraft.entity.player.OtherClientPlayerEntity;
import net.minecraft.world.level.LevelGeneratorType;
import net.minecraft.world.level.LevelInfo;

import java.util.UUID;

/**
 * Dev only ({@code SWOOP_SKINS_SHOTS=local}): the offline skin from the launcher
 * ({@code -Dswoop.localSkin}) on your own player and nobody else. Opens a flat world, puts a
 * client-side player next to you, and saves screenshots from the front and back (third person),
 * first person (your arm) and the inventory, then logs both players' skins and quits. No OS input.
 */
public final class LocalSkinDevShots {
	private LocalSkinDevShots() {
	}

	private static final boolean ON = "local".equals(System.getenv("SWOOP_SKINS_SHOTS"));

	private static int step;
	private static int ticks;
	private static double x, y, z;
	private static OtherClientPlayerEntity other;

	public static void tick(MinecraftClient client) {
		if (!ON) {
			return;
		}
		ticks++;
		boolean inventory = step == 2 && ticks >= 120;
		if (step >= 2 && client.currentScreen != null && !inventory) {
			client.setScreen(null); // focus changes open the pause menu
		}
		switch (step) {
			case 0:
				if ((client.currentScreen instanceof TitleScreen || client.currentScreen instanceof SwoopTitleScreen) && ticks > 40) {
					client.options.pauseOnLostFocus = false;
					client.getCurrentSave().deleteLevel("SwoopLocalSkin");
					LevelInfo info = Shots.world(4242L, false, false, LevelGeneratorType.FLAT)
							.enableCommands();
					client.startIntegratedServer("SwoopLocalSkin", "Swoop local skin", info);
					next();
				}
				break;
			case 1:
				if (client.player != null && client.world != null && client.getServer() != null && ticks > 100) {
					ClientPlayerEntity p = client.player;
					SkinsDevShots.command(client, "gamerule doDaylightCycle false");
					SkinsDevShots.command(client, "gamerule doMobSpawning false");
					SkinsDevShots.command(client, "time set 6000");
					SkinsDevShots.command(client, "achievement give achievement.openInventory " + p.getGameProfile().getName());
					x = p.x;
					y = p.y;
					z = p.z;
					// Someone else beside you: their own (default) skin, never yours.
					other = new OtherClientPlayerEntity(client.world,
							new GameProfile(UUID.nameUUIDFromBytes("swoop-local-skin-other".getBytes()), "Other"));
					other.refreshPositionAndAngles(x + 1.3, y, z, 0f, 0f);
					Shots.allSkinLayers(other);
					other.bodyYaw = other.prevBodyYaw = 0f;
					other.headYaw = other.prevHeadYaw = 0f;
					client.world.addEntity(-4100, other);
					client.options.hudHidden = true;
					client.options.perspective = 2; // F5 twice: third person, from the front
					next();
				}
				break;
			case 2:
				pin(client.player);
				if (ticks == 40) {
					SkinsDevShots.shot(client, "localskin-1-front");
					client.options.perspective = 1; // third person, from behind
				}
				if (ticks == 70) {
					SkinsDevShots.shot(client, "localskin-2-back");
					client.options.perspective = 0;
					client.options.hudHidden = false;
				}
				if (ticks == 90) {
					SkinsDevShots.shot(client, "localskin-3-first-person");
					SkinsDevShots.command(client, "gamemode 0 " + client.player.getGameProfile().getName());
				}
				if (ticks == 120) {
					client.setScreen(new SurvivalInventoryScreen(client.player));
				}
				if (ticks == 140) {
					SkinsDevShots.shot(client, "localskin-4-inventory");
					SwoopMod.LOGGER.info("[localskin] active={} slim={} self skin={} model={} | other skin={} model={}",
							//? if <1.8 {
							/*LocalSkin.active(), LocalSkin.slim(), skin(client.player), "default", skin(other), "default");
							*///?} else {
							LocalSkin.active(), LocalSkin.slim(), skin(client.player), client.player.getModel(),
							skin(other), other.getModel());
							//?}
					client.setScreen(null);
					next();
				}
				break;
			case 3:
				if (ticks == 10) {
					client.scheduleStop();
				}
				break;
			default:
				break;
		}
	}

	/** Yarn 1.8.9 swaps these: getCapeId() is the skin (see cosmetics.mixin.LocalSkinMixin). */
	private static String skin(AbstractClientPlayerEntity p) {
		return String.valueOf(p.getCapeId());
	}

	private static void pin(ClientPlayerEntity p) {
		if (p == null) {
			return;
		}
		p.updatePosition(x, y, z);
		p.prevX = p.prevTickX = x;
		p.prevY = p.prevTickY = y;
		p.prevZ = p.prevTickZ = z;
		p.velocityX = p.velocityY = p.velocityZ = 0;
		p.yaw = p.prevYaw = 0f;
		p.pitch = p.prevPitch = 0f;
		p.bodyYaw = p.prevBodyYaw = 0f;
		p.headYaw = p.prevHeadYaw = 0f;
	}

	private static void next() {
		step++;
		ticks = 0;
	}
}
