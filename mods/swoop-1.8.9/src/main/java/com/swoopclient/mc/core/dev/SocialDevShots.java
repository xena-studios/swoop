package com.swoopclient.mc.core.dev;

import com.swoopclient.common.social.SwoopSocial;
import com.swoopclient.mc.core.SwoopCore;
import com.swoopclient.mc.core.Mc;
import com.swoopclient.mc.cosmetics.Cosmetics;
import com.swoopclient.mc.gui.SwoopSettingsScreen;
import com.swoopclient.mc.serverapi.Toasts;
import com.swoopclient.mc.social.Social;
import net.minecraft.client.MinecraftClient;
import net.minecraft.client.gui.screen.ChatScreen;
import net.minecraft.client.gui.screen.ConfirmScreen;
import net.minecraft.client.gui.screen.ConnectScreen;
import net.minecraft.client.gui.screen.TitleScreen;
import net.minecraft.client.option.KeyBinding;
import net.minecraft.client.util.ScreenshotUtils;
import net.minecraft.client.world.ClientWorld;
import net.minecraft.entity.player.PlayerEntity;

/**
 * Dev only ({@code SWOOP_SOCIAL_SHOTS=observer:<host:port>} or {@code subject:<host:port>}):
 * Swoop Core's social hooks with two players on one server (docs/core-social.md). The subject
 * joins and stands still. The observer joins, places both players with commands (it must be an
 * operator), and checks in order: the subject's cape and wings from the cosmetics lookup, the
 * badge on their name tag and in the tab list, the Friends page (an invite from it), friend
 * toasts held while playing and shown once chat opens, accepting the invite by clicking its toast
 * (the prompt, the join), a reply from the Friends page, and an emote they both play. It then leaves the server, so the
 * bridge hears both "server" reports, and quits. Run it against crates/swoop-core/examples/social_stub.rs,
 * which stands up the launcher's bridge and a stub of the cosmetics lookup, and plays the subject
 * as the observer's friend when the observer invites them.
 *
 * <p>Logs "[social-shots] ..." lines and saves screenshots/social-*.png. Release builds leave it
 * out like {@code mc.dev}.
 */
public final class SocialDevShots {
	private SocialDevShots() {
	}

	private static final String SPEC = System.getenv("SWOOP_SOCIAL_SHOTS");

	private static int step;
	private static int ticks;
	private static int total;
	private static boolean connected;
	private static PlayerEntity subject;

	public static void tick(MinecraftClient client) {
		if (SPEC == null || SPEC.indexOf(':') < 0) {
			return;
		}
		ticks++;
		total++;
		boolean observer = SPEC.startsWith("observer:");
		if (!connected) {
			if (client.world == null && client.currentScreen != null && ticks > 60) {
				connected = true;
				client.options.pauseOnLostFocus = false;
				String[] hp = SPEC.substring(SPEC.indexOf(':') + 1).split(":");
				log((observer ? "observer" : "subject") + " joining " + hp[0] + ":" + (hp.length > 1 ? hp[1] : "25565"));
				Mc.prepareJoin();
				client.setScreen(new ConnectScreen(client.currentScreen, client, hp[0], hp.length > 1 ? Integer.parseInt(hp[1]) : 25565));
				next();
			}
			return;
		}
		if (total > 20 * 60 * 6) {
			log("timed out at step " + step);
			client.scheduleStop();
			return;
		}
		if (observer) {
			observer(client);
		} else {
			subject(client);
		}
	}

	/** Stands still until the server goes away (the observer's walk is over), then quits. */
	private static void subject(MinecraftClient client) {
		if (client.world != null) {
			step = 1;
			ticks = 0;
			if (client.currentScreen != null) {
				client.setScreen(null);
			}
		} else if (step == 1 && ticks > 100) {
			log("server gone, quitting");
			client.scheduleStop();
			step = 2;
		}
	}

