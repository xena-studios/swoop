package com.swoopclient.common.serverapi;

import com.swoopclient.common.Module;
import com.swoopclient.common.Modules;
import com.swoopclient.common.ServerPolicy;

import java.nio.charset.Charset;
import java.util.ArrayList;
import java.util.Collections;
import java.util.EnumMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

/**
 * The client side of every server API Swoop speaks, with no Minecraft code: Swoop's own
 * ({@code swoop:main}), Badlion's mod API and Lunar's Apollo. Each source's "turn these
 * modules off" is kept separately and merged, so the strictest rule wins; everything is
 * forgotten when the player leaves the server.
 *
 * <p>The game calls {@link #onJoin}, {@link #onPayload} and {@link #onDisconnect} on the
 * client thread; {@link Listener} gets the results.
 */
public final class ServerApi {
	/** What the game shows the player. */
	public interface Listener {
		/** The server turned modules off or back on. {@code disabled} names the modules now off. */
		void policyChanged(List<Module> disabled);

		void notification(Notification notification);
	}

	/** Told when a server suggests a profile: at most once per connection. Optional. */
	public interface ProfileHintListener {
		void profileHint(String profile);
	}

	private static final Charset UTF_8 = Charset.forName("UTF-8");
	/** Notifications a server may show in any {@link #NOTIFY_WINDOW_MS}; more are dropped. */
	static final int NOTIFY_BURST = 5;
	static final long NOTIFY_WINDOW_MS = 10000;

	private volatile ProfileHintListener profileHints;
	private String suggestedProfile;
	/** The server's profile hint has been passed on: one per connection, later ones are ignored. */
	private boolean hintTaken;
	/** When recent notifications arrived (millis), oldest first. */
	private final java.util.ArrayDeque<Long> recentNotifications = new java.util.ArrayDeque<Long>();
	/** Millisecond clock; tests replace it. */
	java.util.function.LongSupplier clock = new java.util.function.LongSupplier() {
		@Override
		public long getAsLong() {
			return System.nanoTime() / 1000000L;
		}
	};

	private final Modules modules;
	private final Listener listener;
	private final ServerWaypoints waypoints = new ServerWaypoints();
	private final Map<PolicySource, Set<String>> bySource = new EnumMap<PolicySource, Set<String>>(PolicySource.class);
	private final ApolloCompat apollo = new ApolloCompat();
	private Set<String> lastDisabled = Collections.emptySet();

	public ServerApi(Modules modules, Listener listener) {
		this.modules = modules;
		this.listener = listener;
	}

	/** Channels to {@code REGISTER} after joining, so Bukkit servers will send on them. */
	public static List<String> channels() {
		List<String> out = new ArrayList<String>();
		out.add(SwoopProtocol.CHANNEL);
		out.add(BadlionCompat.CHANNEL);
		out.add(ApolloCompat.CHANNEL);
		out.add(ApolloCompat.JSON_CHANNEL);
		return out;
	}

	/** The {@code REGISTER} payload: channel names separated by NUL. */
	public static byte[] registerPayload() {
		StringBuilder sb = new StringBuilder();
		for (String c : channels()) {
			if (sb.length() > 0) {
				sb.append('\0');
			}
			sb.append(c);
		}
		return sb.toString().getBytes(UTF_8);
	}

	/** Waypoints the current server sent; the waypoints module draws these. */
	public ServerWaypoints waypoints() {
		return waypoints;
	}

	/** Joined a server: start from a clean slate. Returns the hello to send on {@link SwoopProtocol#CHANNEL}. */
	public byte[] onJoin(String swoopVersion, String minecraftVersion) {
		reset();
		List<String> ids = new ArrayList<String>();
		for (Module m : modules.all()) {
			ids.add(m.id());
		}
		return SwoopProtocol.hello(swoopVersion, minecraftVersion, ids);
	}

	public void onDisconnect() {
		reset();
	}

	public void setProfileHintListener(ProfileHintListener l) {
		profileHints = l;
	}

	/** The profile the current server suggests, or null. */
	public String suggestedProfile() {
		return suggestedProfile;
	}

