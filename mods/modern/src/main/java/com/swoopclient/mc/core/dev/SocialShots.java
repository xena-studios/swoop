package com.swoopclient.mc.core.dev;

import com.swoopclient.common.social.Friend;
import com.swoopclient.common.social.SwoopSocial;
import com.swoopclient.mc.core.SwoopCore;
import com.swoopclient.mc.cosmetics.Cosmetics;
import com.swoopclient.mc.gui.SwoopSettingsScreen;
import com.swoopclient.mc.platform.Mc;
import com.swoopclient.mc.platform.VanillaToast;
import com.swoopclient.mc.serverapi.Toasts;
import com.swoopclient.mc.social.Social;
import net.minecraft.client.Minecraft;
import net.minecraft.client.gui.screens.TitleScreen;
import net.minecraft.world.entity.Entity;
import net.minecraft.world.entity.player.Player;

import java.io.File;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.util.UUID;

/**
 * Dev builds only: Swoop Core's social hooks with two players ({@code scripts/modern-social-walk.sh},
 * docs/core-social.md). {@code SWOOP_MODERN_SHOTS=social:host:port} drives the main client:
 * it joins, waits for the second player, stands them in front of the camera and captures their
 * name tag with the badge and their cape and wings from the lookup ({@code social-front},
 * {@code social-back}), the tab list ({@code social-tab}), then asks the launcher's bridge (the
 * stub, {@code scripts/modern-social-stub.py}) for friend toasts with "Hide friend toasts while
 * playing" on: held while playing, shown once chat opens ({@code social-toast}). On the Friends
 * page ({@code social-friends}) it replies to the friend's message (the stub's trigger for an
 * invite) and invites them to this server; then it opens chat, clicks the invite's toast
 * ({@code social-invite}), answers the prompt ({@code social-prompt}) with Join and captures the
 * game back on the server it was invited to ({@code social-joined}).
 * {@code socialpeer:host:port} is the second client: it joins and stands still until the walk
 * kicks it.
 *
 * <p>The launcher's part is stood in for here, before Core's social client starts
 * ({@link #prepare}): {@code SWOOP_SOCIAL_BRIDGE=<port>:<token>} writes the bridge file
 * ({@code <game dir>/swoop/bridge.json}) as the launcher would, and {@code SWOOP_SOCIAL_API}
 * points the cosmetics lookup at the stub (the bridge file's {@code api}, or {@code -Dswoop.api}
 * without a bridge). Logs "SWOOP-SOCIAL ..." lines and "SWOOP-SHOT <name>" per capture.
 */
public final class SocialShots {
	private static final String RAW = System.getenv("SWOOP_MODERN_SHOTS");
	private static final boolean MAIN = RAW != null && RAW.startsWith("social:");
	private static final boolean PEER = RAW != null && RAW.startsWith("socialpeer:");
	private static final String PEER_NAME = System.getenv("SWOOP_SOCIAL_PEER") == null ? "FriendTest" : System.getenv("SWOOP_SOCIAL_PEER");
	private static int step;
	private static int wait = 60;
	private static int ticks;
	private static String pending;
	private static int pendingTicks;
	private static boolean wasInWorld;
	private static boolean leftWorld;

	private SocialShots() {
	}

	/** Before Core's social client starts (its first tick): what the launcher would have set up. */
	public static void prepare(Minecraft client) {
		if (!MAIN && !PEER) {
			return;
		}
		String api = System.getenv("SWOOP_SOCIAL_API");
		if (api != null) {
			System.setProperty(SwoopSocial.API_PROPERTY, api);
		}
		File bridge = com.swoopclient.common.social.BridgeFile.file(client.gameDirectory);
		bridge.delete();
		String b = System.getenv("SWOOP_SOCIAL_BRIDGE");
		if (b == null || !MAIN) {
			return;
		}
		String[] parts = b.split(":");
		String name = client.getUser().getName();
		String player = UUID.nameUUIDFromBytes(("OfflinePlayer:" + name).getBytes(StandardCharsets.UTF_8)).toString().replace("-", "");
		String json = "{\"version\":1,\"port\":" + Integer.parseInt(parts[0]) + ",\"token\":\"" + parts[1] + "\",\"api\":\""
				+ (api == null ? SwoopSocial.DEFAULT_API : api) + "\",\"player\":\"" + player + "\"}\n";
		try {
			bridge.getParentFile().mkdirs();
			Files.write(bridge.toPath(), json.getBytes(StandardCharsets.UTF_8));
			log("bridge file written for {} ({})", name, player);
		} catch (Exception e) {
			log("couldn't write the bridge file: {}", e.toString());
		}
	}

