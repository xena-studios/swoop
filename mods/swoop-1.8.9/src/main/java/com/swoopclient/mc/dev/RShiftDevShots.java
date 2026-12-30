package com.swoopclient.mc.dev;

import com.swoopclient.common.Module;
import com.swoopclient.common.UiTheme;
import com.swoopclient.common.motion.Motion;
import com.swoopclient.common.profiles.Profile;
import com.swoopclient.common.profiles.ProfileStore;
import com.swoopclient.mc.SwoopMod;
import com.swoopclient.mc.core.SwoopCore;
import com.swoopclient.mc.core.Profiles;
import com.swoopclient.mc.gui.SwoopSettingsScreen;
import com.swoopclient.mc.gui.Interface;
import com.swoopclient.mc.hud.HudEditorScreen;
import com.swoopclient.mc.menus.Menus;
import com.swoopclient.mc.menus.SwoopTitleScreen;
import net.minecraft.client.MinecraftClient;
import net.minecraft.client.gui.screen.ConnectScreen;
import net.minecraft.client.option.KeyBinding;
import net.minecraft.client.world.ClientWorld;
import org.lwjgl.input.Keyboard;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.Locale;

/**
 * Development only: compiled out of release builds, and off unless SWOOP_RSHIFT_SHOTS is set (to a
 * local offline server running the Swoop beacon, as host:port). Walks the Right Shift menu from
 * inside the game (no OS input) and saves screenshots/rshift-*.png: edit mode over the world, the
 * profile switcher, the Mods grid, search, a module page, a server-blocked module, each section,
 * profiles switching by server hint and by the player's own rule, the Classic theme, and frame
 * sequences of opening, closing and page changes. It also times frames with the menu open, with
 * and without blur. While it runs the motion clock advances exactly 1/60 s per frame.
 */
public final class RShiftDevShots {
	public static final String TARGET = System.getenv("SWOOP_RSHIFT_SHOTS");
	public static final boolean ENABLED = TARGET != null && !TARGET.isEmpty();
	private static final long FRAME = 16_666_667L;
	private static long virtual = System.nanoTime();

	private static final List<Runnable> steps = new ArrayList<Runnable>();
	private static int at;
	private static int wait = 60;
	private static int recordLeft;
	private static String recordName;
	private static int recordFrame;
	private static boolean built;
	/** Waiting for the world after a connect (steps pause until it's there and settled). */
	private static int joinSettle = -1;
	/** Frame timing: frames left to time, and the running total. */
	private static int timeLeft;
	private static String timeName;
	private static long timeStart;
	private static int timeFrames;

	static {
		if (ENABLED) {
			Motion.setClock(new Motion.Clock() {
				@Override
				public long nanos() {
					return virtual;
				}
			});
		}
	}

	private RShiftDevShots() {
	}

	public static void beforeFrame() {
		virtual += FRAME;
	}

	public static void afterFrame(MinecraftClient c) {
		c.options.pauseOnLostFocus = false;
		if (timeLeft > 0) {
			if (timeFrames == 0) {
				timeStart = System.nanoTime();
			}
			timeFrames++;
			if (--timeLeft == 0) {
				double ms = (System.nanoTime() - timeStart) / 1e6 / Math.max(1, timeFrames - 1);
				log(String.format(Locale.ROOT, "fps %s: %.2f ms/frame = %.0f fps over %d frames (game says %d fps)",
						timeName, ms, 1000.0 / ms, timeFrames, com.swoopclient.mc.core.Mc.fps()));
			}
			return;
		}
		if (recordLeft > 0) {
			shot(c, String.format(Locale.ROOT, "rshift-seq-%s-%03d", recordName, recordFrame++));
			recordLeft--;
			return;
		}
		if (!built) {
			if (!(c.currentScreen instanceof SwoopTitleScreen)) {
				return;
			}
			build(c);
			built = true;
		}
		if (joinSettle >= 0) {
			if (c.world == null || c.player == null || joinSettle++ < 150) {
				return;
			}
			joinSettle = -1;
		}
		if (wait > 0) {
			wait--;
			return;
		}
		if (at < steps.size()) {
			steps.get(at++).run();
		}
	}

