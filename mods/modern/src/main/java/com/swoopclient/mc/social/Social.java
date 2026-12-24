package com.swoopclient.mc.social;

import com.swoopclient.common.Brand;
import com.swoopclient.common.Category;
import com.swoopclient.common.Module;
import com.swoopclient.common.Modules;
import com.swoopclient.common.settings.BoolSetting;
import com.swoopclient.common.social.BridgeClient;
import com.swoopclient.common.social.FriendToasts;
import com.swoopclient.common.social.JoinHandler;
import com.swoopclient.common.social.SwoopSocial;
import com.swoopclient.common.social.Toast;
import com.swoopclient.mc.core.SwoopCore;
import com.swoopclient.mc.cosmetics.Cosmetics;
import com.swoopclient.mc.gui.SwoopSettingsScreen;
import com.swoopclient.mc.platform.Mc;
import com.swoopclient.mc.serverapi.Toasts;
import net.minecraft.client.KeyMapping;
import net.minecraft.client.Minecraft;

import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

/**
 * Swoop Core's social side in game (docs/core-social.md): holds the version-independent
 * {@link SwoopSocial} and wires its seven hooks. Other players' cosmetics go through
 * {@link com.swoopclient.mc.cosmetics.Cosmetics}, the badge through {@link Badges}; friend
 * toasts through Core's own toast path ({@link Toasts}, the game's toast list). Everything here
 * runs on the client thread.
 *
 * <p>Two modules, both server-blockable: {@code friendtoasts} (friend toasts, invites and the Friends page) and
 * {@code badges} (the Swoop badge by names). Other players' cosmetics follow the existing
 * {@code cosmetics} module.
 */
public final class Social {
	public static Module toasts;
	public static Module badges;
	/** On the Friend toasts page: keep toasts back while playing, until the pause menu or chat opens. */
	public static BoolSetting holdWhilePlaying;
	/**
	 * Accepts the invite on screen. No key by default (every free letter is some popular mod's):
	 * clicking the toast is the main way. Listed under "Swoop" in Controls.
	 */
	public static final KeyMapping ACCEPT = Mc.key("Accept friend invite", -1);
	/** Opens Swoop's panel on Friends. No key by default. */
	public static final KeyMapping OPEN_FRIENDS = Mc.key("Open friends", -1);

	private static SwoopSocial social;
	private static boolean stopped;
	private static long nextSeen;
	/** The invite toast showing now (its id, who sent it, the server), and until when its key works. */
	private static String inviteId;
	private static String inviteFrom;
	private static String inviteServer;
	private static long inviteUntil;
	/** The invite the prompt is open for (kept while the player decides, even past the toast). */
	private static String prompted;
	private static boolean accepting;
	/** What was reported last, so a reconnect to the same server is still reported once. */
	private static String reported;
	/** Whether the game was in a world last tick: leaving is seen here whichever way it happens. */
	private static boolean inWorld;
	/** What the last reply or invite from the Friends page did, for the page to show. */
	private static volatile String status;
	private static volatile long statusAt;

	private Social() {
	}

	public static void register(Modules modules) {
		toasts = modules.register(new Module("friendtoasts", "Friend toasts", Category.QOL, true)
				.describe("A note when a friend comes online, joins a server, messages or invites you. Needs the Swoop launcher."));
		holdWhilePlaying = toasts.add(new BoolSetting("holdwhileplaying", "Hide friend toasts while playing", false)
				.describe("Keep them until you open the pause menu or chat."));
		badges = modules.register(new Module("badges", "Swoop badges", Category.VISUAL, true)
				.describe("A small swoop next to the names of Swoop players, in the tab list and above their heads."));
		SwoopCore.addKey(ACCEPT);
		SwoopCore.addKey(OPEN_FRIENDS);
		SwoopCore.onTick(Social::tick);
	}

	/** The running social client, or null before the first tick (and after shutdown). */
	public static SwoopSocial get() {
		return social;
	}

	/** Hook 1: on the first tick, once the game folder is known. */
	private static void start(Minecraft client) {
		if (com.swoopclient.mc.core.BuildFlags.DEV) {
			com.swoopclient.mc.core.dev.SocialShots.prepare(client); // the two-player walk stands in for the launcher
		}
		social = SwoopSocial.start(client.gameDirectory, "swoop-core " + Brand.VERSION + " (" + Mc.gameVersion() + ")");
	}

	/** Hook 1: the game is closing. */
	public static void stop() {
		stopped = true;
		if (social != null) {
			social.stop();
			social = null;
		}
	}

