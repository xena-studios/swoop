package com.swoopclient.mc.dev;

import com.swoopclient.mc.tweaks.*;

import com.swoopclient.common.Module;
import com.swoopclient.mc.SwoopMod;
import net.minecraft.client.MinecraftClient;
import net.minecraft.client.gui.screen.ConnectScreen;
import net.minecraft.client.input.Input;
import net.minecraft.client.option.KeyBinding;

/**
 * Development only, and off unless SWOOP_TWEAKS_AUTOSHOT (the server to join, host:port) is set:
 * turns each tweak on in turn and saves a screenshot from inside the game (no OS input).
 * The player must be an operator: the scene is set up with chat commands.
 */
public final class TweaksDevShots {
	private static final String SERVER = System.getenv("SWOOP_TWEAKS_AUTOSHOT");
	private static int titleTicks;
	private static boolean connected;
	private static int t = -1;
	/** Where the camera looks, held every tick so stray input can't move it. */
	private static float yaw;
	private static float pitch = 5.0F;
	/** Where the player stands, held every tick once set (NaN: not yet). */
	private static double anchorX = Double.NaN;
	private static double anchorZ;
	/** The mob in front of the camera, found once the scene is set up. */
	private static net.minecraft.entity.Entity target;

	private TweaksDevShots() {
	}

