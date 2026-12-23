package com.swoopclient.mc.dev;

import com.swoopclient.common.Category;
import com.swoopclient.common.UiTheme;
import com.swoopclient.common.menus.MenuGeometry;
import com.swoopclient.common.menus.MenuItem;
import com.swoopclient.common.menus.MenuPreset;
import com.swoopclient.common.menus.MenuScreen;
import com.swoopclient.common.motion.Motion;
import com.swoopclient.mc.SwoopMod;
import com.swoopclient.mc.gui.SwoopSettingsScreen;
import com.swoopclient.mc.menus.SwoopTitleScreen;
import com.swoopclient.mc.gui.Theme;
import com.swoopclient.mc.menus.MenuEditorScreen;
import com.swoopclient.mc.menus.Menus;
import net.minecraft.client.MinecraftClient;
import net.minecraft.client.gui.screen.GameMenuScreen;

import java.util.ArrayList;
import java.util.List;

/**
 * Development only: compiled out of release builds, and off unless SWOOP_MENUS_SHOTS is set (to a
 * local offline server's host:port). Walks through every menu layout from inside the game (no OS
 * input) and saves screenshots/menus-*.png: each preset of the title screen, pause menu and
 * settings, the editor mid-drag, a preset switch as a 60 fps sequence, and a quick-join shortcut
 * actually joining the server. While it runs the motion clock advances exactly 1/60 s per frame.
 */
public final class MenusDevShots {
	public static final String TARGET = System.getenv("SWOOP_MENUS_SHOTS");
	public static final boolean ENABLED = TARGET != null;
	private static final long FRAME = 16_666_667L;
	private static long virtual = System.nanoTime();

	/** The script: each step runs once its wait is over. */
	private static final List<Runnable> steps = new ArrayList<Runnable>();
	private static int at;
	private static int wait = 120;
	private static int recordLeft;
	private static String recordName;
	private static int recordFrame;
	private static Runnable eachRecordedFrame;
	private static boolean built;
	private static String shortcutId;
	private static int joinWait;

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

	private MenusDevShots() {
	}

	public static void beforeFrame() {
		virtual += FRAME;
	}

