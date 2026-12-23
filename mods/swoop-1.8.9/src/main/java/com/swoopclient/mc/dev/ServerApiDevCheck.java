package com.swoopclient.mc.dev;

import com.swoopclient.mc.serverapi.*;

import com.swoopclient.common.Module;
import com.swoopclient.mc.SwoopMod;
import com.swoopclient.mc.gui.SwoopSettingsScreen;
import net.minecraft.client.MinecraftClient;

/**
 * Development only, off unless SWOOP_SERVERAPI_CHECK is set: once in a world, logs which
 * modules the server turned off and why, saves screenshots of the toasts and of Swoop
 * settings, then leaves and checks everything was forgotten. No OS input involved.
 */
public final class ServerApiDevCheck {
	private static final boolean ON = System.getenv("SWOOP_SERVERAPI_CHECK") != null;
	private static int t = -1;
	private static int afterLeave = -1;

	private ServerApiDevCheck() {
	}

	public static void tick(MinecraftClient client) {
		if (!ON) {
			return;
		}
		if (client.world == null) {
			if (afterLeave >= 0 && ++afterLeave == 40) {
				log("after leaving: " + blocked() + " module(s) still blocked");
				client.scheduleStop();
			}
			return;
		}
		switch (++t) {
			case 60:
				for (Module m : SwoopMod.MODULES.all()) {
					String why = ServerApiClient.blockedReason(m);
					if (why != null) {
						log(m.id() + ": " + why);
					}
				}
				shot(client, "serverapi-1-policy-toast");
				break;
			case 200: shot(client, "serverapi-2-notifications"); break;
			case 220: {
				Module zoom = SwoopMod.MODULES.get("zoom");
				client.setScreen(zoom != null ? new SwoopSettingsScreen(null, zoom) : new SwoopSettingsScreen(null));
				break;
			}
			case 260: shot(client, "serverapi-3-settings"); client.setScreen(null); break;
			case 280:
				log("leaving the server");
				afterLeave = 0;
				client.world.disconnect();
				client.connect(null);
				break;
			default: break;
		}
	}

	private static int blocked() {
		int n = 0;
		for (Module m : SwoopMod.MODULES.all()) {
			if (m.isBlockedByServer()) {
				n++;
			}
		}
		return n;
	}

	private static void shot(MinecraftClient client, String name) {
		Shots.save(client, name + ".png");
		log("saved " + name);
	}

	private static void log(String msg) {
		SwoopMod.LOGGER.info("[serverapi-check] {}", msg);
	}
}
