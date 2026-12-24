package com.swoopclient.mc.social;

import com.swoopclient.common.Brand;
import com.swoopclient.common.Category;
import com.swoopclient.common.Module;
import com.swoopclient.common.Modules;
import com.swoopclient.common.cosmetics.RemoteCosmetics;
import com.swoopclient.common.settings.BoolSetting;
import com.swoopclient.common.social.BridgeClient;
import com.swoopclient.common.social.Friend;
import com.swoopclient.common.social.FriendToasts;
import com.swoopclient.common.social.JoinHandler;
import com.swoopclient.common.social.SwoopSocial;
import com.swoopclient.common.social.Toast;
import com.swoopclient.mc.core.Mc;
import com.swoopclient.mc.core.SwoopCore;
import com.swoopclient.mc.core.Platform;
import com.swoopclient.mc.cosmetics.Cosmetics;
import com.swoopclient.mc.gui.SwoopSettingsScreen;
import com.swoopclient.mc.serverapi.Toasts;
import net.minecraft.client.MinecraftClient;
import net.minecraft.client.gui.screen.ChatScreen;
import net.minecraft.client.gui.screen.ConfirmScreen;
import net.minecraft.client.gui.screen.ConnectScreen;
import net.minecraft.client.gui.screen.GameMenuScreen;
import net.minecraft.client.gui.screen.Screen;
import net.minecraft.client.gui.screen.TitleScreen;
import net.minecraft.client.gui.screen.multiplayer.MultiplayerScreen;
import net.minecraft.client.gui.widget.IdentifiableBooleanConsumer;
import net.minecraft.client.option.KeyBinding;
import net.minecraft.client.world.ClientWorld;
import net.minecraft.entity.player.PlayerEntity;
import org.lwjgl.input.Keyboard;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/**
 * Swoop Core's social side in game (docs/core-social.md): other Swoop players' cosmetics (drawn
 * by {@link com.swoopclient.mc.cosmetics.Cosmetics}), the Swoop badge by their names
 * ({@link Badges}), friend toasts from the launcher, and accepting a friend's invite. The work is
 * done by swoop-common's {@link SwoopSocial}; this class wires it into the game.
 *
 * <p>Two modules, both on by default and both blockable by a server's policy: {@code badges}
 * and {@code friendtoasts} (toasts, invites and the Friends page). Other players' cosmetics
 * follow the Cosmetics module.
 */
public final class Social {
	public static Module badges;
	public static Module toasts;
	/** On the Friend toasts page: keep toasts back while playing, until the pause menu or chat opens. */
	public static BoolSetting holdWhilePlaying;

	/**
	 * Accepts the friend invite on screen. No key by default (every free letter is some popular
	 * mod's): clicking the toast is the main way. Listed under "Swoop" in Controls.
	 */
	public static final KeyBinding ACCEPT_INVITE = new KeyBinding("Accept friend invite", Keyboard.KEY_NONE, "Swoop");
	/** Opens Swoop's panel on Friends. No key by default. */
	public static final KeyBinding OPEN_FRIENDS = new KeyBinding("Open friends", Keyboard.KEY_NONE, "Swoop");

	private static final int PROMPT_ID = 7101;

	private static SwoopSocial social;
	private static int ticks;
	/** The invite toast on screen, until it times out. */
	private static Toast invite;
	private static long inviteUntil;
	/** Set on the bridge thread, handled on the client thread. */
	private static volatile String joinTo;
	private static volatile String joinFailed;
	/** The server the game is on (as typed), or null. */
	private static String server;
	/** What the last reply or invite from the Friends page did, for the page to show. */
	private static volatile String status;
	private static volatile long statusAt;
	/** Players in the world by name (1.7.10's tab list has names only). */
	private static final Map<String, UUID> UUID_BY_NAME = new HashMap<String, UUID>();

	private Social() {
	}

	public static void register(Modules modules) {
		badges = modules.register(new Module("badges", "Swoop badges", Category.VISUAL, true)
				.describe("A small swoop next to Swoop players' names, in the tab list and above their heads."));
		toasts = modules.register(new Module("friendtoasts", "Friend toasts", Category.QOL, true)
				.describe("A note in the corner when a friend comes online, joins a server, messages or invites you. Needs the Swoop launcher."));
		holdWhilePlaying = toasts.add(new BoolSetting("holdwhileplaying", "Hide friend toasts while playing", false)
				.describe("Keep them until you open the pause menu or chat."));
	}

