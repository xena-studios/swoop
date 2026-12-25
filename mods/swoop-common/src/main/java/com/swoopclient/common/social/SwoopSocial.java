package com.swoopclient.common.social;

import com.swoopclient.common.cosmetics.PlayerCosmetics;
import com.swoopclient.common.cosmetics.RemoteCosmetics;
import com.swoopclient.common.emote.Emote;
import com.swoopclient.common.emote.Emotes;
import com.swoopclient.common.net.UrlHttp;

import java.io.File;
import java.util.Collection;
import java.util.UUID;

/**
 * The one object a version's mod holds for Swoop Core's social side (docs/core-social.md):
 * other players' cosmetics and badges from Swoop's public lookup, and friend toasts and invites
 * from the launcher's bridge. Network work runs on daemon threads; every method here only reads
 * memory and returns at once. Call {@link #tick} and {@link #nextToast} from the client thread.
 */
public final class SwoopSocial {
	public static final String DEFAULT_API = "https://api.swoopclient.com";
	/** Overrides the API when there's no bridge file (development). */
	public static final String API_PROPERTY = "swoop.api";

	private static final long STATUS_MS = 15000;

	private final RemoteCosmetics remote;
	private final BridgeClient bridge;
	private final Friends friends = new Friends();
	private final FriendToasts toasts = new FriendToasts();
	private final Emotes emotes = new Emotes();
	private volatile String server;
	/** What the last reply or invite did (set on the bridge thread too), and when. */
	private volatile String status;
	private volatile long statusAt;

	SwoopSocial(RemoteCosmetics remote, BridgeClient bridge) {
		this.remote = remote;
		this.bridge = bridge;
	}

	/**
	 * Starts the cosmetics lookup and, when the launcher left a bridge file, the bridge.
	 *
	 * @param client sent to the launcher in {@code hello}: {@code "swoop-core 0.1.0 (1.8.9)"}
	 */
	public static SwoopSocial start(File gameDir, String client) {
		BridgeFile bf = BridgeFile.read(gameDir);
		String api = apiBase(bf, System.getProperty(API_PROPERTY));
		File cache = new File(new File(new File(gameDir, "swoop"), "cache"), "cosmetics");
		RemoteCosmetics remote = new RemoteCosmetics(api, cache, new UrlHttp(RemoteCosmetics.MAX_ANSWER_BYTES * 2));
		remote.start();
		// The bridge client keeps looking for the file, so a launcher that writes it late is found.
		BridgeClient bridge = new BridgeClient(gameDir, client);
		bridge.start();
		return new SwoopSocial(remote, bridge);
	}

	/** The bridge file's API, else the system property's, else Swoop's. */
	static String apiBase(BridgeFile bf, String property) {
		if (bf != null && bf.api() != null) {
			return bf.api();
		}
		if (property != null) {
			String p = property.trim();
			if (p.startsWith("https://") || p.startsWith("http://")) {
				return p;
			}
		}
		return DEFAULT_API;
	}

	/** Once a client tick: applies what came over the bridge and turns it into toasts. */
	public void tick(long nowMs) {
		emotes.tick(nowMs);
		if (bridge == null) {
			return;
		}
		for (SocialEvent e : bridge.drain()) {
			if (e.type() == SocialEvent.Type.EMOTE) {
				emotes.start(RemoteCosmetics.uuid(e.from()), Emote.byId(e.id()), nowMs);
				continue;
			}
			friends.apply(e);
			toasts.accept(e, nowMs);
		}
	}

	/**
	 * The players in view, those in the world before the tab list's; unknown or stale ones are
	 * looked up in batches.
	 */
	public void seen(Collection<UUID> uuids, long nowMs) {
		remote.seen(uuids, nowMs);
	}

	/** Cosmetics and badges are both off (by the player or the server): nobody is looked up. */
	public void seeNobody() {
		remote.forgetPlayers();
	}

	/** What this player wears, or null while it isn't known yet. */
	public PlayerCosmetics cosmetics(UUID uuid) {
		return remote.get(uuid);
	}

	/** The item's texture on disk, or null while it downloads. */
	public File texture(String itemId) {
		return remote.texture(itemId);
	}