	public static void tick(Minecraft client) {
		if (PEER) {
			peer(client);
			return;
		}
		if (!MAIN) {
			return;
		}
		client.options.pauseOnLostFocus = false;
		ticks++;
		if (pending != null) {
			if (!acked(pending) && ++pendingTicks < 600) {
				return;
			}
			pending = null;
		}
		if (Mc.screen() instanceof net.minecraft.client.gui.screens.DisconnectedScreen && step < 19) {
			log("disconnected");
			SwoopCore.LOG.info("SWOOP-SHOT done (disconnected)");
			client.stop();
			return;
		}
		if (wait > 0) {
			wait--;
			return;
		}
		SwoopSocial social = Social.get();
		switch (step) {
			case 0:
				if (Mc.loading() || !(Mc.screen() instanceof TitleScreen) || social == null) {
					return;
				}
				log("modules friendtoasts={} badges={} cosmetics={}", Social.toasts != null, Social.badges != null, Cosmetics.module != null);
				Mc.connect(server());
				next(0);
				break;
			case 1:
				if (client.player == null) {
					return;
				}
				if (!client.player.isAlive()) {
					if (ticks % 40 == 0) {
						client.player.respawn(); // a test world can leave the player dead from an earlier run
					}
					pendingTicks = 0;
					return;
				}
				if (pendingTicks++ < 60) {
					return;
				}
				pendingTicks = 0;
				Mc.setScreen(null);
				log("in world: bridged={} friends={}", social.bridged(), social.friends().all());
				Mc.command("time set 6000");
				Mc.command("weather clear");
				Mc.command("difficulty peaceful"); // nothing walks into the shot
				Mc.command("kill @e[type=!player]");
				next(10);
				break;
			case 2: {
				Player peer = findPeer(client);
				if (peer == null) {
					if (pendingTicks % 100 == 0) {
						Mc.command("tp " + PEER_NAME + " ~ ~ ~3"); // they may have logged in far away
					}
					if (pendingTicks % 200 == 0) {
						StringBuilder seen = new StringBuilder();
						for (Entity e : Mc.players()) {
							seen.append(e.getClass().getSimpleName()).append(e instanceof Player ? ":" + name((Player) e) : "").append(' ');
						}
						log("waiting for {}; players in view: [{}] level={} player={}", PEER_NAME, seen.toString().trim(), client.level, client.player);
					}
					if (pendingTicks++ > 20 * 120) {
						log("{} never joined", PEER_NAME);
						step = 99;
					}
					return;
				}
				pendingTicks = 0;
				Mc.setRotation(client.player, 0, 0); // facing south (+z)
				Mc.command("tp " + PEER_NAME + " ~ ~ ~3 180 0"); // three blocks ahead, facing us
				next(100); // the lookup answers within a few seconds, then the textures load
				break;
			}
			case 3: {
				Player peer = findPeer(client);
				log("peer {} badge={} cape={} wings={} cosmetics={}", PEER_NAME, peer != null && Social.badge(peer.getUUID()),
						peer != null && Cosmetics.capeFor(peer) != null, peer != null && Cosmetics.wingsFor(peer.getId()) != null,
						peer == null ? null : social.cosmetics(peer.getUUID()));
				log("me badge={}", Social.badge(client.player.getUUID()));
				shot("social-front", 10);
				break;
			}
			case 4:
				Mc.command("tp " + PEER_NAME + " ~ ~ ~3 0 0"); // their back to us
				next(40);
				break;
			case 5:
				shot("social-back", 10);
				break;
			case 6:
				down(client.options.keyPlayerList, true);
				next(10);
				break;
			case 7:
				shot("social-tab", 5);
				break;
			case 8: {
				down(client.options.keyPlayerList, false);
				Friend f = friend(social);
				log("friend for toasts: {}", f);
				Social.holdWhilePlaying.set(true); // the toasts wait while playing
				if (f != null) {
					social.reply(f.uuid(), f.name(), "walk:toasts");
				}
				next(60);
				break;
			}
			case 9:
				log("toasts held while playing: {}", VanillaToast.live() == 0);
				openChat();
				next(30);
				break;
			case 10:
				log("chat open: toasts showing {}", VanillaToast.live());
				shot("social-toast", 5);
				break;
			case 11:
				Social.holdWhilePlaying.set(false);
				Social.openFriends(); // as a click on the message toast does
				next(30);
				break;
			case 12:
				log("friends page: {} online {} last message {}", Mc.screen() == null ? null : Mc.screen().getClass().getSimpleName(),
						social.friends().online(), social.friends().lastMessage() == null ? null : social.friends().lastMessage().text());
				shot("social-friends", 5);
				break;
			case 13: {
				if (!(Mc.screen() instanceof SwoopSettingsScreen)) {
					log("the Friends page isn't open");
					step = 99;
					return;
				}
				SwoopSettingsScreen page = (SwoopSettingsScreen) Mc.screen();
				page.sendReply("walk:invite"); // the stub answers with an invite back to this server
				Friend f = friend(social);
				if (f != null) {
					page.inviteFriend(f);
				}
				next(40);
				break;
			}
			case 14:
				log("friends page status: {}", Social.status());
				Mc.setScreen(null);
				next(0);
				break;
			case 15:
				// Wait for the invite toast (the earlier toasts may still be showing).
				if (pendingTicks++ < 300 && !inviteShowing()) {
					return;
				}
				pendingTicks = 0;
				log("invite showing={}", inviteShowing());
				openChat();
				next(60); // the invite slides in
				break;
			case 16:
				shot("social-invite", 5);
				break;
			case 17: {
				wasInWorld = true;
				leftWorld = false;
				String title = PEER_NAME + " invited you";
				int[] at = Toasts.clickTarget(title);
				log("invite toast at {}", at == null ? null : at[0] + "," + at[1]);
				// The click as the mouse hook (ToastClickMixin) passes it on.
				log("clicked the invite toast: {}", at != null && Toasts.click(at[0], at[1]));
				next(20);
				break;
			}
			case 18:
				log("prompt {}", Mc.screen() == null ? null : Mc.screen().getClass().getSimpleName());
				shot("social-prompt", 5);
				break;
			case 19:
				Social.answer(true); // the prompt's Join button
				next(0);
				break;
			case 20:
				if (client.level == null) {
					leftWorld = true;
				}
				if (!leftWorld || client.player == null) {
					if (pendingTicks++ > 20 * 60) {
						log("didn't rejoin (left={})", leftWorld);
						step = 99;
					}
					return;
				}
				pendingTicks = 0;
				log("rejoined {}", client.getCurrentServer() == null ? null : client.getCurrentServer().ip);
				next(60);
				break;
			case 21:
				Mc.setScreen(null);
				shot("social-joined", 5);
				break;
			case 22:
				Mc.setRotation(client.player, 0, 0);
				Mc.command("tp " + PEER_NAME + " ~1.6 ~ ~ 0 0"); // beside us, facing the same way
				next(60);
				break;
			case 23:
				Mc.setScreen(new com.swoopclient.mc.cosmetics.EmoteScreen());
				shot("social-emotes", 5);
				break;
			case 24:
				Mc.setScreen(null);
				com.swoopclient.mc.cosmetics.Emoting.play(com.swoopclient.common.emote.Emote.DANCE); // the stub's friend joins in
				next(10);
				break;
			case 25: {
				Player peer = findPeer(client);
				log("dancing: me={} {}={}", social.emotes().isPlaying(client.player.getUUID()), PEER_NAME,
						peer != null && social.emotes().isPlaying(peer.getUUID()));
				shot("social-dance", 0);
				break;
			}
			case 26:
				shot("social-dance-later", 200); // it ends, and the view goes back to first person
				break;
			case 27:
				log("dance over: {}", social.emotes().isEmpty());
				shot("social-dance-over", 5);
				break;
			default:
				Mc.command("kick " + PEER_NAME + " Walk finished");
				log("done after {} ticks", ticks);
				SwoopCore.LOG.info("SWOOP-SHOT done");
				client.stop();
				break;
		}
	}