	public static void tick(MinecraftClient client) {
		if (SERVER == null || SERVER.isEmpty()) {
			return;
		}
		if (client.world == null || client.player == null) {
			if (!connected && client.currentScreen != null && ++titleTicks == 40) {
				String[] hp = SERVER.split(":");
				connected = true;
				com.swoopclient.mc.core.Mc.prepareJoin();
				client.setScreen(new ConnectScreen(client.currentScreen, client, hp[0], hp.length > 1 ? Integer.parseInt(hp[1]) : 25565));
			}
			return;
		}
		t++;
		hold(client);
		switch (t) {
			case 1: isolate(client); break;
			case 20: cmd(client, "/gamemode 0"); cmd(client, "/time set 6000"); cmd(client, "/weather clear"); break;
			case 24: cmd(client, "/kill @e[type=!Player]"); break;
			case 28: cmd(client, "/clear"); cmd(client, "/give @p wooden_sword"); cmd(client, "/effect @p clear");
				// 1.9+: servers block with a shield in the off hand; 1.7 animations show it on the sword.
				//? if >=1.9 {
				/*cmd(client, "/replaceitem entity @p slot.weapon.offhand shield");
				*///?}
				break;
			case 32: cmd(client, "/tp @p 0.5 4 0.5 0 5"); break;
			// A villager: unlike a zombie it doesn't burn in daylight.
			case 36: cmd(client, "/summon Villager 0.5 4 3.4 {NoAI:1,Silent:1,Rotation:[180f,0f]}"); break;
			case 40: cmd(client, "/summon Item 2.2 4.2 3.5 {Item:{id:diamond,Count:1},PickupDelay:32767,Age:-32768}"); break;
			case 42: cmd(client, "/summon Arrow -1.8 4.6 3.5 {inGround:1b,pickup:0b}"); break;
			case 44: client.player.inventory.selectedSlot = 0; client.options.viewDistance = 6; break;
			case 60: cmd(client, "/tp @p 0.5 4 0.5"); break;
			case 70: anchorX = 0.5; anchorZ = 0.5; break;
			case 110: target = client.targetedEntity; log("player at " + client.player.x + " " + client.player.y + " " + client.player.z
					+ ", targeting " + client.targetedEntity); break;

			case 120: shot(client, "00-baseline"); break;
			case 122: on(Tweaks.crosshair); Tweaks.crossColor.set(0xFFF5A524); on(Tweaks.toggleSprint); Tweaks.devSetToggles(true, false); break;
			case 140: shot(client, "01-crosshair-togglesprint"); off(Tweaks.crosshair); Tweaks.devSetToggles(false, false); off(Tweaks.toggleSprint); break;
			case 142: on(Tweaks.crosshair); Tweaks.crossStyle.set("circle"); Tweaks.crossDot.set(true); break;
			case 150: shot(client, "01b-crosshair-circle"); off(Tweaks.crosshair); Tweaks.crossStyle.set("cross"); Tweaks.crossDot.set(false); break;
			case 152: on(Tweaks.zoom); Tweaks.devForceZoom = true; break;
			case 180: shot(client, "02-zoom"); Tweaks.devForceZoom = false; break;
			case 190: off(Tweaks.zoom); on(Tweaks.hitboxes); break;
			case 200: shot(client, "03-hitboxes"); off(Tweaks.hitboxes); break;
			case 202: on(Tweaks.hitColor); Tweaks.hitColorValue.set(0x80F5A524); break;
			case 210: attack(client); break;
			case 212: shot(client, "04-hitcolor"); break;
			case 230: off(Tweaks.hitColor); attack(client); break;
			case 232: shot(client, "04b-hitcolor-vanilla"); break;
			case 250: on(Tweaks.particles); Tweaks.critMultiplier.set(4.0); Tweaks.sharpMultiplier.set(4.0);
				Tweaks.alwaysCrits.set(true); Tweaks.alwaysSharpness.set(true); attack(client); break;
			case 254: shot(client, "05-particles"); off(Tweaks.particles); break;

			// Blocking with a sword while swinging: 1.7 shows the swing, 1.8 doesn't.
			case 270: on(Tweaks.oldAnimations); use(client, true); break;
			// Hold attack while blocking, as a player blockhitting does.
			case 278: attackKey(client, true); break;
			case 284: shot(client, "06-blockhit-1.7"); attackKey(client, false); break;
			case 290: off(Tweaks.oldAnimations); break;
			case 298: attackKey(client, true); break;
			case 304: shot(client, "06b-blockhit-vanilla"); attackKey(client, false); use(client, false); break;
			// The same block seen from the front.
			case 306: on(Tweaks.oldAnimations); yaw = 180.0F; client.options.perspective = 2; use(client, true); break;
			case 314: shot(client, "06c-blockhit-third-person"); use(client, false); off(Tweaks.oldAnimations);
				client.options.perspective = 0; yaw = 0.0F; break;

			case 320: on(Tweaks.itemModel); Tweaks.itemScale.set(60.0); Tweaks.itemX.set(-30.0); Tweaks.itemY.set(10.0); break;
			case 330: shot(client, "07-itemmodel"); off(Tweaks.itemModel); break;

			case 340: client.player.setOnFireFor(30); break;
			case 345: shot(client, "08-fire-vanilla"); on(Tweaks.lowFire); break;
			case 352: shot(client, "09-lowfire"); off(Tweaks.lowFire); client.player.extinguish(); break;

			case 356: cmd(client, "/kill @e[type=!Player]"); break;
			case 360: cmd(client, "/fill -4 4 -4 4 8 4 water"); break;
			case 380: shot(client, "10-water-vanilla"); on(Tweaks.clearWater); break;
			case 388: shot(client, "11-clearwater"); off(Tweaks.clearWater); cmd(client, "/fill -4 4 -4 4 8 4 air"); break;
			case 392: cmd(client, "/fill -12 4 -12 12 4 12 air"); break;

			// Fresh, dry ground far from the water test.
			case 400: client.options.viewDistance = 3; pitch = -3.0F; anchorX = 400.5; anchorZ = 400.5;
				cmd(client, "/tp @p 400.5 4 400.5"); break;
			case 432: shot(client, "12-fog-vanilla"); on(Tweaks.noFog); break;
			case 438: shot(client, "13-nofog"); off(Tweaks.noFog); break;

			case 440: cmd(client, "/time set 18000"); pitch = 20.0F; client.options.viewDistance = 6; break;
			case 460: shot(client, "14-night"); on(Tweaks.fullbright); break;
			case 468: shot(client, "15-fullbright"); off(Tweaks.fullbright); break;

			// The fishing rod, held the 1.7 way and the game's way.
			case 482: cmd(client, "/time set 6000"); pitch = 5.0F; cmd(client, "/replaceitem entity @p slot.hotbar.1 fishing_rod"); break;
			case 486: client.player.inventory.selectedSlot = 1; on(Tweaks.oldAnimations); break;
			case 500: shot(client, "16-rod-1.7"); off(Tweaks.oldAnimations); break;
			case 506: shot(client, "16b-rod-vanilla"); break;

			case 520: log("done: " + Tweaks.toggleSprint.isActive() + " modules registered: " + SwoopMod.MODULES.all().size());
				client.scheduleStop(); break;
			default: break;
		}
		if (t == 111) {
			log("t=" + t + " targeting " + (client.targetedEntity == null ? "null" : client.targetedEntity.getClass().getSimpleName())
					+ String.format(", pos %.3f %.3f %.3f vel %.3f %.3f", client.player.x, client.player.y, client.player.z,
							client.player.velocityX, client.player.velocityZ)
					+ " sprinting " + client.player.isSprinting()
					+ ", yaw " + client.player.yaw + "/" + client.player.prevYaw + " pitch " + client.player.pitch
					+ " headYaw " + client.player.headYaw + " focused " + client.focused + " zoom " + Tweaks.zoomDivisor());
		}
		if (t == 283 || t == 303) {
			log("swing " + client.player.getHandSwingProgress(0) + " useTicks " + com.swoopclient.mc.core.Mc.itemUseTicks(client.player)
					+ " oldanim " + (Tweaks.oldAnimations != null && Tweaks.oldAnimations.isActive()));
		}
		if (t == 431 || t == 437) {
			log("fog mode " + org.lwjgl.opengl.GL11.glGetInteger(org.lwjgl.opengl.GL11.GL_FOG_MODE)
					+ " start " + org.lwjgl.opengl.GL11.glGetFloat(org.lwjgl.opengl.GL11.GL_FOG_START)
					+ " end " + org.lwjgl.opengl.GL11.glGetFloat(org.lwjgl.opengl.GL11.GL_FOG_END)
					+ " nofog " + Tweaks.noFog.isActive());
		}
		if (t >= 340 && t < 352) {
			client.player.setOnFireFor(30); // client-side only: the overlay, no damage
		}
	}