	/** Hook 2, every client tick. */
	static void tick(Minecraft client) {
		if (stopped) {
			return;
		}
		if (social == null) {
			start(client);
		}
		long now = System.currentTimeMillis();
		boolean in = client.level != null;
		if (inWorld && !in) {
			left(); // hook 7: the game doesn't always tell the connection's listener when the player quits
		}
		inWorld = in;
		social.tick(now);
		if (now >= nextSeen) {
			nextSeen = now + 1000;
			if (Cosmetics.on() || badges.isActive()) {
				social.seen(seenPlayers(client), now);
			} else {
				social.seeNobody();
			}
		}
		Badges.ensureTexture();
		showToasts(client, now);
		while (ACCEPT.consumeClick()) {
			promptInvite();
		}
		while (OPEN_FRIENDS.consumeClick()) {
			if (Mc.screen() == null) {
				openFriends();
			}
		}
	}

	/** The players in the world, then the tab list's. */
	private static List<UUID> seenPlayers(Minecraft client) {
		List<UUID> out = new ArrayList<UUID>();
		if (client.level != null) {
			for (net.minecraft.world.entity.Entity e : Mc.players()) {
				if (e instanceof net.minecraft.world.entity.player.Player) {
					out.add(e.getUUID());
				}
			}
		}
		if (client.getConnection() != null) {
			for (net.minecraft.client.multiplayer.PlayerInfo info : client.getConnection().getOnlinePlayers()) {
				UUID id = profileId(info);
				if (id != null) {
					out.add(id);
				}
			}
		}
		return out;
	}

	private static UUID profileId(net.minecraft.client.multiplayer.PlayerInfo info) {
		//? if >=1.21.9 {
		return info.getProfile().id();
		//?} else {
		/*return info.getProfile().getId();
		*///?}
	}

	/**
	 * Hook 5: hands the next friend toast to Core's notices (the game's toast list, with its
	 * slot rules). Held back while the HUD is hidden, and while playing when "Hide friend toasts
	 * while playing" is on; dropped while the module is off or blocked.
	 */
	private static void showToasts(Minecraft client, long now) {
		boolean on = toasts != null && toasts.isActive();
		if (on && (Mc.hudHidden() || held(client))) {
			return;
		}
		Toast t;
		while ((t = social.nextToast()) != null) {
			if (!on) {
				continue;
			}
			String body = t.body();
			Runnable click = null;
			if (t.kind() == Toast.Kind.INVITE && t.inviteId() != null) {
				String key = null;
				if (!ACCEPT.isUnbound()) {
					key = Mc.keyLabel(ACCEPT);
					key = key.length() == 1 ? key.toUpperCase(java.util.Locale.ROOT) : key; // older versions say "j"
				}
				body = FriendToasts.inviteLine(t.body(), Mc.screen() != null, key);
				final String id = t.inviteId();
				inviteId = id;
				inviteUntil = now + t.durationMs();
				com.swoopclient.common.social.Friend from = t.friendUuid() == null ? null : social.friends().get(t.friendUuid());
				inviteFrom = from != null && from.name() != null ? from.name() : t.title().endsWith(" invited you")
						? t.title().substring(0, t.title().length() - " invited you".length()) : "your friend";
				inviteServer = t.body();
				click = () -> {
					if (id.equals(inviteId)) {
						promptInvite();
					}
				};
			} else if (t.kind() != Toast.Kind.NOTICE) {
				click = Social::openFriends;
			}
			Toasts.show(t.title(), body == null ? "" : body, t.durationMs(), click);
			SwoopCore.LOG.info("Swoop friend toast: {}", t);
		}
	}

	/**
	 * "Hide friend toasts while playing": in a world with no pause menu, chat or Swoop panel
	 * open, toasts wait (at most five; FriendToasts drops presence ones first).
	 */
	private static boolean held(Minecraft client) {
		if (holdWhilePlaying == null || !holdWhilePlaying.get() || client.level == null) {
			return false;
		}
		net.minecraft.client.gui.screens.Screen sc = Mc.screen();
		return !(sc instanceof net.minecraft.client.gui.screens.PauseScreen || sc instanceof net.minecraft.client.gui.screens.ChatScreen
				|| sc instanceof SwoopSettingsScreen);
	}

	/** Whether an invite toast is up (its key works). */
	public static boolean inviteShowing() {
		return inviteId != null && System.currentTimeMillis() <= inviteUntil;
	}

