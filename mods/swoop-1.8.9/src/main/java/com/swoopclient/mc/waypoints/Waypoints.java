package com.swoopclient.mc.waypoints;

import com.swoopclient.common.Category;
import com.swoopclient.common.Module;
import com.swoopclient.common.Modules;
import com.swoopclient.common.serverapi.ServerWaypoint;
import com.swoopclient.common.serverapi.ServerWaypoints;
import com.swoopclient.common.settings.BoolSetting;
import com.swoopclient.common.waypoints.Scope;
import com.swoopclient.common.waypoints.Waypoint;
import com.swoopclient.common.waypoints.WaypointColors;
import com.swoopclient.common.waypoints.WaypointStore;
import com.swoopclient.mc.SwoopMod;
import com.swoopclient.mc.core.Mc;
import com.swoopclient.mc.serverapi.ServerApiClient;
import net.minecraft.client.MinecraftClient;
import net.minecraft.client.gui.screen.DeathScreen;
import net.minecraft.client.network.ServerInfo;
import net.minecraft.client.option.KeyBinding;
import net.minecraft.server.integrated.IntegratedServer;
import net.minecraft.util.math.MathHelper;
import org.lwjgl.input.Keyboard;

import java.io.File;
import java.io.IOException;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;

/**
 * Waypoints: the module, its keys and where they're stored. Server waypoints come from the
 * Swoop server API ({@link ServerApiClient#waypoints()}) and are shown alongside the player's.
 * <p>
 * Waypoints belong to a {@link Scope}: one server (or singleplayer world) and dimension.
 * <p>
 * When a server turns the module off, the player's own waypoints are hidden but the server's
 * still show (it's the server that sent them); when the player turns it off, nothing shows.
 */
public final class Waypoints {
	private Waypoints() {
	}

	public static final KeyBinding ADD_KEY = new KeyBinding("Add waypoint here", Keyboard.KEY_B, "Swoop");
	public static final KeyBinding LIST_KEY = new KeyBinding("Open waypoints", Keyboard.KEY_M, "Swoop");

	private static Module module;
	private static BoolSetting deathWaypoints;
	private static BoolSetting beams;
	private static BoolSetting distance;
	private static WaypointStore store;

	/** The server address from the last connect, for joins that have no server-list entry (e.g. --server). */
	private static String lastConnectAddress;
	private static boolean deathRecorded;
	private static boolean inWorld;
	/** Set (from any thread) when the server's waypoints change; applied on the next tick. */
	private static volatile boolean serverDirty = true;
	private static boolean listening;

	/** Called once from SwoopMod, before the config is read. */
	public static Module register(Modules modules) {
		module = modules.register(new Module("waypoints", "Waypoints", Category.QOL, true)
				.describe("Mark places with a beam. B adds one, M lists them."));
		deathWaypoints = module.add(new BoolSetting("deathWaypoints", "Mark where you die", true));
		beams = module.add(new BoolSetting("beams", "Beams", true));
		distance = module.add(new BoolSetting("distance", "Show distance", true));
		return module;
	}

	public static Module module() {
		return module;
	}

	/** The player's own waypoints show, and can be added (on, and not blocked by the server). */
	public static boolean active() {
		return module != null && module.isActive();
	}

	/** Server waypoints show: the player hasn't turned the module off (a server block doesn't hide them). */
	public static boolean serverWaypointsShown() {
		return module != null && module.isUserEnabled();
	}

	static boolean beams() {
		return beams == null || beams.isOn();
	}

	static boolean showDistance() {
		return (distance == null || distance.isOn()) && !Mc.positionHidden(MinecraftClient.getInstance());
	}

	public static synchronized WaypointStore store() {
		if (store == null) {
			File file = new File(com.swoopclient.mc.core.Platform.configDir(), "swoop-waypoints.json");
			store = new WaypointStore(file);
			store.load();
		}
		return store;
	}

	public static void save() {
		try {
			store().save();
		} catch (IOException e) {
			SwoopMod.LOGGER.warn("Could not save waypoints", e);
		}
	}

	/** The current server or world and dimension, or null outside a world. */
	public static String scope(MinecraftClient client) {
		if (client.world == null || client.player == null) {
			return null;
		}
		int dim = client.player.dimension;
		IntegratedServer server = client.getServer();
		Object owner;
		String name;
		if (server != null) {
			owner = server;
			name = server.getLevelName();
		} else {
			ServerInfo entry = client.getCurrentServerEntry();
			owner = entry;
			name = serverAddress(client);
		}
		// Asked every frame while drawing: built again only when what it's made of changes.
		if (scope == null || owner != scopeOwner || name != scopeName || dim != scopeDimension) {
			scope = server != null ? Scope.world(name, dim) : Scope.server(name, dim);
			scopeOwner = owner;
			scopeName = name;
			scopeDimension = dim;
		}
		return scope;
	}