	public static void afterFrame(MinecraftClient c) {
		c.options.pauseOnLostFocus = false;
		if (recordLeft > 0) {
			shot(c, String.format("menus-%s-%03d", recordName, recordFrame++));
			recordLeft--;
			if (eachRecordedFrame != null) {
				eachRecordedFrame.run();
			}
			return;
		}
		if (!built) {
			if (!(c.currentScreen instanceof SwoopTitleScreen)) {
				return;
			}
			build(c);
			built = true;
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

	private static void then(int frames, Runnable r) {
		steps.add(new Runnable() {
			@Override
			public void run() {
				r.run();
				wait = frames;
			}
		});
	}

	private static void record(String name, int frames, Runnable each) {
		recordName = name;
		recordFrame = 0;
		recordLeft = frames;
		eachRecordedFrame = each;
	}

	private static void build(final MinecraftClient c) {
		SwoopMod.LOGGER.info("MENUS dev shots: starting");
		// Title screen, every preset.
		for (final MenuPreset p : MenuPreset.values()) {
			then(45, new Runnable() {
				@Override
				public void run() {
					Menus.setPreset(MenuScreen.TITLE, p);
					c.setScreen(new SwoopTitleScreen());
				}
			});
			then(2, new Runnable() {
				@Override
				public void run() {
					shot(c, "menus-title-" + p.id());
				}
			});
		}
		// A preset switch, as a sequence: Swoop -> Sidebar, then Sidebar -> Dock.
		then(40, new Runnable() {
			@Override
			public void run() {
				Menus.setPreset(MenuScreen.TITLE, MenuPreset.CENTRED);
				c.setScreen(new SwoopTitleScreen());
			}
		});
		then(2, new Runnable() {
			@Override
			public void run() {
				Menus.setPreset(MenuScreen.TITLE, MenuPreset.SIDEBAR);
				record("switch", 36, null);
			}
		});
		then(2, new Runnable() {
			@Override
			public void run() {
				Menus.setPreset(MenuScreen.TITLE, MenuPreset.DOCK);
				record("switch2", 36, null);
			}
		});
		// Settings: the Menus tab, and the tabs/view variants.
		then(40, new Runnable() {
			@Override
			public void run() {
				Menus.setPreset(MenuScreen.TITLE, MenuPreset.CENTRED);
				c.setScreen(new SwoopSettingsScreen(new SwoopTitleScreen(), Category.MENUS));
			}
		});
		then(2, new Runnable() {
			@Override
			public void run() {
				shot(c, "menus-settings-menus");
			}
		});
		final String[][] variants = {{"top", "list"}, {"side", "grid"}, {"top", "grid"}};
		for (final String[] v : variants) {
			then(40, new Runnable() {
				@Override
				public void run() {
					Menus.SETTINGS_TABS.set(v[0]);
					Menus.SETTINGS_VIEW.set(v[1]);
					c.setScreen(new SwoopSettingsScreen(new SwoopTitleScreen(), Category.HUD));
				}
			});
			then(2, new Runnable() {
				@Override
				public void run() {
					shot(c, "menus-settings-" + v[0] + "-" + v[1]);
				}
			});
		}
		// The editor, and a drag with snapping, recorded.
		then(40, new Runnable() {
			@Override
			public void run() {
				Menus.SETTINGS_TABS.set("side");
				Menus.SETTINGS_VIEW.set("list");
				SwoopMod.saveConfig();
				c.setScreen(new MenuEditorScreen(new SwoopTitleScreen(), MenuScreen.TITLE));
			}
		});
		then(2, new Runnable() {
			@Override
			public void run() {
				shot(c, "menus-editor");
				final MenuEditorScreen e = (MenuEditorScreen) c.currentScreen;
				final MenuGeometry.Box b = e.debugBox("quit");
				final int sx = b.x + b.w / 2;
				final int sy = b.y + b.h / 2;
				// Aim just off the screen's centre line, so the snap visibly pulls it in.
				final int tx = e.width / 2 + 3;
				final int ty = e.height - 40;
				e.debugPress(sx, sy);
				final int[] n = {0};
				record("drag", 30, new Runnable() {
					@Override
					public void run() {
						n[0]++;
						float k = Math.min(1, n[0] / 22f);
						e.debugDrag(Math.round(sx + (tx - sx) * k), Math.round(sy + (ty - sy) * k));
						if (n[0] == 18) {
							shot(c, "menus-editor-drag");
						}
						if (n[0] == 29) {
							e.debugRelease(tx, ty);
						}
					}
				});
			}
		});
		then(30, new Runnable() {
			@Override
			public void run() {
				shot(c, "menus-editor-dropped");
				Menus.layouts().reset(MenuScreen.TITLE, MenuPreset.CENTRED);
				Menus.save();
			}
		});
		// A quick-join shortcut on the title screen, used for real.
		then(40, new Runnable() {
			@Override
			public void run() {
				MenuItem item = Menus.layout(MenuScreen.TITLE).addShortcut(MenuItem.Kind.JOIN_SERVER, TARGET, "Test server");
				shortcutId = item.id;
				Menus.save();
				c.setScreen(new SwoopTitleScreen());
			}
		});
		then(2, new Runnable() {
			@Override
			public void run() {
				shot(c, "menus-title-shortcut");
				SwoopMod.LOGGER.info("MENUS pressing shortcut {} -> {}", shortcutId, TARGET);
				((SwoopTitleScreen) c.currentScreen).debugActivate(shortcutId);
				joinWait = 0;
			}
		});
		steps.add(new Runnable() {
			@Override
			public void run() {
				if (c.world == null && joinWait++ < 900) {
					at--; // keep waiting for the join
					return;
				}
				SwoopMod.LOGGER.info("MENUS quick-join {}", c.world != null ? "connected to " + TARGET : "timed out");
				wait = 80;
			}
		});
		then(2, new Runnable() {
			@Override
			public void run() {
				shot(c, "menus-joined");
			}
		});
		// The pause menu, every preset.
		for (final MenuPreset p : MenuPreset.values()) {
			then(35, new Runnable() {
				@Override
				public void run() {
					Menus.setPreset(MenuScreen.PAUSE, p);
					c.setScreen(new GameMenuScreen());
				}
			});
			then(2, new Runnable() {
				@Override
				public void run() {
					shot(c, "menus-pause-" + p.id());
				}
			});
		}
		then(35, new Runnable() {
			@Override
			public void run() {
				c.setScreen(new MenuEditorScreen(new GameMenuScreen(), MenuScreen.PAUSE));
			}
		});
		then(2, new Runnable() {
			@Override
			public void run() {
				shot(c, "menus-editor-pause");
			}
		});
		// The Classic theme leaves vanilla's menus alone.
		then(35, new Runnable() {
			@Override
			public void run() {
				Theme.set(UiTheme.CLASSIC);
				c.setScreen(new GameMenuScreen());
			}
		});
		then(2, new Runnable() {
			@Override
			public void run() {
				shot(c, "menus-pause-classic-theme");
				Theme.set(UiTheme.SWOOP);
				Menus.setPreset(MenuScreen.PAUSE, MenuPreset.CLASSIC);
				c.setScreen(null);
			}
		});
		// The title screen's "World" background: the capture taken when the pause menu opened.
		then(20, new Runnable() {
			@Override
			public void run() {
				Menus.layout(MenuScreen.TITLE).background = com.swoopclient.common.menus.MenuBackground.WORLD;
				Menus.save();
				c.world.disconnect();
				c.connect(null);
				c.setScreen(new SwoopTitleScreen());
			}
		});
		then(40, new Runnable() {
			@Override
			public void run() {
				shot(c, "menus-title-world-background");
			}
		});
		then(1, new Runnable() {
			@Override
			public void run() {
				Menus.layouts().reset(MenuScreen.TITLE, MenuPreset.CENTRED);
				Menus.save();
				SwoopMod.LOGGER.info("MENUS dev shots: done");
			}
		});
	}
}
