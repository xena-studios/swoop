package com.swoopclient.mc.dev;

import com.swoopclient.common.Category;
import com.swoopclient.common.Module;
import com.swoopclient.common.UiTheme;
import com.swoopclient.common.menus.MenuItem;
import com.swoopclient.common.profiles.Profile;
import com.swoopclient.common.profiles.ProfileStore;
import com.swoopclient.mc.core.SwoopCore;
import com.swoopclient.mc.core.Profiles;
import com.swoopclient.mc.gui.SwoopSettingsScreen;
import com.swoopclient.mc.gui.Blur;
import com.swoopclient.mc.gui.Interface;
import com.swoopclient.mc.gui.Theme;
import com.swoopclient.mc.hud.HudEditorScreen;
import com.swoopclient.mc.menus.Shortcuts;
import com.swoopclient.mc.platform.Mc;
import com.swoopclient.mc.platform.Opts;
import com.swoopclient.mc.platform.Keys;
import net.minecraft.client.Minecraft;
import net.minecraft.client.gui.screens.TitleScreen;

import java.util.Arrays;

/**
 * Dev builds only ({@code SWOOP_MODERN_SHOTS=rshift:host:port}): the Right Shift menu and
 * profiles (docs/rshift-menu.md). On the title screen: the panel through the menu key, chips and
 * a favourite, search, a module page, every section, keyboard focus, Classic. Then on a server
 * (ideally a Swoop beacon suggesting the profile "Building"): the server's hint, edit mode with
 * the blur, the profile switcher, the panel over the world, a switch made in the panel (its
 * toast must show above the panel), Right Shift out again, frame rates with and without the
 * blur, and the player's own server rule beating the hint. Logs "SWOOP-RSHIFT ..." lines.
 */
final class RShiftShots {
	private final String server;
	private int step;
	private int sub;
	/** How far through the other looks (case 18): two ticks each. */
	private int look;
	private long sum;
	private int samples;
	private final double[] fps = new double[3];

	RShiftShots(String server) {
		this.server = server;
	}

	private static void log(String what, Object... args) {
		SwoopCore.LOG.info("SWOOP-RSHIFT " + what, args);
	}

	private static SwoopSettingsScreen panel() {
		return Mc.screen() instanceof SwoopSettingsScreen ? (SwoopSettingsScreen) Mc.screen() : null;
	}

	private static String active() {
		Profile p = Profiles.cached().active();
		return p == null ? "none" : p.name();
	}