	/** The last scope worked out and what it was made from (the world or server, its name, the dimension). */
	private static Object scopeOwner;
	private static Object scopeName;
	private static int scopeDimension;
	private static String scope;

	/** Every waypoint for where the player is now (empty outside a world). */
	public static List<Waypoint> current(MinecraftClient client) {
		String scope = scope(client);
		return scope == null ? Collections.<Waypoint>emptyList() : store().list(scope);
	}

	/** The waypoints to draw right now, following the module and server rules above. */
	static List<Waypoint> shown(MinecraftClient client) {
		boolean own = active();
		boolean server = serverWaypointsShown();
		List<Waypoint> out = SHOWN;
		out.clear();
		String scope = scope(client);
		if (scope == null) {
			return out;
		}
		store().collect(scope, out);
		for (int i = out.size() - 1; i >= 0; i--) {
			Waypoint w = out.get(i);
			if (!(w.visible() && (w.kind() == Waypoint.Kind.SERVER ? server : own))) {
				out.remove(i);
			}
		}
		return out;
	}

	/** {@link #shown}'s list, refilled each frame (render thread). */
	private static final List<Waypoint> SHOWN = new ArrayList<Waypoint>();

	/** Copy the server's waypoints into the store (on the client thread). */
	private static void syncServerWaypoints() {
		ServerWaypoints source = ServerApiClient.waypoints();
		if (!listening) {
			listening = true;
			source.addListener(new ServerWaypoints.Listener() {
				@Override
				public void waypointsChanged(ServerWaypoints waypoints) {
					serverDirty = true;
				}
			});
		}
		if (!serverDirty) {
			return;
		}
		serverDirty = false;
		WaypointStore s = store();
		s.clearServer();
		for (ServerWaypoint w : source.all()) {
			s.putServer(w.id, w.name, w.x, w.y, w.z, w.color, Scope.dimensionOf(w.world));
		}
	}

	// ---------- the game ----------

	/** The joined server's address, or null in singleplayer. */
	public static String serverAddress(MinecraftClient client) {
		if (client.getServer() != null) {
			return null;
		}
		ServerInfo entry = client.getCurrentServerEntry();
		return entry != null && entry.address != null ? entry.address : lastConnectAddress;
	}

	/** Every connection attempt (mixin); not for other callers. */
	public static void onConnect(String host, int port) {
		lastConnectAddress = port == 25565 ? host : host + ":" + port;
	}

	/** A waypoint at the player's feet, ready to name (not added yet). */
	static Waypoint here(MinecraftClient client, String scope) {
		int n = store().savedCount(scope);
		return WaypointStore.create("Waypoint " + (n + 1),
				MathHelper.floor(client.player.x), MathHelper.floor(client.player.y), MathHelper.floor(client.player.z),
				WaypointColors.forIndex(n));
	}

	/** Every client tick (from the waypoints mixin). */
	public static void tick(MinecraftClient client) {
		if (com.swoopclient.mc.core.BuildFlags.DEV) com.swoopclient.mc.dev.WaypointDevHooks.tick(client);
		boolean nowInWorld = client.world != null && client.player != null;
		if (inWorld && !nowInWorld) {
			store().clearServer(); // server waypoints end with the connection
			deathRecorded = false;
		}
		inWorld = nowInWorld;
		syncServerWaypoints();

		if (!nowInWorld) {
			drain();
			return;
		}
		String scope = scope(client);

		// Death: one waypoint where you died, replacing the last one in this world and dimension.
		boolean dead = client.currentScreen instanceof DeathScreen || client.player.getHealth() <= 0;
		if (dead && !deathRecorded) {
			deathRecorded = true;
			if (active() && deathWaypoints.isOn()) {
				store().setDeath(scope, MathHelper.floor(client.player.x), MathHelper.floor(client.player.y), MathHelper.floor(client.player.z));
				save();
			}
		} else if (!dead) {
			deathRecorded = false;
		}

		while (ADD_KEY.wasPressed()) {
			if (active() && client.currentScreen == null) {
				client.setScreen(new WaypointEditScreen(null, scope, here(client, scope), true));
			}
		}
		while (LIST_KEY.wasPressed()) {
			if (serverWaypointsShown() && client.currentScreen == null) {
				client.setScreen(new WaypointListScreen(null));
			}
		}
	}

	private static void drain() {
		while (ADD_KEY.wasPressed()) {
			// presses outside a world do nothing
		}
		while (LIST_KEY.wasPressed()) {
			// presses outside a world do nothing
		}
	}
}