	private static void observer(MinecraftClient client) {
		SwoopSocial s = Social.get();
		if (client.world != null && client.player != null && step != 90 && step != 99) {
			if (client.currentScreen != null && !(client.currentScreen instanceof ConfirmScreen || client.currentScreen instanceof ChatScreen
					|| client.currentScreen instanceof SwoopSettingsScreen
					|| client.currentScreen instanceof com.swoopclient.mc.cosmetics.EmoteScreen)) {
				client.setScreen(null); // focus changes open the pause menu
			}
			clearChat(client);
			//? if <1.9 {
			client.notification.reset(); // the "Press E" tip
			//?}
		}
		switch (step) {
			case 1: // joined: find the other player
				if (client.world == null || client.player == null || ticks < 40) {
					break;
				}
				subject = other(client);
				if (subject != null) {
					log("subject " + subject.getGameProfile().getName() + " " + Social.uuid(subject) + ", me " + Social.uuid(client.player)
							+ ", bridge " + (s != null && s.bridged()));
					cmd(client, "/gamerule doDaylightCycle false");
					cmd(client, "/time set 6000");
					cmd(client, "/weather clear");
					next();
				} else if (ticks > 20 * 90) {
					fail(client, "the subject never joined");
				}
				break;
			case 2: // both in place, the observer behind the subject
				if (ticks == 5) {
					cmd(client, "/tp " + subject.getGameProfile().getName() + " 8.5 4 8.5 0 0");
				}
				if (ticks == 10) {
					cmd(client, "/tp " + client.player.getGameProfile().getName() + " 8.5 4 4.5 0 8");
				}
				if (ticks > 20) {
					subject = other(client);
					boolean ready = subject != null && Cosmetics.capeFor(subject) != null && Cosmetics.wingsFor(subject) != null;
					if (ready && ticks > 60) {
						log("cosmetics: " + s.cosmetics(Social.uuid(subject)) + ", cape " + Cosmetics.capeFor(subject) + ", wings "
								+ (Cosmetics.wingsFor(subject) != null));
						shot(client, "social-1-back");
						next();
					} else if (ticks > 20 * 40) {
						log("cosmetics: " + (subject == null ? "no subject" : String.valueOf(s.cosmetics(Social.uuid(subject)))));
						fail(client, "the subject's cosmetics never arrived");
					}
				}
				break;
			case 3: // in front of the subject: the name tag with its badge, the wings behind them
				if (ticks == 2) {
					cmd(client, "/tp " + client.player.getGameProfile().getName() + " 8.5 4 12 180 8");
				}
				if (ticks == 40) {
					log("badge: subject " + Social.badge(Social.uuid(subject)) + ", me " + Social.badge(Social.uuid(client.player)));
					shot(client, "social-2-nametag");
				}
				if (ticks == 44) {
					cmd(client, "/tp " + client.player.getGameProfile().getName() + " 11.5 4 9.5 90 8");
				}
				if (ticks == 80) {
					shot(client, "social-3-side");
					next();
				}
				break;
			case 4: // the tab list
				if (ticks == 2) {
					KeyBinding.setKeyPressed(client.options.playerListKey.getCode(), true);
				}
				if (ticks == 20) {
					shot(client, "social-4-tablist");
				}
				if (ticks == 22) {
					KeyBinding.setKeyPressed(client.options.playerListKey.getCode(), false);
					step = 40;
					ticks = 0;
				}
				break;
			case 40: // a server's policy turns the three modules off (the payload a server sends), then lifts it
				if (ticks == 2) {
					policy("[\"cosmetics\",\"badges\",\"friendtoasts\"]");
					KeyBinding.setKeyPressed(client.options.playerListKey.getCode(), true);
				}
				if (ticks == 40) {
					boolean off = !Social.badge(Social.uuid(subject)) && Cosmetics.capeFor(subject) == null
							&& Cosmetics.wingsFor(subject) == null && !Social.toasts.isActive();
					log("server policy: badge " + Social.badge(Social.uuid(subject)) + ", cape " + Cosmetics.capeFor(subject)
							+ ", wings " + (Cosmetics.wingsFor(subject) != null) + ", friend toasts " + Social.toasts.isActive());
					shot(client, "social-4b-blocked");
					KeyBinding.setKeyPressed(client.options.playerListKey.getCode(), false);
					if (!off) {
						fail(client, "the server's policy didn't turn them off");
						break;
					}
					policy("[]");
				}
				if (ticks == 60) {
					log("policy lifted: badge " + Social.badge(Social.uuid(subject)) + ", cape " + (Cosmetics.capeFor(subject) != null));
					step = 5;
					ticks = 0;
				}
				break;
			case 5: // the Friends page; inviting the subject from it makes the stub play them as a friend
				if (ticks == 2) {
					Social.holdWhilePlaying.set(true); // toasts wait until chat opens
					client.setScreen(new SwoopSettingsScreen(null, SwoopSettingsScreen.Section.FRIENDS));
				}
				if (ticks == 30) {
					log("friends online: " + s.friends().online());
					shot(client, "social-5a-friends");
				}
				if (ticks == 34) {
					// As the launcher's friends list has it: no dashes.
					String to = com.swoopclient.common.cosmetics.RemoteCosmetics.canonical(Social.uuid(subject).toString());
					com.swoopclient.common.social.Friend f = s.friends().get(to);
					if (f == null || !(client.currentScreen instanceof SwoopSettingsScreen)) {
						fail(client, "the subject isn't on the Friends page");
						break;
					}
					log("inviting " + f + " from the Friends page (the stub answers as that friend)");
					((SwoopSettingsScreen) client.currentScreen).inviteFriend(f);
				}
				if (ticks == 50) {
					log("invite: " + Social.status());
					client.setScreen(null);
					next();
				}
				break;
			case 6: // playing: the friend's toasts are held
				if (ticks == 120) {
					boolean held = Social.pendingInvite() == null && Toasts.clickTarget(inviteTitle()) == null;
					log("toasts held while playing: " + held);
					if (!held) {
						fail(client, "the toasts weren't held");
						break;
					}
					client.setScreen(new ChatScreen());
					next();
				}
				break;
			case 7: // chat opens: the toasts show, and a click on the invite opens the prompt
				if (ticks == 40) {
					shot(client, "social-5-toasts");
				}
				if (ticks == 44) {
					int[] at = Toasts.clickTarget(inviteTitle());
					log("invite toast at " + (at == null ? null : at[0] + "," + at[1]) + ", pending " + (Social.pendingInvite() != null));
					// The click as the screens' mouse hook (SocialScreenMixin) passes it on.
					log("clicked the invite toast: " + (at != null && Toasts.click(at[0], at[1])));
				}
				if (ticks > 44 && client.currentScreen instanceof ConfirmScreen) {
					next();
				} else if (ticks > 200) {
					fail(client, "clicking the toast didn't open the prompt");
				}
				break;
			case 8: // the prompt, then Join
				if (ticks == 20) {
					shot(client, "social-6-prompt");
				}
				if (ticks == 24) {
					log("answering Join: " + Social.answerPrompt(client, true));
					next();
				}
				break;
			case 9: // left the server and joined the invite's
				if (client.world == null) {
					step = 80;
					ticks = 0;
				} else if (ticks > 20 * 20) {
					fail(client, "the invite didn't move the game");
				}
				break;
			case 80:
				if (client.world != null && client.player != null) {
					log("joined again through the invite");
					step = 81;
					ticks = 0;
				} else if (ticks > 20 * 40) {
					fail(client, "didn't join through the invite");
				}
				break;
			case 81:
				if (ticks == 60) {
					shot(client, "social-7-joined");
				}
				if (ticks == 64) {
					if (client.world == null) {
						fail(client, "lost the server after joining through the invite");
						break;
					}
					client.setScreen(new SwoopSettingsScreen(null, SwoopSettingsScreen.Section.FRIENDS));
					step = 82;
					ticks = 0;
				}
				break;
			case 82: // the Friends page again: the friend on this server, their message, a reply
				if (ticks == 30) {
					shot(client, "social-8-friends");
				}
				if (ticks == 34 && client.currentScreen instanceof SwoopSettingsScreen) {
					log("last message: " + (s.friends().lastMessage() == null ? null : s.friends().lastMessage().text()));
					((SwoopSettingsScreen) client.currentScreen).sendReply("on my way");
				}
				if (ticks == 80) {
					log("reply: " + Social.status());
					shot(client, "social-9-replied");
				}
				if (ticks == 84) {
					Social.holdWhilePlaying.set(false);
					client.setScreen(null);
					step = 83;
					ticks = 0;
				}
				break;
			case 83: // the emote wheel, then a dance the stub's friend joins in on
				if (ticks == 5) {
					cmd(client, "/tp " + client.player.getGameProfile().getName() + " 8.5 4 4.5 0 0");
				}
				if (ticks == 10) {
					cmd(client, "/tp " + subject.getGameProfile().getName() + " 10.1 4 4.5 0 0");
				}
				if (ticks == 60) {
					clearChat(client);
					log("emote key: " + org.lwjgl.input.Keyboard.getKeyName(com.swoopclient.mc.cosmetics.Emoting.KEY.getCode()));
					client.setScreen(new com.swoopclient.mc.cosmetics.EmoteScreen());
				}
				if (ticks == 70) {
					shot(client, "social-10-emotes");
					client.setScreen(null);
					com.swoopclient.mc.cosmetics.Emoting.play(com.swoopclient.common.emote.Emote.DANCE);
				}
				if (ticks == 85 || ticks == 95) {
					PlayerEntity friend = other(client);
					log("dancing: me " + s.emotes().isPlaying(Social.uuid(client.player)) + ", friend "
							+ (friend != null && s.emotes().isPlaying(Social.uuid(friend))));
					shot(client, ticks == 85 ? "social-11-dance" : "social-12-dance-later");
				}
				if (ticks == 270) {
					log("dance over: " + s.emotes().isEmpty() + ", view " + client.options.perspective);
					log("leaving the server");
					client.world.disconnect();
					client.connect((ClientWorld) null);
					client.setScreen(new TitleScreen());
					step = 90;
					ticks = 0;
				}
				break;
			case 90:
				if (ticks == 60) {
					log("done");
					client.scheduleStop();
					step = 99;
				}
				break;
			default:
				break;
		}
	}

