package com.swoopclient.mc.dev;

import com.swoopclient.common.menus.MenuItem;
import com.swoopclient.common.waypoints.Waypoint;
import com.swoopclient.common.waypoints.WaypointStore;
import com.swoopclient.mc.core.SwoopCore;
import com.swoopclient.mc.menus.Shortcuts;
import com.swoopclient.mc.platform.Mc;
import com.swoopclient.mc.platform.Opts;
import com.swoopclient.mc.waypoints.WaypointEditScreen;
import com.swoopclient.mc.waypoints.WaypointListScreen;
import com.swoopclient.mc.waypoints.Waypoints;
import net.minecraft.client.Minecraft;
import net.minecraft.client.gui.screens.TitleScreen;

/**
 * Dev builds only ({@code SWOOP_MODERN_SHOTS=waypoints:host:port}, a server running Swoop
 * Beacon with waypoints): joins, adds one of the player's own, and shows them in the world, the
 * list and the edit screen. Logs "SWOOP-WAYPOINTS ..." with what the store holds.
 */
final class WaypointShots {
	private final String server;
	private int step;
	private int sub;

	WaypointShots(String server) {
		this.server = server;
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
				step++;
				String scope = Waypoints.scope(client);
				Waypoint home = WaypointStore.create("Home", 8, DevShots.GROUND, 14, 0x7CD992);
				Waypoints.store().put(scope, home);
				Waypoints.save();
				Mc.command("tp @s 4 " + DevShots.GROUND + " -12");
				Mc.setRotation(client.player, 0, -8);
				SwoopCore.LOG.info("SWOOP-WAYPOINTS scope={} all={}", scope, Waypoints.current(client));
				sub = 0;
				return "";
			case 2:
				if (sub++ < 40) {
					Mc.setRotation(client.player, 0, -8);
					return "";
				}
				step++;
				return "waypoints-world";
			case 3:
				Mc.setScreen(new WaypointListScreen(null));
				step++;
				return "waypoints-list";
			case 4: {
				String scope2 = Waypoints.scope(client);
				Mc.setScreen(new WaypointEditScreen(null, scope2, Waypoints.store().list(scope2).get(0), false));
				step++;
				return "waypoints-edit";
			}
			case 5: // Better F3: Swoop's, vanilla's, then Swoop's with reduced debug info
				Mc.setScreen(null);
				Waypoints.store().remove(Waypoints.scope(client), findHome(client));
				Waypoints.save();
				com.swoopclient.mc.debug.BetterF3.module.setUserEnabled(true);
				f3(client, true);
				step++;
				return "f3-swoop";
			case 6:
				com.swoopclient.mc.debug.BetterF3.module.setUserEnabled(false);
				step++;
				return "f3-vanilla";
			case 7:
				com.swoopclient.mc.debug.BetterF3.module.setUserEnabled(true);
				Opts.setReducedDebugInfo(true);
				step++;
				return "f3-reduced";
			default:
				Opts.setReducedDebugInfo(false);
				f3(client, false);
				return null;
		}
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

	private static String findHome(Minecraft client) {
		for (Waypoint w : Waypoints.current(client)) {
			if ("Home".equals(w.name())) {
				return w.id();
			}
		}
		return "";
	}
}