	/** The second client: join, stand still, quit once kicked (or after ten minutes). */
	private static void peer(Minecraft client) {
		client.options.pauseOnLostFocus = false;
		ticks++;
		if (step == 0) {
			if (Mc.loading() || !(Mc.screen() instanceof TitleScreen) || Social.get() == null || wait-- > 0) {
				return;
			}
			Mc.connect(server());
			step = 1;
			return;
		}
		if (client.player != null) {
			wasInWorld = true;
			if (!client.player.isAlive() && ticks % 40 == 0) {
				client.player.respawn();
			}
			if (Mc.screen() != null && !(Mc.screen() instanceof net.minecraft.client.gui.screens.ChatScreen)) {
				Mc.setScreen(null);
			}
		}
		boolean gone = wasInWorld && client.player == null;
		if (gone || ticks > 20 * 600) {
			log("peer done (kicked={})", gone);
			client.stop();
		}
	}

	private static String server() {
		return RAW.substring(RAW.indexOf(':') + 1);
	}

	private static Player findPeer(Minecraft client) {
		if (client == null || client.level == null) {
			return null;
		}
		for (Entity e : Mc.players()) {
			if (e instanceof Player && e != client.player && PEER_NAME.equals(name((Player) e))) {
				return (Player) e;
			}
		}
		return null;
	}