	private static String inviteTitle() {
		return subject.getGameProfile().getName() + " invited you";
	}

	private static PlayerEntity other(MinecraftClient client) {
		for (Object o : client.world.playerEntities) {
			if (o != client.player && o instanceof PlayerEntity) {
				return (PlayerEntity) o;
			}
		}
		return null;
	}

	private static void fail(MinecraftClient client, String why) {
		log("FAILED: " + why);
		shot(client, "social-failed");
		client.scheduleStop();
		step = 99;
	}

	/** The Swoop protocol's policy message, as a server's plugin sends it. */
	private static void policy(String disabled) {
		String json = "{\"v\":1,\"type\":\"policy\",\"disabled\":" + disabled + "}";
		try {
			com.swoopclient.mc.serverapi.ServerApiClient.onPayload(com.swoopclient.common.serverapi.SwoopProtocol.CHANNEL,
					json.getBytes("UTF-8"));
		} catch (java.io.UnsupportedEncodingException e) {
			throw new IllegalStateException(e);
		}
	}

	private static void cmd(MinecraftClient client, String s) {
		client.player.sendChatMessage(s);
	}

	private static void clearChat(MinecraftClient c) {
		//? if >=1.11 {
		/*c.inGameHud.getChatHud().clear(false);
		*///?} else {
		c.inGameHud.getChatHud().clear();
		//?}
	}

	private static void shot(MinecraftClient c, String name) {
		//? if >=1.9 {
		/*ScreenshotUtils.method_12154(c.runDirectory, name + ".png", c.width, c.height, c.getFramebuffer());
		*///?} else {
		ScreenshotUtils.saveScreenshot(c.runDirectory, name + ".png", c.width, c.height, c.getFramebuffer());
		//?}
		log("saved " + name);
	}

	private static void next() {
		step++;
		ticks = 0;
	}

	private static void log(String s) {
		SwoopCore.LOGGER.info("[social-shots] " + s);
	}
}