	/** Client start: the cosmetics lookup and, with the launcher, its bridge. */
	public static void start() {
		if (social != null) {
			return;
		}
		try {
			social = SwoopSocial.start(Platform.gameDir(), "swoop-core " + Brand.VERSION + " (" + Platform.minecraftVersion() + ")");
			Runtime.getRuntime().addShutdownHook(new Thread("Swoop social stop") {
				@Override
				public void run() {
					social.stop();
				}
			});
		} catch (Throwable t) {
			SwoopCore.LOGGER.warn("Swoop social features are off: {}", t.toString());
		}
	}

	/** The running social client, or null before {@link #start} (or if it couldn't start). */
	public static SwoopSocial get() {
		return social;
	}

	/** Every client tick. */
	public static void tick(MinecraftClient client) {
		SwoopSocial s = social;
		if (s == null) {
			return;
		}
		long now = System.currentTimeMillis();
		s.tick(now);
		if (++ticks % 20 == 0) {
			seen(client, s, now);
		}
		showToasts(client, s, now);
		while (ACCEPT_INVITE.wasPressed()) {
			if (client.currentScreen == null) {
				promptInvite();
			}
		}
		while (OPEN_FRIENDS.wasPressed()) {
			if (client.currentScreen == null) {
				openFriends();
			}
		}
		String failed = joinFailed;
		if (failed != null) {
			joinFailed = null;
			s.notice("Couldn't join", failed);
		}
		String server = joinTo;
		if (server != null) {
			joinTo = null;
			join(client, server);
		}
	}

	// ------------------------------------------------------------ the server (hook 7)

	/** Joined a server ({@code address} as typed), or opened a world ({@code null}). */
	public static void joined(String address) {
		invite = null; // joining clears the toast corner, the invite's toast with it
		server = address;
		if (social != null) {
			social.reportServer(address);
		}
	}

	/** Left the server or world. */
	public static void left() {
		invite = null;
		server = null;
		if (social != null) {
			social.reportServer(null);
		}
	}

	// ------------------------------------------------------------ who's in view (hook 2)

	/** The players in the world, then the tab list's; nobody while cosmetics and badges are both off here. */
	private static void seen(MinecraftClient client, SwoopSocial s, long now) {
		UUID_BY_NAME.clear();
		if (!Cosmetics.on() && !badges.isActive()) {
			s.seeNobody();
			return;
		}
		List<UUID> uuids = new ArrayList<UUID>();
		if (client.world != null) {
			for (Object o : client.world.playerEntities) {
				PlayerEntity p = (PlayerEntity) o;
				UUID u = uuid(p);
				if (u != null) {
					uuids.add(u);
					UUID_BY_NAME.put(p.getGameProfile().getName(), u);
				}
			}
		}
		//? if >=1.8 {
		if (client.getNetworkHandler() != null) {
			for (Object o : client.getNetworkHandler().getPlayerList()) { // a raw collection on 1.8
				net.minecraft.client.network.PlayerListEntry e = (net.minecraft.client.network.PlayerListEntry) o;
				if (e.getProfile() != null && e.getProfile().getId() != null) {
					uuids.add(e.getProfile().getId());
				}
			}
		}
		//?}
		s.seen(uuids, now);
	}

	/** A player's UUID, or null. */
	public static UUID uuid(Object player) {
		if (!(player instanceof PlayerEntity)) {
			return null;
		}
		com.mojang.authlib.GameProfile profile = ((PlayerEntity) player).getGameProfile();
		return profile == null ? null : profile.getId();
	}

	// ------------------------------------------------------------ the badge (hook 4)

	/** Whether to draw the Swoop badge for this player (the module, the lookup and their choice). */
	public static boolean badge(UUID uuid) {
		SwoopSocial s = social;
		return s != null && uuid != null && badges != null && badges.isActive() && s.badge(uuid);
	}

