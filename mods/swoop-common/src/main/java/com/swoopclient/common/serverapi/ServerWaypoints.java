package com.swoopclient.common.serverapi;

import java.util.ArrayList;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.CopyOnWriteArrayList;

/**
 * Waypoints the current server sent. The waypoints module renders {@link #all()} and can
 * {@link #addListener listen} for changes. Cleared when the player leaves the server.
 */
public final class ServerWaypoints {
	/** Told whenever the server's waypoints change. */
	public interface Listener {
		void waypointsChanged(ServerWaypoints waypoints);
	}

	/** Most waypoints one server can place; each one is drawn every frame. */
	public static final int MAX = 256;

	private final Map<String, ServerWaypoint> byId = new LinkedHashMap<String, ServerWaypoint>();
	private final List<Listener> listeners = new CopyOnWriteArrayList<Listener>();

	public synchronized List<ServerWaypoint> all() {
		return Collections.unmodifiableList(new ArrayList<ServerWaypoint>(byId.values()));
	}

	public void addListener(Listener listener) {
		listeners.add(listener);
	}

	/** Adds or replaces a waypoint. A new one past {@link #MAX} is ignored. */
	public void put(ServerWaypoint waypoint) {
		synchronized (this) {
			if (byId.size() >= MAX && !byId.containsKey(waypoint.id)) {
				return;
			}
			byId.put(waypoint.id, waypoint);
		}
		changed();
	}

	public void remove(String id) {
		boolean removed;
		synchronized (this) {
			removed = byId.remove(id) != null;
		}
		if (removed) {
			changed();
		}
	}

	public void clear() {
		boolean had;
		synchronized (this) {
			had = !byId.isEmpty();
			byId.clear();
		}
		if (had) {
			changed();
		}
	}

	private void changed() {
		for (Listener l : listeners) {
			l.waypointsChanged(this);
		}
	}
}