	private static String name(Player p) {
		//? if >=1.21.9 {
		return p.getGameProfile().name();
		//?} else {
		/*return p.getGameProfile().getName();
		*///?}
	}

	private static Friend friend(SwoopSocial social) {
		return social == null || social.friends().all().isEmpty() ? null : social.friends().all().get(0);
	}

	/** Opens chat with nothing typed (its constructor differs by version). */
	private static void openChat() {
		for (java.lang.reflect.Constructor<?> c : net.minecraft.client.gui.screens.ChatScreen.class.getConstructors()) {
			Class<?>[] p = c.getParameterTypes();
			try {
				if (p.length == 1 && p[0] == String.class) {
					Mc.setScreen((net.minecraft.client.gui.screens.Screen) c.newInstance(""));
					return;
				}
				if (p.length == 2 && p[0] == String.class && p[1] == boolean.class) {
					Mc.setScreen((net.minecraft.client.gui.screens.Screen) c.newInstance("", false));
					return;
				}
			} catch (ReflectiveOperationException e) {
				log("couldn't open chat: {}", e.toString());
			}
		}
	}

	private static boolean inviteShowing() {
		return Social.inviteShowing();
	}

	private static void down(net.minecraft.client.KeyMapping key, boolean down) {
		//? if >=1.15 {
		key.setDown(down);
		//?} else {
		/*net.minecraft.client.KeyMapping.set(key.getDefaultKey(), down); // the test game keeps the default keys
		*///?}
	}

	private static void log(String format, Object... args) {
		SwoopCore.LOG.info("SWOOP-SOCIAL " + format, args);
	}

	private static void next(int t) {
		step++;
		wait = t;
	}

	private static void shot(String name, int nextWaitTicks) {
		SwoopCore.LOG.info("SWOOP-SHOT {}", name);
		step++;
		pending = name;
		pendingTicks = 0;
		wait = nextWaitTicks;
	}

	/** modern-shots.sh writes the shot's name to swoop-shots.ack in the game folder once captured. */
	private static boolean acked(String name) {
		try {
			File f = new File(Mc.client().gameDirectory, "swoop-shots.ack");
			return f.isFile() && new String(Files.readAllBytes(f.toPath()), StandardCharsets.UTF_8).trim().equals(name);
		} catch (Exception e) {
			return false;
		}
	}
}