	/** The same by name, for 1.7.10's tab list: players in the world, then friends. */
	public static boolean badgeByName(String name) {
		if (social == null || name == null) {
			return false;
		}
		UUID u = UUID_BY_NAME.get(name);
		if (u == null) {
			for (Friend f : social.friends().all()) {
				if (name.equalsIgnoreCase(f.name())) {
					u = RemoteCosmetics.uuid(f.uuid());
					break;
				}
			}
		}
		return badge(u);
	}

	// ------------------------------------------------------------ toasts (hook 5)

	private static void showToasts(MinecraftClient client, SwoopSocial s, long now) {
		if (invite != null && now > inviteUntil) {
			invite = null;
		}
		boolean on = toasts != null && toasts.isActive();
		if (on && held(client)) {
			return; // kept in the queue (at most five) until a menu or chat opens
		}
		Toast t;
		while ((t = s.nextToast()) != null) {
			if (!on) {
				continue; // off (or blocked here): dropped, not saved for later
			}
			String body = t.body() == null ? "" : t.body();
			Runnable click = null;
			if (t.kind() == Toast.Kind.INVITE && t.inviteId() != null) {
				invite = t;
				inviteUntil = now + t.durationMs();
				int code = ACCEPT_INVITE.getCode();
				String key = code == Keyboard.KEY_NONE ? null : keyName(code);
				body = FriendToasts.inviteLine(t.body(), client.currentScreen != null, key);
				final Toast shown = t;
				click = new Runnable() {
					@Override
					public void run() {
						if (invite == shown) {
							promptInvite();
						}
					}
				};
			} else if (t.kind() != Toast.Kind.NOTICE) {
				click = new Runnable() {
					@Override
					public void run() {
						openFriends();
					}
				};
			}
			SwoopCore.LOGGER.info("Friend toast: {}", t);
			Toasts.show(t.title(), body, t.durationMs(), click);
		}
	}

	/**
	 * "Hide friend toasts while playing": in a world with no pause menu, chat or Swoop panel
	 * open, toasts wait.
	 */
	private static boolean held(MinecraftClient client) {
		if (holdWhilePlaying == null || !holdWhilePlaying.isOn() || client.world == null) {
			return false;
		}
		Screen sc = client.currentScreen;
		return !(sc instanceof GameMenuScreen || sc instanceof ChatScreen || sc instanceof SwoopSettingsScreen);
	}

	private static String keyName(int code) {
		if (code < 0) {
			return "Mouse " + (code + 101);
		}
		String n = Keyboard.getKeyName(code);
		return n == null ? "the accept key" : n;
	}

	/** Whether an invite can be accepted now (its toast is still up). */
	public static boolean invitePending() {
		return invite != null;
	}

	// ------------------------------------------------------------ accepting an invite (hook 6)

	/**
	 * The invite toast's key or click (or Join on the Friends page): a prompt, join the friend's
	 * server or not. Returns whether there was an invite to ask about.
	 */
	public static boolean promptInvite() {
		final Toast t = invite;
		if (t == null || toasts == null || !toasts.isActive()) {
			return false;
		}
		final MinecraftClient client = MinecraftClient.getInstance();
		String where = t.body() == null ? "their server" : t.body();
		IdentifiableBooleanConsumer answer = new IdentifiableBooleanConsumer() {
			@Override
			public void confirmResult(boolean yes, int id) {
				client.setScreen(null);
				if (yes) {
					accept(t);
				}
			}
		};
		client.setScreen(new ConfirmScreen(answer, t.title(),
				"Join them on " + where + "? You'll leave the world you're in.", "Join", "Not now", PROMPT_ID));
		return true;
	}

	/** The invite toast still up ("Rook invited you", its server in {@code body()}), or null. */
	public static Toast pendingInvite() {
		return invite != null && System.currentTimeMillis() <= inviteUntil ? invite : null;
	}

	// ------------------------------------------------------------ the Friends page