	/** Only the tweaks show; menus don't pause when the window loses focus. */
	private static void isolate(MinecraftClient client) {
		client.options.pauseOnLostFocus = false;
		for (Module m : SwoopMod.MODULES.all()) {
			if (m.isUserEnabled()) {
				m.setUserEnabled(false);
			}
		}
	}

	/** Ignore the real keyboard and mouse: no movement, a fixed view, no menus. */
	private static void hold(MinecraftClient client) {
		if (client.player.input == null || client.player.input.getClass() != Input.class) {
			client.player.input = new Input();
		}
		if (!Double.isNaN(anchorX) && t > 70 && (t < 400 || t > 412)) {
			client.player.velocityX = 0;
			client.player.velocityZ = 0;
			client.player.updatePosition(anchorX, client.player.y, anchorZ);
		}
		client.player.yaw = client.player.prevYaw = yaw;
		client.player.pitch = client.player.prevPitch = pitch;
		if (client.currentScreen != null) {
			client.setScreen(null);
		}
		Shots.clearChat(client); // setup commands' replies would cover the view
	}

	// A module the version doesn't have (1.7 animations from 1.9 on) is null: its step is skipped.
	private static void on(Module m) {
		if (m != null) {
			m.setUserEnabled(true);
		}
	}

	private static void off(Module m) {
		if (m != null) {
			m.setUserEnabled(false);
		}
	}

	private static void cmd(MinecraftClient client, String command) {
		client.player.sendChatMessage(command);
	}

	private static void attack(MinecraftClient client) {
		if (target != null && target.isAlive()) {
			com.swoopclient.mc.core.Mc.swing(client.player);
			client.interactionManager.attackEntity(client.player, target);
			log("attacked " + target + " (now targeting " + client.targetedEntity + ")");
		} else {
			log("nothing to attack");
		}
	}

	private static void attackKey(MinecraftClient client, boolean down) {
		int code = client.options.attackKey.getCode();
		KeyBinding.setKeyPressed(code, down);
		if (down) {
			KeyBinding.onKeyPressed(code);
		}
	}

	/**
	 * Start or stop using the held item (blocking, for a sword; from 1.9 the off-hand shield), with
	 * the use key held meanwhile.
	 */
	private static void use(MinecraftClient client, boolean down) {
		KeyBinding.setKeyPressed(client.options.useKey.getCode(), down);
		if (down) {
			//? if >=1.11 {
			/*client.interactionManager.method_12234(client.player, client.world, net.minecraft.util.Hand.OFF_HAND);
			*///?} else if >=1.9 {
			/*client.interactionManager.method_12234(client.player, client.world, client.player.getOffHandStack(), net.minecraft.util.Hand.OFF_HAND);
			*///?} else {
			client.interactionManager.interactItem(client.player, client.world, client.player.getMainHandStack());
			//?}
		} else {
			client.interactionManager.stopUsingItem(client.player);
		}
		log("using item: " + com.swoopclient.mc.core.Mc.usingItem(client.player));
	}

	private static void shot(MinecraftClient client, String name) {
		Shots.save(client, "tweaks-" + name + ".png");
		log("saved " + name);
	}

	private static void log(String msg) {
		SwoopMod.LOGGER.info("[tweaks-autoshot] {}", msg);
	}
}
