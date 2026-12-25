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
import com.swoopclient.mc.core.SwoopCore;
import com.swoopclient.mc.core.loader.LoaderImpl;
import com.swoopclient.mc.platform.Mc;
import com.swoopclient.mc.serverapi.ServerApiClient;
import com.swoopclient.mc.platform.Keys;
import net.minecraft.client.KeyMapping;
import net.minecraft.client.Minecraft;
import net.minecraft.client.gui.screens.DeathScreen;
import net.minecraft.client.multiplayer.ServerData;
import net.minecraft.util.Mth;

import java.io.File;
import java.io.IOException;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;

/**
 * Waypoints (as on 1.8.9): the module, its keys (in Controls) and where they're stored
 * ({@code config/swoop-waypoints.json}, shared format). Server waypoints come from Swoop
 * Core's Server API ({@link ServerApiClient#waypoints()}) and show alongside the player's.
 * Waypoints belong to a {@link Scope}: one server (or singleplayer world) and dimension.
 * When a server turns the module off, the player's own waypoints hide but the server's still
 * show; when the player turns it off, nothing shows. Left to Xaero's Minimap or JourneyMap when
 * one is installed.
 */
public final class Waypoints {
	public static final KeyMapping ADD_KEY = Mc.key("Add waypoint here", Keys.B);
	public static final KeyMapping LIST_KEY = Mc.key("Open waypoints", Keys.M);

	private static Module module;
	private static BoolSetting deathWaypoints;
	private static BoolSetting beams;
	private static BoolSetting distance;
	private static WaypointStore store;
	private static boolean deathRecorded;
	private static boolean inWorld;
	private static volatile boolean serverDirty = true;
	private static boolean listening;

	private Waypoints() {
	}

	public static void register(Modules modules) {
		module = modules.register(new Module("waypoints", "Waypoints", Category.QOL, true)
				.describe("Mark places with a beam. B adds one, M lists them."));
		deathWaypoints = module.add(new BoolSetting("deathWaypoints", "Mark where you die", true));
		beams = module.add(new BoolSetting("beams", "Beams", true));
		distance = module.add(new BoolSetting("distance", "Show distance", true));
		SwoopCore.addKey(ADD_KEY);
		SwoopCore.addKey(LIST_KEY);
	}

	public static Module module() {
		return module;
	}

	/** The player's own waypoints show and can be added (on, not blocked, not left to a minimap). */
	public static boolean active() {
		return module != null && module.isActive();
	}

	/** Server waypoints show unless the player turned the module off (a server block doesn't hide them). */
	public static boolean serverWaypointsShown() {
		return module != null && module.isUserEnabled() && module.providedBy() == null;
	}

	static boolean beams() {
		return beams.isOn();
	}

	static boolean showDistance() {
		return distance.isOn() && !Mc.positionHidden();
	}

	public static synchronized WaypointStore store() {
		if (store == null) {
			store = new WaypointStore(new File(LoaderImpl.configDir().toFile(), "swoop-waypoints.json"));
			store.load();
		}
		return store;
	}

	public static void save() {
		try {
			store().save();
		} catch (IOException e) {
			SwoopCore.LOG.warn("Could not save waypoints", e);
		}
	}

	/** The dimension as the number the shared store uses (custom dimensions get a stable number of their own). */
	/** The last dimension worked out, by its (interned) key: asked every frame while drawing. */
	private static Object dimensionKey;
	private static int dimension;

	public static int dimension(Minecraft client) {
		//? if >=1.16 {
		Object key = client.level.dimension();
		//?} else {
		/*Object key = client.level.dimension.getType();
		*///?}
		if (key != dimensionKey) {
			//? if >=1.21.11 {
			String id = client.level.dimension().identifier().toString();
			//?} else if >=1.16 {
			/*String id = client.level.dimension().location().toString();
			*///?} else {
			/*String id = net.minecraft.world.level.dimension.DimensionType.getName(client.level.dimension.getType()).toString();
			*///?}
			Integer known = Scope.dimensionOf(id);
			dimension = known != null ? known : 100 + Math.abs(id.hashCode() % 100000);
			dimensionKey = key;
		}
		return dimension;
	}

	/** The last scope worked out and what it was made from (the world or server, its name, the dimension). */
	private static Object scopeOwner;
	private static Object scopeName;
	private static int scopeDimension;
	private static String scope;

	/** The current server or world and dimension, or null outside a world. */
	public static String scope(Minecraft client) {
		if (client.level == null || client.player == null) {
			return null;
		}
		int dim = dimension(client);
		Object owner;
		String name;
		if (client.getSingleplayerServer() != null) {
			owner = client.getSingleplayerServer();
			//? if >=1.16 {
			name = client.getSingleplayerServer().getWorldData().getLevelName();
			//?} else {
			/*name = client.getSingleplayerServer().getLevelName();
			*///?}
		} else {
			ServerData entry = client.getCurrentServer();
			owner = entry;
			name = entry != null ? entry.ip : null;
		}
		if (scope == null || owner != scopeOwner || name != scopeName || dim != scopeDimension) {
			scope = client.getSingleplayerServer() != null ? Scope.world(name, dim) : Scope.server(name != null ? name : "unknown", dim);
			scopeOwner = owner;
			scopeName = name;
			scopeDimension = dim;
		}
		return scope;
	}

	public static List<Waypoint> current(Minecraft client) {
		String scope = scope(client);
		return scope == null ? Collections.<Waypoint>emptyList() : store().list(scope);
	}

	/** The waypoints to draw right now, following the module and server rules above. */
	static List<Waypoint> shown(Minecraft client) {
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

	private static void syncServerWaypoints() {
		ServerWaypoints source = ServerApiClient.waypoints();
		if (!listening) {
			listening = true;
			source.addListener(w -> serverDirty = true);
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

	/** A waypoint at the player's feet, ready to name (not added yet). */
	static Waypoint here(Minecraft client, String scope) {
		int n = store().savedCount(scope);
		return WaypointStore.create("Waypoint " + (n + 1), Mth.floor(Mc.x(client.player)), Mth.floor(Mc.y(client.player)),
				Mth.floor(Mc.z(client.player)), WaypointColors.forIndex(n));
	}

	public static void tick(Minecraft client) {
		boolean nowInWorld = client.level != null && client.player != null;
		if (inWorld && !nowInWorld) {
			store().clearServer(); // server waypoints end with the connection
			deathRecorded = false;
		}
		inWorld = nowInWorld;
		syncServerWaypoints();
		if (!nowInWorld) {
			while (ADD_KEY.consumeClick()) {
				// nothing to do outside a world
			}
			while (LIST_KEY.consumeClick()) {
				// nothing to do outside a world
			}
			return;
		}
		String scope = scope(client);
		boolean dead = Mc.screen() instanceof DeathScreen || client.player.getHealth() <= 0;
		if (dead && !deathRecorded) {
			deathRecorded = true;
			if (active() && deathWaypoints.isOn()) {
				store().setDeath(scope, Mth.floor(Mc.x(client.player)), Mth.floor(Mc.y(client.player)), Mth.floor(Mc.z(client.player)));
				save();
			}
		} else if (!dead) {
			deathRecorded = false;
		}
		while (ADD_KEY.consumeClick()) {
			if (active() && Mc.screen() == null) {
				Mc.setScreen(new WaypointEditScreen(null, scope, here(client, scope), true));
			}
		}
		while (LIST_KEY.consumeClick()) {
			if (serverWaypointsShown() && Mc.screen() == null) {
				Mc.setScreen(new WaypointListScreen(null));
			}
		}
	}
}