	private void reset() {
		bySource.clear();
		apollo.reset();
		waypoints.clear();
		lastDisabled = Collections.emptySet();
		modules.applyPolicy(ServerPolicy.NONE);
		suggestedProfile = null;
		hintTaken = false;
		recentNotifications.clear();
	}

	/** A plugin message arrived. Returns whether it was for one of the server APIs. */
	public boolean onPayload(String channel, byte[] payload) {
		if (SwoopProtocol.CHANNEL.equals(channel)) {
			SwoopProtocol.Message m = SwoopProtocol.decode(payload);
			if (m != null) {
				swoop(m);
			}
			return true;
		}
		if (BadlionCompat.handles(channel)) {
			Set<String> disabled = BadlionCompat.disabled(payload);
			if (disabled != null) {
				setSource(PolicySource.BADLION, disabled);
			}
			return true;
		}
		if (ApolloCompat.handles(channel)) {
			if (apollo.read(channel, payload)) {
				setSource(PolicySource.APOLLO, apollo.disabledSwoopModules());
				for (Notification n : apollo.takeNotifications()) {
					notify(n);
				}
			}
			return true;
		}
		return false;
	}

	private void swoop(SwoopProtocol.Message m) {
		if (m.type.equals("policy")) {
			setSource(PolicySource.SWOOP, m.disabled);
			// Switching profiles rewrites the player's settings: a server gets one suggestion per
			// connection, so it can't flip them back and forth.
			String hint = m.profile;
			if (hint != null && !hintTaken) {
				hintTaken = true;
				suggestedProfile = hint;
				ProfileHintListener l = profileHints;
				if (l != null) {
					l.profileHint(hint);
				}
			}
		} else if (m.type.equals("notify")) {
			notify(m.notification);
		} else if (m.type.equals("waypoint.add")) {
			waypoints.put(m.waypoint);
		} else if (m.type.equals("waypoint.remove")) {
			waypoints.remove(m.waypointId);
		} else if (m.type.equals("waypoint.clear")) {
			waypoints.clear();
		}
	}

	/** Pass a server notification on, unless this server has sent too many lately. */
	private void notify(Notification n) {
		long now = clock.getAsLong();
		while (!recentNotifications.isEmpty() && now - recentNotifications.peekFirst() >= NOTIFY_WINDOW_MS) {
			recentNotifications.pollFirst();
		}
		if (recentNotifications.size() >= NOTIFY_BURST) {
			return;
		}
		recentNotifications.addLast(now);
		listener.notification(n);
	}

	private void setSource(PolicySource source, Set<String> disabled) {
		bySource.put(source, new LinkedHashSet<String>(disabled));
		ServerPolicy merged = ServerPolicy.NONE;
		for (Set<String> ids : bySource.values()) {
			merged = merged.merge(new ServerPolicy(ids));
		}
		modules.applyPolicy(merged);

		// Tell the player only about modules that exist here and that the server may block.
		Set<String> now = new LinkedHashSet<String>();
		List<Module> blocked = new ArrayList<Module>();
		for (Module m : modules.all()) {
			if (m.isBlockedByServer()) {
				now.add(m.id());
				blocked.add(m);
			}
		}
		if (!now.equals(lastDisabled)) {
			lastDisabled = now;
			listener.policyChanged(blocked);
		}
	}

	/** Which server APIs turned this module off (empty if none): for "Disabled by server (…)". */
	public List<PolicySource> blockedBy(String moduleId) {
		List<PolicySource> out = new ArrayList<PolicySource>();
		for (Map.Entry<PolicySource, Set<String>> e : bySource.entrySet()) {
			if (e.getValue().contains(moduleId)) {
				out.add(e.getKey());
			}
		}
		return out;
	}

	/** Why the server turned this module off, e.g. "Disabled by server (Lunar Apollo)", or null. */
	public String blockedReason(Module module) {
		if (!module.isBlockedByServer()) {
			return null;
		}
		List<PolicySource> sources = blockedBy(module.id());
		if (sources.isEmpty()) {
			return "Disabled by server";
		}
		StringBuilder sb = new StringBuilder("Disabled by server (");
		for (int i = 0; i < sources.size(); i++) {
			sb.append(i == 0 ? "" : ", ").append(sources.get(i).label());
		}
		return sb.append(')').toString();
	}
}