	/**
	 * Hook 6: the accept key while an invite toast is up opens a prompt ("Join Rook on
	 * pvp.example.net?", Join / Not now). Returns whether there was an invite to ask about.
	 */
	public static boolean promptInvite() {
		if (social == null || !inviteShowing() || accepting || toasts == null || !toasts.isActive()) {
			return false;
		}
		prompted = inviteId;
		String where = inviteServer == null || inviteServer.isEmpty() ? "their server" : inviteServer;
		Mc.confirm("Join " + inviteFrom + " on " + where + "?", "You'll leave the world you're in.", "Join", "Not now", Social::answer);
		return true;
	}

	/** The prompt's answer (its Join and Not now buttons). */
	public static void answer(boolean join) {
		Mc.setScreen(null);
		String id = prompted;
		prompted = null;
		if (join && id != null) {
			accept(id);
		}
	}

	/** Asks the launcher to accept the invite; on {@code join}, leaves the world and connects. */
	private static void accept(String id) {
		if (social == null || accepting) {
			return;
		}
		if (id.equals(inviteId)) {
			inviteId = null;
		}
		accepting = true;
		social.acceptInvite(id, new JoinHandler() {
			@Override
			public void join(final String server) {
				Mc.execute(() -> {
					accepting = false;
					SwoopCore.LOG.info("Swoop: joining a friend on {}", server);
					Mc.leaveWorld();
					Mc.connect(server);
				});
			}

			@Override
			public void failed(final String message) {
				Mc.execute(() -> {
					accepting = false;
					if (social != null) {
						social.notice("Couldn't join", message);
					}
				});
			}
		});
	}

	/** The invite whose toast is up: who sent it and the server (null for "their server"), or null. */
	public static String[] pendingInvite() {
		return inviteShowing() ? new String[] {inviteFrom, inviteServer} : null;
	}

	// ------------------------------------------------------------ the Friends page

	/** Opens Swoop's panel on Friends (a toast's click, the Open friends key). */
	public static void openFriends() {
		net.minecraft.client.gui.screens.Screen sc = Mc.screen();
		if (sc instanceof SwoopSettingsScreen) {
			((SwoopSettingsScreen) sc).showSection(SwoopSettingsScreen.Section.FRIENDS);
			return;
		}
		Mc.setScreen(new SwoopSettingsScreen(sc, SwoopSettingsScreen.Section.FRIENDS));
	}

	/** The server the game is on (as typed), or null in singleplayer and the menus. */
	public static String server() {
		return reported;
	}

	/** What the last reply or invite did ("Sent to Rook.", or why not), or null. */
	public static String status() {
		return status != null && System.currentTimeMillis() - statusAt < 15000 ? status : null;
	}

	/** Sends {@code text} to a friend through the launcher. */
	public static void reply(String friendUuid, String name, String text) {
		String t = text == null ? "" : text.trim();
		if (social == null || t.isEmpty()) {
			return;
		}
		status = "Sending...";
		statusAt = System.currentTimeMillis();
		social.reply(friendUuid, t, (ok, error) -> {
			status = ok ? "Sent to " + name + "." : error;
			statusAt = System.currentTimeMillis();
			SwoopCore.LOG.info("Swoop: reply to {}: {}", name, ok ? "sent" : error);
		});
	}

	/** Invites a friend to the server the game is on. */
	public static void invite(String friendUuid, String name) {
		String where = reported;
		if (social == null || where == null) {
			return;
		}
		status = "Inviting " + name + "...";
		statusAt = System.currentTimeMillis();
		social.invite(friendUuid, (BridgeClient.Result) (ok, error) -> {
			status = ok ? "Invited " + name + " to " + where + "." : error;
			statusAt = System.currentTimeMillis();
			SwoopCore.LOG.info("Swoop: invite to {}: {}", name, ok ? "sent" : error);
		});
	}

	/** Hook 7: joined a server ({@code address} as typed) or opened a singleplayer world (null). */
	public static void joined(String address) {
		report(address);
	}

	/** Hook 7: left the server or world. */
	public static void left() {
		report(null);
	}

	private static void report(String address) {
		if (social == null) {
			return;
		}
		if (address == null && reported == null) {
			return;
		}
		reported = address;
		social.reportServer(address);
	}

	/** {@link #badge(UUID)} for a tab list entry. */
	public static boolean badge(net.minecraft.client.multiplayer.PlayerInfo info) {
		return info != null && badge(profileId(info));
	}

	/** Whether to draw the badge for this player (module on, and the lookup or friends list says so). */
	public static boolean badge(UUID player) {
		return player != null && social != null && badges != null && badges.isActive() && social.badge(player);
	}
}
