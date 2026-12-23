package com.swoopclient.mc.dev;

import com.swoopclient.mc.*;

import com.swoopclient.mc.gui.SwoopSettingsScreen;
import com.swoopclient.mc.menus.SwoopTitleScreen;
import net.minecraft.client.MinecraftClient;
import net.minecraft.client.gui.screen.ConfirmScreen;
import net.minecraft.client.gui.screen.ConnectScreen;
import net.minecraft.client.gui.screen.ingame.SurvivalInventoryScreen;
import net.minecraft.client.option.KeyBinding;

import java.util.Arrays;

/**
 * Development only, and off unless the SWOOP_AUTOSHOT environment variable is set: drives the
 * game through Swoop's screens and saves a screenshot of each to screenshots/, from inside the
 * game (no OS keystrokes or clicks). SWOOP_AUTOSHOT is the server to join, e.g. localhost:25592.
 */
public final class DevHooks {
	private static final String SERVER = System.getenv("SWOOP_AUTOSHOT");
	private static int titleTicks;
	private static boolean connected;
	private static int t = -1;
	private static SwoopSettingsScreen settings;

	private DevHooks() {
	}

	public static void tick(MinecraftClient client) {
		if (SERVER == null || SERVER.isEmpty()) {
			return;
		}
		if (client.world == null || client.player == null) {
			if (!connected && client.currentScreen instanceof SwoopTitleScreen && ++titleTicks == 60) {
				shot(client, "swoop-1-title");
				String[] hp = SERVER.split(":");
				connected = true;
				com.swoopclient.mc.core.Mc.prepareJoin();
				client.setScreen(new ConnectScreen(client.currentScreen, client, hp[0], hp.length > 1 ? Integer.parseInt(hp[1]) : 25565));
			}
			return;
		}
		t++;
		int code = SwoopMod.OPEN_SETTINGS.getCode();
		switch (t) {
			//? if >=1.12 {
			/*// 1.12's own toasts and a Swoop notice at once: the notice goes below them.
			case 20:
				client.options.pauseOnLostFocus = false;
				client.method_14462().method_14491(new net.minecraft.class_3266(net.minecraft.class_3266.class_3267.MOVEMENT_KEYS,
						new net.minecraft.text.LiteralText("A game toast"), new net.minecraft.text.LiteralText("in the first slot"), false));
				client.method_14462().method_14491(new net.minecraft.class_3266(net.minecraft.class_3266.class_3267.MOUSE,
						new net.minecraft.text.LiteralText("Another game toast"), null, false));
				com.swoopclient.mc.serverapi.Toasts.show("Swoop notice", "Shown with the game's toasts", 8000);
				break;
			case 44: client.setScreen(null); break;
			case 46: shot(client, "swoop-1c-toasts"); break;
			*///?}
			// The world just after joining: the server's notices next to the game's own popups or toasts.
			case 50: shot(client, "swoop-1b-world"); break;
			case 100: client.setScreen(new SurvivalInventoryScreen(client.player)); break;
			case 140: shot(client, "swoop-2-inventory"); client.setScreen(null); break;
			case 160: client.openGameMenuScreen(); break;
			case 200: shot(client, "swoop-3-pause"); client.setScreen(null); break;
			// Exactly what the game does when a key goes down: the keybinding sees a press.
			case 230: KeyBinding.setKeyPressed(code, true); KeyBinding.onKeyPressed(code); break;
			case 232: KeyBinding.setKeyPressed(code, false); break;
			case 270:
				log("Right Shift (" + code + ") opened: " + name(client));
				shot(client, "swoop-4-rshift-settings");
				if (client.currentScreen instanceof SwoopSettingsScreen) {
					settings = (SwoopSettingsScreen) client.currentScreen;
				}
				break;
			case 280: if (settings != null) settings.switchTheme(com.swoopclient.common.UiTheme.CLASSIC); break;
			case 310: log("after switching to Classic: " + name(client)); shot(client, "classic-5-offer-pack-off"); break;
			case 320: if (client.currentScreen instanceof ConfirmScreen && settings != null) settings.confirmResult(true, 1001); break;
			case 400: log("packs now: " + client.options.resourcePacks); shot(client, "classic-6-settings"); client.setScreen(null); break;
			case 420: client.openGameMenuScreen(); break;
			case 460: shot(client, "classic-7-pause"); client.setScreen(null); break;
			case 480: client.setScreen(new SurvivalInventoryScreen(client.player)); break;
			case 520: shot(client, "classic-8-inventory"); client.setScreen(null); break;
			case 530:
				log("key registered in Controls: " + Arrays.asList(client.options.allKeys).contains(SwoopMod.OPEN_SETTINGS)
						+ ", theme " + SwoopMod.config().theme().id()
						+ ", pack enabled by Swoop " + SwoopMod.config().packEnabledBySwoop());
				client.scheduleStop();
				break;
			default: break;
		}
	}

	private static String name(MinecraftClient client) {
		return client.currentScreen == null ? "no screen" : client.currentScreen.getClass().getSimpleName();
	}

	private static void shot(MinecraftClient client, String name) {
		Shots.save(client, name + ".png");
		log("saved " + name);
	}

	private static void log(String msg) {
		SwoopMod.LOGGER.info("[autoshot] {}", msg);
	}
}