	/** Opens Swoop's panel on Friends (a toast's click, the Open friends key). */
	public static void openFriends() {
		MinecraftClient client = MinecraftClient.getInstance();
		if (client.currentScreen instanceof SwoopSettingsScreen) {
			((SwoopSettingsScreen) client.currentScreen).showSection(SwoopSettingsScreen.Section.FRIENDS);
			return;
		}
		client.setScreen(new SwoopSettingsScreen(client.currentScreen, SwoopSettingsScreen.Section.FRIENDS));
	}

	/** The server the game is on (as typed), or null in singleplayer and the menus. */
	public static String server() {
		return server;
	}

	/** What the last reply or invite did ("Sent.", or why not), or null. */
	public static String status() {
		return status != null && System.currentTimeMillis() - statusAt < 15000 ? status : null;
	}

	/** Sends {@code text} to a friend through the launcher. */
	public static void reply(final String friendUuid, final String name, String text) {
		SwoopSocial s = social;
		final String t = text == null ? "" : text.trim();
		if (s == null || t.isEmpty()) {
			return;
		}
		status = "Sending...";
		statusAt = System.currentTimeMillis();
		s.reply(friendUuid, t, new BridgeClient.Result() {
			@Override
			public void done(boolean ok, String error) {
				status = ok ? "Sent to " + name + "." : error;
				statusAt = System.currentTimeMillis();
				SwoopCore.LOGGER.info("Swoop: reply to {}: {}", name, ok ? "sent" : error);
			}
		});
	}

	/** Invites a friend to the server the game is on. */
	public static void invite(String friendUuid, final String name) {
		SwoopSocial s = social;
		final String where = server;
		if (s == null || where == null) {
			return;
		}
		status = "Inviting " + name + "...";
		statusAt = System.currentTimeMillis();
		s.invite(friendUuid, new BridgeClient.Result() {
			@Override
			public void done(boolean ok, String error) {
				status = ok ? "Invited " + name + " to " + where + "." : error;
				statusAt = System.currentTimeMillis();
				SwoopCore.LOGGER.info("Swoop: invite to {}: {}", name, ok ? "sent" : error);
			}
		});
	}

	/** Answers the prompt on screen (the dev walk's "click"). */
	public static boolean answerPrompt(MinecraftClient client, boolean yes) {
		Toast t = invite;
		if (!(client.currentScreen instanceof ConfirmScreen) || t == null) {
			return false;
		}
		client.setScreen(null);
		if (yes) {
			accept(t);
		}
		return true;
	}

	private static void accept(Toast t) {
		invite = null;
		SwoopSocial s = social;
		if (s == null) {
			return;
		}
		SwoopCore.LOGGER.info("Accepting the invite from {}", t.title());
		s.acceptInvite(t.inviteId(), new JoinHandler() {
			@Override
			public void join(String server) {
				joinTo = server;
			}

			@Override
			public void failed(String message) {
				joinFailed = message;
			}
		});
	}

	/** Leaves the world or server and connects to {@code server} (client thread). */
	private static void join(MinecraftClient client, String server) {
		SwoopCore.LOGGER.info("Joining {} (friend invite)", server);
		if (client.world != null) {
			client.world.disconnect();
			client.connect((ClientWorld) null);
		}
		String[] hp = hostPort(server);
		Mc.prepareJoin();
		client.setScreen(new ConnectScreen(new MultiplayerScreen(new TitleScreen()), client, hp[0], Integer.parseInt(hp[1])));
	}

	/** "host", "host:port" or "[v6]:port" into host and port (25565 when none is given). */
	static String[] hostPort(String server) {
		String s = server.trim();
		String host = s;
		String port = "25565";
		if (s.startsWith("[")) {
			int end = s.indexOf(']');
			if (end > 0) {
				host = s.substring(1, end);
				if (s.length() > end + 2 && s.charAt(end + 1) == ':') {
					port = s.substring(end + 2);
				}
			}
		} else {
			int colon = s.lastIndexOf(':');
			if (colon > 0 && s.indexOf(':') == colon) {
				host = s.substring(0, colon);
				port = s.substring(colon + 1);
			}
		}
		try {
			int p = Integer.parseInt(port);
			port = p > 0 && p < 65536 ? Integer.toString(p) : "25565";
		} catch (NumberFormatException e) {
			port = "25565";
		}
		return new String[] {host, port};
	}
}
