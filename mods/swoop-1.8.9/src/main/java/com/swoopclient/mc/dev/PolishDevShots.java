package com.swoopclient.mc.dev;

import com.swoopclient.common.Module;
import com.swoopclient.mc.SwoopMod;
import com.swoopclient.mc.gui.SwoopSettingsScreen;
import com.swoopclient.mc.menus.SwoopTitleScreen;
import com.swoopclient.mc.cosmetics.LocalSkin;
import com.swoopclient.mc.skins.Skins3D;
import com.swoopclient.mc.tweaks.Tweaks;
import net.minecraft.client.MinecraftClient;
import net.minecraft.client.gui.screen.TitleScreen;
import net.minecraft.client.option.GameOptions;
import net.minecraft.client.option.KeyBinding;
import net.minecraft.entity.player.ClientPlayerEntity;
import net.minecraft.server.MinecraftServer;
import net.minecraft.world.level.LevelGeneratorType;
import net.minecraft.world.level.LevelInfo;
import org.lwjgl.input.Keyboard;
import org.lwjgl.input.Mouse;

import java.lang.reflect.Field;
import java.nio.ByteBuffer;

/**
 * Dev only ({@code SWOOP_POLISH_SHOTS=1}): runs the 1.8.9 tweaks that had never been tried in a
 * game, in a flat test world, and saves a screenshot of each to screenshots/polish-*.png: the
 * 1.7 fishing rod, crosshair styles T, square and dot only, toggle sneak, scroll to zoom, zoom
 * on a mouse button (bound through the settings screen), and 3D hats on player heads.
 * <p>
 * No OS input. Key presses go through {@link KeyBinding#setKeyPressed}, the call the game makes
 * for a key or button event; the scroll wheel and the mouse click in the settings screen are
 * events put in LWJGL's own mouse queue, so the game's input loop (and Swoop's mixins on it)
 * handle them exactly as a real wheel or click.
 */
public final class PolishDevShots {
	private PolishDevShots() {
	}

	private static final boolean ON = "1".equals(System.getenv("SWOOP_POLISH_SHOTS"));
	private static final float YAW = 0f;
	private static int step;
	private static int t;
	private static float pitch = 5f;
	private static double px = 0.5, py = 4, pz = 0.5;
	private static boolean pinned;