	private static void shot(MinecraftClient c, String name) {
		Shots.save(c, name + ".png");
	}

	private static void log(String s) {
		SwoopMod.LOGGER.info("RSHIFT " + s);
	}

	private static void then(final int frames, final Runnable r) {
		steps.add(new Runnable() {
			@Override
			public void run() {
				r.run();
				wait = frames;
			}
		});
	}

	private static void snap(final MinecraftClient c, final String name) {
		then(2, new Runnable() {
			@Override
			public void run() {
				shot(c, "rshift-" + name);
			}
		});
	}

	private static void record(String name, int frames) {
		recordName = name;
		recordFrame = 0;
		recordLeft = frames;
	}

	private static void time(String name, int frames) {
		timeName = name;
		timeLeft = frames;
		timeFrames = 0;
	}

	/** The Right Shift key going down, exactly as the game reports a key press to key bindings. */
	private static void pressRightShift(MinecraftClient c) {
		int code = SwoopCore.OPEN_SETTINGS.getCode();
		if (c.currentScreen != null) {
			// With a screen open the key goes to the screen, as it does in the game.
			if (c.currentScreen instanceof HudEditorScreen) {
				((HudEditorScreen) c.currentScreen).debugKey('\0', code);
			} else if (c.currentScreen instanceof SwoopSettingsScreen) {
				((SwoopSettingsScreen) c.currentScreen).debugKey('\0', code);
			}
			return;
		}
		KeyBinding.setKeyPressed(code, true);
		KeyBinding.onKeyPressed(code);
		KeyBinding.setKeyPressed(code, false);
	}

	private static SwoopSettingsScreen panel(MinecraftClient c) {
		return c.currentScreen instanceof SwoopSettingsScreen ? (SwoopSettingsScreen) c.currentScreen : null;
	}

	private static Module module(String id) {
		return SwoopCore.MODULES.get(id);
	}

	private static void connect(MinecraftClient c) {
		String[] hp = TARGET.split(":");
		com.swoopclient.mc.core.Mc.prepareJoin();
		c.setScreen(new ConnectScreen(new SwoopTitleScreen(), c, hp[0], hp.length > 1 ? Integer.parseInt(hp[1]) : 25565));
		joinSettle = 0;
	}

	private static String screen(MinecraftClient c) {
		return c.currentScreen == null ? "none" : c.currentScreen.getClass().getSimpleName();
	}

	private static String active() {
		Profile p = Profiles.store().active();
		return p == null ? "none" : p.name();
	}