	/** "" to go on after a few ticks, "." on the next tick, a shot name to capture, null when done. */
	String tick(Minecraft client) {
		switch (step++) {
			case 0: {
				Theme.set(UiTheme.SWOOP);
				com.swoopclient.mc.menus.Menus.SETTINGS_VIEW.set("grid"); // cards, as the spec draws them
				SwoopCore.config().putSection("panel", new com.google.gson.JsonObject()); // no favourites yet
				ProfileStore s = Profiles.store();
				for (Profile p : new java.util.ArrayList<Profile>(s.all())) {
					s.delete(p.id());
				}
				Profile pvp = s.create("PvP", SwoopCore.MODULES, SwoopCore.config());
				s.setServers(pvp.id(), Arrays.asList("*.hypixel.net"));
				s.create("Building", SwoopCore.MODULES, SwoopCore.config());
				s.apply(null, SwoopCore.MODULES, SwoopCore.config());
				Profiles.save();
				log("file {} profiles {}", Profiles.file(), s.all().size());
				boolean used = SwoopCore.menuKey(); // Right Shift on the title screen
				log("menuKey on title used={} screen={}", used, Mc.screen());
				return "";
			}
			case 1:
				return "panel-title";
			case 2: {
				Module zoom = SwoopCore.MODULES.get("zoom");
				if (zoom != null) {
					panel().debugFavourite(zoom);
				}
				panel().debugTab(Category.PVP);
				return "";
			}
			case 3:
				return "panel-chip-fav";
			case 4:
				panel().debugSection(SwoopSettingsScreen.Section.MODS);
				panel().debugSearch("zom");
				return "";
			case 5:
				log("search {}", panel().debugState());
				return "panel-search";
			case 6:
				panel().debugSearch("");
				panel().debugOpen(SwoopCore.MODULES.get("zoom"));
				return "";
			case 7:
				return "panel-page";
			case 8:
				panel().debugKey(Keys.ESCAPE); // page -> grid
				log("escape from page {}", panel().debugState());
				panel().debugKey(Keys.TAB); // Mods -> HUD
				log("tab {}", panel().debugState());
				return "";
			case 9:
				return "panel-hud";
			case 10:
				panel().debugSection(SwoopSettingsScreen.Section.PREFERENCES);
				return "";
			case 11:
				return "panel-prefs";
			case 12:
				panel().debugSection(SwoopSettingsScreen.Section.PROFILES);
				return "";
			case 13:
				return "panel-profiles";
			case 14:
				panel().debugSection(SwoopSettingsScreen.Section.MODS);
				return "";
			case 15:
				// Keys after a frame of the grid (focus moves among the cards drawn last frame).
				panel().debugKey(Keys.RIGHT);
				panel().debugKey(Keys.RIGHT);
				panel().debugKey(Keys.DOWN);
				log("focus {}", panel().debugState());
				return "panel-focus";
			case 16:
				Theme.set(UiTheme.CLASSIC);
				Mc.setScreen(new SwoopSettingsScreen(new TitleScreen()));
				return "";
			case 17:
				return "panel-classic";
			case 18: {
				// The other looks: Pixel, tabs along the top, a list instead of cards.
				String[] looks = {"pixel-mods", "pixel-settings", "tabs-top", "list"};
				if (look < looks.length * 2) {
					String name = looks[look / 2];
					step--;
					if (look++ % 2 == 1) {
						return "panel-" + name;
					}
					com.swoopclient.mc.menus.Menus.SETTINGS_TABS.set(name.equals("tabs-top") ? "top" : "side");
					com.swoopclient.mc.menus.Menus.SETTINGS_VIEW.set(name.equals("list") ? "list" : "grid");
					Theme.set(name.startsWith("pixel") ? UiTheme.PIXEL : UiTheme.SWOOP);
					Mc.setScreen(new SwoopSettingsScreen(new TitleScreen(), name.equals("pixel-settings")
							? SwoopSettingsScreen.Section.PREFERENCES : SwoopSettingsScreen.Section.MODS));
					return "";
				}
				com.swoopclient.mc.menus.Menus.SETTINGS_VIEW.set("grid");
				Theme.set(UiTheme.SWOOP);
				boolean used = panel().debugMenuKey(); // Right Shift closes the panel
				log("menuKey in panel used={} screen={}", used, Mc.screen());
				Shortcuts.run(new TitleScreen(), new MenuItem("dev", MenuItem.Kind.JOIN_SERVER, server, "Dev", false, false, "server"));
				sub = 0;
				return "";
			}
			case 19:
				// Joining: the server's suggestion ("Building") arrives with its policy.
				if (client.player == null || sub++ < 30) {
					step--;
					return ".";
				}
				if (Mc.screen() != null) {
					Mc.setScreen(null);
				}
				// Nothing may kill the player mid-walk (the death screen would replace the menus).
				for (String c : new String[] {"gamemode creative", "difficulty peaceful", "time set 6000"}) {
					Mc.command(c);
				}
				log("joined active={} (server hint expected: Building)", active());
				return "world-hint";
			case 20:
				SwoopCore.openMenu(client); // Right Shift in a world: edit mode
				log("openMenu in world screen={} blur={}", Mc.screen(), Blur.active());
				sub = 0;
				return "edit-mode"; // the hint line is up for its first seconds
			case 21:
				if (sub++ < 100) { // the hint has faded
					step--;
					return ".";
				}
				return "edit-mode-later";
			case 22:
				((HudEditorScreen) Mc.screen()).debugSwitcher(true);
				return "";
			case 23:
				return "edit-switcher";
			case 24: {
				HudEditorScreen e = (HudEditorScreen) Mc.screen();
				e.debugSwitcher(false);
				int[] at = e.debugButton("Mods");
				e.debugClick(at[0], at[1]);
				log("Mods button -> {}", Mc.screen());
				return "";
			}
			case 25:
				return "panel-world";
			case 26: {
				Profile pvp = null;
				for (Profile p : Profiles.store().all()) {
					if (p.name().equals("PvP")) {
						pvp = p;
					}
				}
				Profiles.use(pvp, "Switched by you"); // as the Use button does
				log("switched in panel active={}", active());
				return "";
			}
			case 27:
				return "panel-toast";
			case 28: {
				boolean used = panel().debugMenuKey();
				log("menuKey in panel (from edit mode) used={} screen={}", used, Mc.screen());
				boolean out = Mc.screen() instanceof HudEditorScreen && SwoopCore.menuKey();
				log("menuKey in edit mode used={} screen={}", out, Mc.screen());
				Opts.setVsync(false);
				Opts.setFramerateLimit(260);
				sub = 0;
				sum = 0;
				samples = 0;
				return "";
			}
			case 29: // frame rates: the world alone, edit mode with blur, edit mode without
				if (sub++ < 40) {
					step--;
					return ".";
				}
				sum += Mc.fps();
				if (++samples < 100) {
					step--;
					return ".";
				}
				int phase = fps[0] == 0 ? 0 : fps[1] == 0 ? 1 : 2;
				fps[phase] = sum / (double) samples;
				sum = 0;
				samples = 0;
				sub = 0;
				if (phase == 0) {
					SwoopCore.openMenu(client);
					step--;
					return ".";
				} else if (phase == 1) {
					Interface.MODULE.blur.set(false);
					step--;
					return ".";
				}
				Interface.MODULE.blur.set(true);
				Mc.setScreen(null);
				log("fps world={} editBlur={} editNoBlur={} (vanilla blur radius {})", Math.round(fps[0]), Math.round(fps[1]), Math.round(fps[2]),
						//? if >=1.21.2 {
						client.options.getMenuBackgroundBlurriness()
						//?} else {
						/*"none: 1.20.1 has no menu blur, dim only"
						*///?}
				);
				Opts.setVsync(true);
				return "";
			case 30: {
				// The player's own rule beats the server's hint; leaving puts back what was in use.
				ProfileStore s = Profiles.store();
				Profile pvp = null;
				for (Profile p : s.all()) {
					if (p.name().equals("PvP")) {
						pvp = p;
					}
				}
				Profiles.use(null, null);
				s.setServers(pvp.id(), Arrays.asList(server.contains(":") ? server.substring(0, server.indexOf(':')) : server));
				Profiles.save();
				Profiles.onJoin(server);
				log("rule join active={}", active());
				Profiles.onHint("Building");
				log("hint after rule active={} (rule wins: PvP)", active());
				Module fps = SwoopCore.MODULES.get("fps");
				boolean was = fps.isUserEnabled();
				fps.setUserEnabled(!was);
				SwoopCore.saveConfig();
				String json = String.valueOf(Profiles.store().export(pvp.id())).replaceAll("\\s", "");
				log("edit captured into active: fps enabled now {} in profile {}", !was, json.contains("\"fps\":{\"enabled\":" + !was));
				fps.setUserEnabled(was);
				SwoopCore.saveConfig();
				Profiles.onLeave();
				log("after leave active={} (back to none)", active());
				return "";
			}
			default:
				return null;
		}
	}
}
