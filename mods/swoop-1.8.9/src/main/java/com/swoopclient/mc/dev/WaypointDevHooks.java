package com.swoopclient.mc.dev;

import com.swoopclient.mc.waypoints.*;

import com.swoopclient.common.UiTheme;
import com.swoopclient.common.serverapi.ServerWaypoint;
import com.swoopclient.common.waypoints.Waypoint;
import com.swoopclient.common.waypoints.WaypointStore;
import com.swoopclient.mc.SwoopMod;
import com.swoopclient.mc.gui.Theme;
import com.swoopclient.mc.serverapi.ServerApiClient;
import net.minecraft.client.MinecraftClient;
import net.minecraft.client.gui.screen.ConnectScreen;
import net.minecraft.client.gui.screen.DeathScreen;
import net.minecraft.client.option.KeyBinding;
import net.minecraft.util.math.MathHelper;

/**
 * Development only, and off unless SWOOP_WAYPOINT_SHOTS is set (to a server, e.g.
 * localhost:25601, where the player is op): joins it, sets up waypoints, dies once, and saves
 * screenshots of the world and the waypoint screens to screenshots/. Drives the game from
 * inside, so no keystrokes or clicks ever reach other apps.
 */
public final class WaypointDevHooks {
	private static final String SERVER = System.getenv("SWOOP_WAYPOINT_SHOTS");
	private static int titleTicks;
	private static boolean connected;
	private static int t = -1;
	private static int baseX;
	private static int baseY;
	private static int baseZ;

	private WaypointDevHooks() {
	}

	public static void tick(MinecraftClient client) {
		if (SERVER == null || SERVER.isEmpty()) {
			return;
		}
		if (client.world == null || client.player == null) {
			if (!connected && client.currentScreen != null && ++titleTicks == 60) {
				String[] hp = SERVER.split(":");
				connected = true;
				com.swoopclient.mc.core.Mc.prepareJoin();
				client.setScreen(new ConnectScreen(client.currentScreen, client, hp[0], hp.length > 1 ? Integer.parseInt(hp[1]) : 25565));
			}
			return;
		}
		t++;
		String scope = Waypoints.scope(client);
		switch (t) {
			case 1:
				// Screenshots are taken while another app has focus: don't pause into the menu.
				client.options.pauseOnLostFocus = false;
				break;
			case 60:
				client.setScreen(null);
				client.player.sendChatMessage("/time set 1000");
				client.player.sendChatMessage("/weather clear");
				break;
			case 80: {
				baseX = MathHelper.floor(client.player.x);
				baseY = MathHelper.floor(client.player.y);
				baseZ = MathHelper.floor(client.player.z);
				WaypointStore store = Waypoints.store();
				for (Waypoint w : store.list(scope)) {
					store.remove(scope, w.id());
				}
				store.put(scope, WaypointStore.create("Base", baseX + 18, baseY, baseZ - 30, 0xF5A524));
				store.put(scope, WaypointStore.create("Mine", baseX - 25, baseY - 8, baseZ - 60, 0x5CB8FF));
				store.put(scope, WaypointStore.create("Far tower", baseX + 220, baseY + 20, baseZ - 900, 0xB98CFF));
				Waypoint hidden = WaypointStore.create("Secret", baseX, baseY, baseZ - 15, 0x6BD88A);
				hidden.setVisible(false);
				store.put(scope, hidden);
				Waypoints.save();
				// As if the server sent one through the Swoop server API:
				ServerApiClient.waypoints().put(new ServerWaypoint("spawn", "Spawn", baseX - 70, baseY, baseZ - 120, 0xFFE066, "world"));
				log("scope " + scope + ", " + store.list(scope).size() + " waypoints, file " + store.file());
				break;
			}
			case 90:
				client.setScreen(null);
				// Face north (towards -Z), looking slightly down at the landscape.
				client.player.yaw = 180;
				client.player.pitch = 5;
				break;
			case 140: shot(client, "waypoints-1-world"); break;
			case 150:
				client.setScreen(null);
				client.player.yaw = 200;
				client.player.pitch = -2;
				break;
			case 190: shot(client, "waypoints-2-world-far"); break;
			case 200: client.player.sendChatMessage("/kill"); break;
			case 240:
				log("after /kill: screen " + name(client) + ", death waypoint " + find(scope, Waypoint.Kind.DEATH));
				shot(client, "waypoints-3-death-screen");
				client.player.requestRespawn();
				break;
			case 300: client.setScreen(new WaypointListScreen(null)); break;
			case 330: shot(client, "waypoints-4-list-swoop"); break;
			case 340: {
				// Exactly what the game does when a key goes down: the binding sees a press.
				client.setScreen(null);
				int code = Waypoints.ADD_KEY.getCode();
				KeyBinding.setKeyPressed(code, true);
				KeyBinding.onKeyPressed(code);
				break;
			}
			case 342: KeyBinding.setKeyPressed(Waypoints.ADD_KEY.getCode(), false); break;
			case 370:
				log("add key opened: " + name(client));
				shot(client, "waypoints-5-add-swoop");
				break;
			case 380:
				client.setScreen(null);
				Theme.set(UiTheme.CLASSIC);
				client.setScreen(new WaypointListScreen(null));
				break;
			case 410: shot(client, "waypoints-6-list-classic"); break;
			case 420: {
				Waypoint base = null;
				for (Waypoint w : Waypoints.store().list(scope)) {
					if ("Base".equals(w.name())) {
						base = w;
					}
				}
				client.setScreen(new WaypointEditScreen(null, scope, base, false));
				break;
			}
			case 450: shot(client, "waypoints-7-edit-classic"); break;
			case 460:
				client.setScreen(null);
				Theme.set(UiTheme.SWOOP);
				log("saved waypoints in " + Waypoints.store().file() + ": " + Waypoints.store().savedCount(scope));
				client.scheduleStop();
				break;
			default:
				break;
		}
	}

	private static String find(String scope, Waypoint.Kind kind) {
		for (Waypoint w : Waypoints.store().list(scope)) {
			if (w.kind() == kind) {
				return w.toString();
			}
		}
		return "none";
	}

	private static String name(MinecraftClient client) {
		if (client.currentScreen instanceof DeathScreen) {
			return "DeathScreen";
		}
		return client.currentScreen == null ? "no screen" : client.currentScreen.getClass().getSimpleName();
	}

	private static void shot(MinecraftClient client, String name) {
		Shots.save(client, name + ".png");
		log("saved " + name);
	}

	private static void log(String msg) {
		SwoopMod.LOGGER.info("[waypoint-shots] {}", msg);
	}
}