	private static void build(final MinecraftClient c) {
		log("starting; profiles file " + Profiles.file());
		c.options.vsync = false;
		c.options.maxFramerate = 260;

		// Two profiles to start with: Everyday (the default) and Bedwars, which the server suggests.
		then(1, new Runnable() {
			@Override
			public void run() {
				ProfileStore s = Profiles.store();
				for (Profile p : new ArrayList<Profile>(s.all())) {
					s.delete(p.id());
				}
				Profile everyday = s.create("Everyday", SwoopCore.MODULES, SwoopCore.config());
				s.setDefault(everyday.id());
				if (module("cps") != null) module("cps").setUserEnabled(true);
				if (module("keystrokes") != null) module("keystrokes").setUserEnabled(false);
				s.create("Bedwars", SwoopCore.MODULES, SwoopCore.config());
				s.apply(null, SwoopCore.MODULES, SwoopCore.config());
				Profiles.save();
				log("profiles: " + s.all().size() + ", default " + s.defaultProfile().name() + ", active " + active());
				connect(c);
			}
		});
		// In the world: the server suggested Bedwars, over the default.
		then(4, new Runnable() {
			@Override
			public void run() {
				log("joined; active profile " + active() + " (expect Bedwars: no rule, server hint beats default)");
			}
		});
		snap(c, "01-world-hint-toast");

		// Right Shift: edit mode, opening as a sequence.
		then(0, new Runnable() {
			@Override
			public void run() {
				pressRightShift(c);
				record("open", 24);
			}
		});
		then(20, new Runnable() {
			@Override
			public void run() {
				log("after Right Shift: " + screen(c));
			}
		});
		snap(c, "02-edit-mode");
		then(10, new Runnable() {
			@Override
			public void run() {
				if (c.currentScreen instanceof HudEditorScreen) ((HudEditorScreen) c.currentScreen).debugSwitcher(true);
			}
		});
		snap(c, "03-profile-switcher");
		then(4, new Runnable() {
			@Override
			public void run() {
				if (c.currentScreen instanceof HudEditorScreen) ((HudEditorScreen) c.currentScreen).debugSwitcher(false);
			}
		});

		// Mods: edit mode -> panel, as a sequence.
		then(0, new Runnable() {
			@Override
			public void run() {
				c.setScreen(new SwoopSettingsScreen(c.currentScreen, SwoopSettingsScreen.Section.MODS));
				record("to-panel", 30);
			}
		});
		then(20, new Runnable() {
			@Override
			public void run() {
			}
		});
		snap(c, "04-mods-grid");
		then(4, new Runnable() {
			@Override
			public void run() {
				panel(c).debugFavourite(module("keystrokes"));
				panel(c).debugFavourite(module("zoom"));
				panel(c).debugFocus(1);
			}
		});
		snap(c, "05-favourites-focus");
		then(6, new Runnable() {
			@Override
			public void run() {
				panel(c).debugFocus(-1);
				panel(c).debugSearch("zom");
			}
		});
		snap(c, "06-search-module");
		then(6, new Runnable() {
			@Override
			public void run() {
				panel(c).debugSearch("outline");
			}
		});
		snap(c, "07-search-setting");
		then(6, new Runnable() {
			@Override
			public void run() {
				panel(c).debugSearch("");
				panel(c).debugOpen(module("keystrokes"));
				record("page-in", 24);
			}
		});
		then(10, null0());
		snap(c, "08-module-page");
		then(0, new Runnable() {
			@Override
			public void run() {
				panel(c).debugKey('\0', Keyboard.KEY_BACK);
				record("page-back", 24);
			}
		});
		then(10, new Runnable() {
			@Override
			public void run() {
				panel(c).debugOpen(module("zoom"));
			}
		});
		snap(c, "09-blocked-module");
		then(6, new Runnable() {
			@Override
			public void run() {
				panel(c).debugKey('\0', Keyboard.KEY_ESCAPE);
				panel(c).debugSection(SwoopSettingsScreen.Section.HUD);
			}
		});
		snap(c, "10-hud-section");
		then(0, new Runnable() {
			@Override
			public void run() {
				panel(c).debugSection(SwoopSettingsScreen.Section.PROFILES);
				record("section", 24);
			}
		});
		then(10, null0());
		snap(c, "11-profiles");
		then(6, new Runnable() {
			@Override
			public void run() {
				panel(c).debugSection(SwoopSettingsScreen.Section.PREFERENCES);
			}
		});
		snap(c, "12-preferences");

		// Frame timing: the world alone, the panel with blur, the panel without, edit mode.
		then(30, new Runnable() {
			@Override
			public void run() {
				panel(c).debugSection(SwoopSettingsScreen.Section.MODS);
			}
		});
		then(2, new Runnable() {
			@Override
			public void run() {
				time("panel, blur on", 300);
			}
		});
		then(30, new Runnable() {
			@Override
			public void run() {
				Interface.MODULE.blur.set(false);
			}
		});
		then(2, new Runnable() {
			@Override
			public void run() {
				time("panel, blur off", 300);
			}
		});
		snap(c, "13-panel-no-blur");
		then(30, new Runnable() {
			@Override
			public void run() {
				Interface.MODULE.blur.set(true);
				c.setScreen(null);
			}
		});
		then(2, new Runnable() {
			@Override
			public void run() {
				time("world, no menu", 300);
			}
		});
		then(30, new Runnable() {
			@Override
			public void run() {
				pressRightShift(c);
			}
		});
		then(2, new Runnable() {
			@Override
			public void run() {
				time("edit mode, blur on", 300);
			}
		});
		// Right Shift again leaves edit mode, as a sequence.
		then(0, new Runnable() {
			@Override
			public void run() {
				pressRightShift(c);
				record("close", 24);
			}
		});
		then(4, new Runnable() {
			@Override
			public void run() {
				log("after Right Shift in edit mode: " + screen(c));
			}
		});

		// The player's own rule: PvP for this server. Leave, rejoin: the rule beats the hint.
		then(10, new Runnable() {
			@Override
			public void run() {
				ProfileStore s = Profiles.store();
				Profile pvp = s.create("PvP", SwoopCore.MODULES, SwoopCore.config());
				s.setServers(pvp.id(), Arrays.asList("localhost", "127.0.0.1", "*.example.net"));
				Profiles.save();
				log("made PvP for " + pvp.servers() + "; leaving (active " + active() + ")");
				c.world.disconnect();
				c.connect((ClientWorld) null);
				c.setScreen(new SwoopTitleScreen());
			}
		});
		then(40, new Runnable() {
			@Override
			public void run() {
				log("left the server; active profile " + active() + " (expect none, as before joining)");
				connect(c);
			}
		});
		then(4, new Runnable() {
			@Override
			public void run() {
				log("rejoined; active profile " + active() + " (expect PvP: the player's rule beats the server's hint)");
			}
		});
		snap(c, "14-rule-toast");
		then(10, new Runnable() {
			@Override
			public void run() {
				c.setScreen(new SwoopSettingsScreen(new HudEditorScreen(null), SwoopSettingsScreen.Section.PROFILES));
			}
		});
		snap(c, "15-profiles-three");
		then(4, new Runnable() {
			@Override
			public void run() {
				Profile everyday = null;
				for (Profile p : Profiles.store().all()) {
					if (p.name().equals("Everyday")) everyday = p;
				}
				Profiles.use(everyday, "Switched by you");
				log("switched by hand; active " + active());
			}
		});
		snap(c, "16-switched-toast");

		// Classic theme.
		then(10, new Runnable() {
			@Override
			public void run() {
				SwoopCore.config().setTheme(UiTheme.CLASSIC);
				c.setScreen(new SwoopSettingsScreen(null, SwoopSettingsScreen.Section.MODS));
			}
		});
		snap(c, "17-classic-panel");
		for (final String look : new String[] {"pixel-mods", "pixel-settings", "tabs-top", "list"}) {
			then(12, new Runnable() {
				@Override
				public void run() {
					Menus.SETTINGS_TABS.set(look.equals("tabs-top") ? "top" : "side");
					Menus.SETTINGS_VIEW.set(look.equals("list") ? "list" : "grid");
					SwoopCore.config().setTheme(look.startsWith("pixel") ? UiTheme.PIXEL : UiTheme.SWOOP);
					c.setScreen(new SwoopSettingsScreen(null, look.equals("pixel-settings") ? SwoopSettingsScreen.Section.PREFERENCES
							: SwoopSettingsScreen.Section.MODS));
				}
			});
			snap(c, "17-" + look);
		}
		then(1, new Runnable() {
			@Override
			public void run() {
				Menus.SETTINGS_VIEW.set("grid");
				SwoopCore.config().setTheme(UiTheme.CLASSIC);
			}
		});
		then(4, new Runnable() {
			@Override
			public void run() {
				c.setScreen(null);
				pressRightShift(c);
			}
		});
		snap(c, "18-classic-edit-mode");
		then(4, new Runnable() {
			@Override
			public void run() {
				SwoopCore.config().setTheme(UiTheme.SWOOP);
				c.setScreen(null);
				Interface.MODULE.reduceMotion.set(true);
				pressRightShift(c);
				record("reduced-open", 6);
			}
		});
		then(10, new Runnable() {
			@Override
			public void run() {
				Interface.MODULE.reduceMotion.set(false);
				c.setScreen(null);
				log("done");
			}
		});
		then(20, new Runnable() {
			@Override
			public void run() {
				c.scheduleStop();
			}
		});
	}

	private static Runnable null0() {
		return new Runnable() {
			@Override
			public void run() {
			}
		};
	}
}
