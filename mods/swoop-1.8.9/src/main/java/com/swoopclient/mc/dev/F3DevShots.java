package com.swoopclient.mc.dev;

import com.swoopclient.common.UiTheme;
import com.swoopclient.mc.SwoopMod;
import com.swoopclient.mc.debug.BetterF3;
import com.swoopclient.mc.menus.SwoopTitleScreen;
import com.swoopclient.mc.gui.Theme;
import net.minecraft.client.MinecraftClient;
import net.minecraft.client.gui.screen.ConnectScreen;

/**
 * Development only, off unless SWOOP_F3_SHOTS=host:port is set: joins that server (the player
 * must be opped) and walks through Better F3 in each mode, saving screenshots from inside the
 * game (no OS input), then quits.
 */
public final class F3DevShots {
	private static final String SERVER = System.getenv("SWOOP_F3_SHOTS");
	private static int titleTicks;
	private static boolean connected;
	private static int t = -1;
	private static int guiScale;

	private F3DevShots() {
	}

	public static void tick(MinecraftClient c) {
		if (SERVER == null || SERVER.isEmpty()) {
			return;
		}
		if (c.world == null || c.player == null) {
			if (!connected && c.currentScreen instanceof SwoopTitleScreen && ++titleTicks == 40) {
				String[] hp = SERVER.split(":");
				connected = true;
				com.swoopclient.mc.core.Mc.prepareJoin();
				c.setScreen(new ConnectScreen(c.currentScreen, c, hp[0], hp.length > 1 ? Integer.parseInt(hp[1]) : 25565));
			}
			return;
		}
		t++;
		c.options.pauseOnLostFocus = false;
		if (c.currentScreen != null && t < 500) {
			c.setScreen(null);
		}
		BetterF3 f3 = BetterF3.MODULE;
		if (t > 20) {
			// Keep command feedback and the achievement toast out of the screenshots.
			Shots.clearChat(c);
			Shots.clearPopups(c);
		}
		switch (t) {
			case 4: cmd(c, "/gamemode 1"); break;
			case 6: cmd(c, "/time set 6000"); break;
			case 8: cmd(c, "/weather clear"); break;
			case 10: cmd(c, "/gamerule reducedDebugInfo false"); break;
			case 12: cmd(c, "/tp @p ~ ~ ~ 30 45"); break;
			// 1.11 renamed entity ids (Pig became pig).
			//? if >=1.11 {
			/*case 14: cmd(c, "/summon pig ~2 ~ ~2 {NoAI:1}"); break;
			*///?} else {
			case 14: cmd(c, "/summon Pig ~2 ~ ~2 {NoAI:1}"); break;
			//?}
			// Opening: a frame each tick while the sections slide in.
			case 130:
				f3.setUserEnabled(true);
				f3.vanilla.set(false);
				c.options.debugEnabled = true;
				break;
			case 131: case 132: case 133: case 134: case 135: case 136: case 138:
				shot(c, "f3-open-" + (t - 130));
				break;
			case 150: shot(c, "f3-1-swoop"); break;
			case 152: c.options.debugFpsEnabled = true; break;
			case 190: shot(c, "f3-2-graphs"); break;
			case 192: f3.compact.set(true); break;
			case 198: shot(c, "f3-3-compact"); break;
			case 200: f3.compact.set(false); f3.backgrounds.set("lines"); break;
			case 206: shot(c, "f3-4-lines"); break;
			case 208: f3.backgrounds.set("panels"); Theme.set(UiTheme.CLASSIC); break;
			case 214: shot(c, "f3-5-classic"); break;
			case 216:
				Theme.set(UiTheme.SWOOP);
				c.options.debugFpsEnabled = false;
				f3.textSize.set(0.75);
				f3.side[4].set("right");
				f3.side[1].set("right");
				break;
			case 222: shot(c, "f3-6-custom"); break;
			case 224:
				f3.textSize.reset();
				f3.side[4].reset();
				f3.side[1].reset();
				cmd(c, "/gamerule reducedDebugInfo true");
				break;
			case 240: shot(c, "f3-7-reduced"); break;
			case 242:
				cmd(c, "/gamerule reducedDebugInfo false");
				c.options.debugEnabled = false;
				BetterF3.PINS.setUserEnabled(true);
				break;
			case 260: shot(c, "f3-8-pins"); break;
			case 262:
				BetterF3.PINS.setUserEnabled(false);
				c.options.debugEnabled = false;
				break;
			case 264:
				f3.vanilla.set(true);
				c.options.debugEnabled = true;
				break;
			case 268: shot(c, "f3-9-vanilla"); break;
			case 270:
				f3.vanilla.set(false);
				c.options.debugEnabled = false;
				guiScale = c.options.guiScale;
				c.options.guiScale = 1;
				c.options.debugFpsEnabled = true;
				break;
			case 276:
				// Reopen at GUI scale 1 (a roomier screen) so the opening plays from closed.
				c.options.debugEnabled = true;
				break;
			case 310: shot(c, "f3-10-scale1-graphs"); break;
			case 312:
				c.options.debugEnabled = false;
				c.options.debugFpsEnabled = false;
				c.options.guiScale = guiScale;
				SwoopMod.saveConfig();
				break;
			case 316: c.scheduleStop(); break;
			default: break;
		}
	}

	private static void cmd(MinecraftClient c, String s) {
		c.player.sendChatMessage(s);
	}

	private static void shot(MinecraftClient c, String name) {
		Shots.save(c, name + ".png");
		SwoopMod.LOGGER.info("[f3-shots] saved {}", name);
	}
}