	public static void tick(MinecraftClient client) {
		if (!ON) {
			return;
		}
		t++;
		if (step == 0) {
			if ((client.currentScreen instanceof TitleScreen || client.currentScreen instanceof SwoopTitleScreen) && t > 40) {
				LocalSkin.everyone = LocalSkin.register("swoop_test_skin", SkinsDevShots.testSkin());
				client.options.pauseOnLostFocus = false;
				client.options.viewDistance = 4;
				client.options.guiScale = 2;
				client.options.fov = 70f;
				client.getCurrentSave().deleteLevel("SwoopPolish");
				LevelInfo info = Shots.world(1891L, true, false, LevelGeneratorType.FLAT)
						.enableCommands();
				client.startIntegratedServer("SwoopPolish", "Swoop polish", info);
				step = 1;
				t = 0;
			}
			return;
		}
		if (step == 1) {
			if (client.player != null && client.world != null && client.getServer() != null && t > 40) {
				String n = client.player.getGameProfile().getName();
				command(client, "gamerule sendCommandFeedback false", "gamerule doDaylightCycle false",
						"gamerule doMobSpawning false", "difficulty 0", "time set 6000", "weather clear 100000",
						"achievement give achievement.openInventory " + n, "clear " + n, "give " + n + " fishing_rod",
						"give " + n + " skull 1 3", "tp " + n + " 0.5 4 0.5 0 5");
				for (Module m : SwoopMod.MODULES.all()) {
					if (m.isUserEnabled() && m != Skins3D.module) {
						m.setUserEnabled(false);
					}
				}
				step = 2;
				t = 0;
			}
			return;
		}
		if (step != 2 || client.player == null) {
			return;
		}
		ClientPlayerEntity p = client.player;
		if (t == 30) {
			pinned = true;
		}
		if (pinned) {
			pin(p);
		}
		Shots.clearChat(client);
		switch (t) {
			// ---- 1.7 fishing rod (compare with a 1.7.10 screenshot of the same view) ----
			case 60: p.inventory.selectedSlot = 0; break;
			case 80: shot(client, "rod-1.8"); Tweaks.oldAnimations.setUserEnabled(true); break;
			case 90: shot(client, "rod-1.7"); log("rod: oldanimations " + Tweaks.oldAnimations.isActive() + ", rod setting "
					+ Tweaks.oldRod.isOn() + ", item " + p.getMainHandStack()); Tweaks.oldAnimations.setUserEnabled(false); break;

			// ---- crosshair styles ----
			case 100: Tweaks.crosshair.setUserEnabled(true); Tweaks.crossColor.set(0xFFF5A524); Tweaks.crossStyle.set("t"); break;
			case 106: shot(client, "crosshair-t"); Tweaks.crossStyle.set("square"); break;
			case 112: shot(client, "crosshair-square"); Tweaks.crossStyle.set("dot"); break;
			case 118: shot(client, "crosshair-dot"); log("crosshair styles drawn: t, square, dot"); Tweaks.crosshair.setUserEnabled(false);
				Tweaks.crossStyle.set("cross"); break;

			// ---- toggle sneak: tap the sneak key, it stays on; tap again, it's off ----
			case 130: Tweaks.toggleSprint.setUserEnabled(true); Tweaks.sneakEnabled.set(true); Tweaks.showStatus.set(true);
				client.options.perspective = 1; break;
			case 140: key(client.options.sneakKey, true); break;
			case 142: key(client.options.sneakKey, false); break;
			case 160: log("sneak after one tap: sneaking=" + p.isSneaking() + " status=" + Tweaks.status(client)
					+ " keyHeld=" + client.options.sneakKey.isPressed()); shot(client, "sneak-toggled"); break;
			case 170: key(client.options.sneakKey, true); break;
			case 172: key(client.options.sneakKey, false); break;
			case 190: log("sneak after a second tap: sneaking=" + p.isSneaking() + " status=" + Tweaks.status(client));
				shot(client, "sneak-off"); client.options.perspective = 0; Tweaks.toggleSprint.setUserEnabled(false); break;

			// ---- scroll to zoom: the wheel changes the zoom while zooming, the hotbar otherwise ----
			case 200: Tweaks.zoom.setUserEnabled(true); Tweaks.zoomScroll.set(true); Tweaks.zoomFactor.set(4.0);
				Tweaks.devForceZoom = true; p.inventory.selectedSlot = 0; break;
			case 220: shot(client, "zoom-4x"); log("zoom " + fmt(Tweaks.zoomDivisor()) + "x, slot " + p.inventory.selectedSlot); break;
			case 221: case 223: case 225: mouseEvent(-1, false, 120); break;
			case 245: shot(client, "zoom-scrolled"); log("after 3 wheel notches up while zooming: zoom " + fmt(Tweaks.zoomDivisor())
					+ "x, slot " + p.inventory.selectedSlot + " (unchanged = the wheel went to zoom)");
				Tweaks.devForceZoom = false; break;
			case 260: mouseEvent(-1, false, -120); break;
			case 265: log("one notch down, not zooming: zoom " + fmt(Tweaks.zoomDivisor()) + "x, slot "
					+ p.inventory.selectedSlot + " (1 = the wheel went to the hotbar)"); p.inventory.selectedSlot = 0; break;

			// ---- zoom on a mouse button: bind it in the settings screen, then hold the button ----
			case 270: client.setScreen(new SwoopSettingsScreen(null, Tweaks.zoom)); break;
			case 290: setField(client.currentScreen, "capturing", Tweaks.zoomKey); break;
			case 295: shot(client, "zoom-key-capturing"); mouseEvent(3, true, 0); break;
			case 296: mouseEvent(3, false, 0); break;
			case 305: log("zoom key after clicking side button 4 in the settings screen: " + Tweaks.zoomKey.keyCode()
					+ " (" + GameOptions.getFormattedNameForKeyCode(Tweaks.zoomKey.keyCode()) + ")");
				shot(client, "zoom-key-bound"); break;
			case 310: client.setScreen(null); break;
			case 320: KeyBinding.setKeyPressed(Tweaks.zoomKey.keyCode(), true); break; // what the game does on a button-4 press
			case 345: shot(client, "zoom-mouse-button"); log("holding mouse button 4: zooming=" + Tweaks.isZooming()
					+ " zoom " + fmt(Tweaks.zoomDivisor()) + "x"); KeyBinding.setKeyPressed(Tweaks.zoomKey.keyCode(), false); break;
			case 365: log("released: zooming=" + Tweaks.isZooming()); Tweaks.zoomKey.set(Keyboard.KEY_C);
				Tweaks.zoom.setUserEnabled(false); break;

			// ---- 3D hats on player heads: placed, and held ----
			case 370: command(client, "setblock 0 4 2 skull 1 replace {SkullType:3b,Rot:0b}",
					"setblock -1 4 3 skull 1 replace {SkullType:3b,Rot:14b}", "setblock 2 4 3 skull 1 replace {SkullType:3b,Rot:2b}");
				p.inventory.selectedSlot = 1; pitch = 30f; client.options.fov = 50f; break;
			case 400: shot(client, "skull-3d"); log("skulls: 3D on=" + Skins3D.module.isActive() + ", voxels " + Skins3D.voxelsBuilt()
					+ ", cached " + Skins3D.cachedSkins()); Skins3D.module.setUserEnabled(false); break;
			case 410: shot(client, "skull-flat"); Skins3D.module.setUserEnabled(true); break;
			case 412: px = 0.5; pz = 1.3; pitch = 40f; client.options.fov = 30f; break;
			case 430: shot(client, "skull-closeup"); Skins3D.module.setUserEnabled(false); break;
			case 440: shot(client, "skull-closeup-flat"); Skins3D.module.setUserEnabled(true); break;

			case 450: log("done"); client.options.fov = 70f; client.scheduleStop(); break;
			default: break;
		}
	}