	/**
	 * Whether to draw the Swoop badge. The lookup decides for anyone it lists (a player who turned
	 * "Show me as a Swoop user" off is listed without one, if they wear something). Friends also get
	 * the badge before the lookup has answered, or when it doesn't list them. You don't: the badge is
	 * off until you turn it on, so yours shows only once the lookup lists it.
	 */
	public boolean badge(UUID u) {
		if (u == null) {
			return false;
		}
		PlayerCosmetics p = remote.get(u);
		// NONE is the lookup's "not listed": it never stands for a listed player.
		if (p != null && p != PlayerCosmetics.NONE) {
			return p.badge();
		}
		return friends.isFriend(u);
	}

	/** Who is playing an emote: yours and your friends'. */
	public Emotes emotes() {
		return emotes;
	}

	/** Plays your own emote and shows it to friends; false when it's too soon after the last. */
	public boolean emote(UUID you, Emote emote, long nowMs) {
		if (!emotes.startOwn(you, emote, nowMs)) {
			return false;
		}
		if (bridge != null) {
			bridge.emote(emote.id());
		}
		return true;
	}

	/** The next toast to show, or null. */
	public Toast nextToast() {
		return toasts.poll();
	}

	/**
	 * Asks the launcher to accept an invite. {@code handler} runs on the bridge thread: hand
	 * {@code join(server)} to the client thread and connect there.
	 */
	public void acceptInvite(String inviteId, JoinHandler handler) {
		if (bridge == null) {
			handler.failed(BridgeClient.NO_LAUNCHER);
			return;
		}
		bridge.acceptInvite(inviteId, handler);
	}

	/** Sends {@code text} to a friend through the launcher; {@link #status} says how it went. */
	public void reply(String friendUuid, final String name, String text) {
		String t = text == null ? "" : text.trim();
		if (t.isEmpty()) {
			return;
		}
		say("Sending...");
		BridgeClient.Result result = new BridgeClient.Result() {
			@Override
			public void done(boolean ok, String error) {
				say(ok ? "Sent to " + name + "." : error);
			}
		};
		if (bridge == null) {
			result.done(false, BridgeClient.NO_LAUNCHER);
			return;
		}
		bridge.reply(friendUuid, t, result);
	}

	/** Invites a friend to the server the game is on; {@link #status} says how it went. */
	public void invite(String friendUuid, final String name) {
		final String where = server;
		if (where == null) {
			return;
		}
		say("Inviting " + name + "...");
		BridgeClient.Result result = new BridgeClient.Result() {
			@Override
			public void done(boolean ok, String error) {
				say(ok ? "Invited " + name + " to " + where + "." : error);
			}
		};
		if (bridge == null) {
			result.done(false, BridgeClient.NO_LAUNCHER);
			return;
		}
		bridge.invite(friendUuid, result);
	}

	private void say(String what) {
		status = what;
		statusAt = System.currentTimeMillis();
	}

	/** What the last reply or invite did ("Sent to Rook.", or why not), for a while; or null. */
	public String status() {
		String s = status;
		return s != null && System.currentTimeMillis() - statusAt < STATUS_MS ? s : null;
	}

	/** The server the game joined (as typed), or null when it left one or opened a world. */
	public void reportServer(String address) {
		if (address == null && server == null) {
			return;
		}
		server = address;
		if (bridge != null) {
			bridge.reportServer(address);
		}
	}

	/** The server the game is on (as typed), or null in singleplayer and the menus. */
	public String server() {
		return server;
	}

	/** A toast of the mod's own, e.g. why an invite couldn't be accepted. */
	public void notice(String title, String body) {
		toasts.notice(title, body);
	}

	/** Goes up whenever cosmetics data or a texture changes. */
	public int generation() {
		return remote.generation();
	}

	/** Whether the launcher's bridge is connected. */
	public boolean bridged() {
		return bridge != null && bridge.connected();
	}

	/** The friends list from the launcher (empty without one, or when not signed in). */
	public Friends friends() {
		return friends;
	}

	public void stop() {
		remote.stop();
		if (bridge != null) {
			bridge.stop();
		}
	}
}