	private static void pin(ClientPlayerEntity p) {
		p.updatePosition(px, py, pz);
		p.prevX = p.prevTickX = px;
		p.prevY = p.prevTickY = py;
		p.prevZ = p.prevTickZ = pz;
		p.velocityX = p.velocityZ = 0;
		p.yaw = p.prevYaw = YAW;
		p.pitch = p.prevPitch = pitch;
		p.bodyYaw = p.prevBodyYaw = YAW;
		p.headYaw = p.prevHeadYaw = YAW;
	}

	/** Exactly what the game does for a key event: the binding sees it pressed (or released). */
	private static void key(KeyBinding key, boolean down) {
		KeyBinding.setKeyPressed(key.getCode(), down);
		if (down) {
			KeyBinding.onKeyPressed(key.getCode());
		}
	}

	/**
	 * Puts one event in LWJGL's mouse queue (button -1 for none, wheel in notches of 120), read by
	 * the game's next {@code Mouse.next()}: the same record LWJGL writes for a real event.
	 */
	private static void mouseEvent(int button, boolean down, int wheel) {
		try {
			Field f = Mouse.class.getDeclaredField("readBuffer");
			f.setAccessible(true);
			ByteBuffer buf = (ByteBuffer) f.get(null);
			buf.compact();
			buf.put((byte) button).put((byte) (down ? 1 : 0)).putInt(Mouse.getX()).putInt(Mouse.getY()).putInt(wheel)
					.putLong(System.nanoTime());
			buf.flip();
		} catch (ReflectiveOperationException e) {
			log("couldn't queue a mouse event: " + e);
		}
	}

	private static void setField(Object target, String name, Object value) {
		try {
			Field f = target.getClass().getDeclaredField(name);
			f.setAccessible(true);
			f.set(target, value);
		} catch (ReflectiveOperationException | NullPointerException e) {
			log("couldn't set " + name + " on " + target + ": " + e);
		}
	}

	private static void command(MinecraftClient client, final String... cmds) {
		final MinecraftServer server = client.getServer();
		//? if <1.8 {
		/*for (String c : cmds) {
			server.getCommandManager().execute(server, c); // 1.7.10's integrated server has no task queue
		}
		*///?} else {
		server.submit(new Runnable() {
			@Override
			public void run() {
				for (String c : cmds) {
					server.getCommandManager().execute(server, c);
				}
			}
		});
		//?}
	}

	private static String fmt(double d) {
		return String.format(java.util.Locale.ROOT, "%.2f", d);
	}

	private static void shot(MinecraftClient client, String name) {
		Shots.save(client, "polish-" + name + ".png");
		log("saved " + name);
	}

	private static void log(String msg) {
		SwoopMod.LOGGER.info("[polish] {}", msg);
	}
}
