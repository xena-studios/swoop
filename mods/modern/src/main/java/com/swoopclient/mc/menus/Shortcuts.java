package com.swoopclient.mc.menus;

import com.swoopclient.common.menus.MenuItem;
import com.swoopclient.mc.core.SwoopCore;
import com.swoopclient.mc.gui.SwoopSettingsScreen;
import com.swoopclient.mc.platform.Mc;
import net.minecraft.client.Minecraft;
import net.minecraft.client.gui.screens.ConnectScreen;
import net.minecraft.client.gui.screens.Screen;
import net.minecraft.client.multiplayer.ServerData;
import net.minecraft.client.multiplayer.ServerList;
//? if >=1.17 {
import net.minecraft.client.multiplayer.resolver.ServerAddress;
//?}
import net.minecraft.world.level.storage.LevelSummary;

import java.io.File;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Locale;

/** What the buttons players add to a menu do, and the servers and worlds they can point at. */
public final class Shortcuts {
	private static List<String[]> worlds;

	private Shortcuts() {
	}

	/** Whether a shortcut can be used from inside a world (joining a server from the pause menu can't). */
	public static boolean usableInWorld(MenuItem item) {
		return item.kind == MenuItem.Kind.SWOOP_SETTINGS || item.kind == MenuItem.Kind.SCREENSHOTS;
	}

	/** Run a shortcut; {@code parent} is where Back returns to. */
	public static void run(Screen parent, MenuItem item) {
		Minecraft client = Mc.client();
		switch (item.kind) {
			case JOIN_SERVER: {
				SwoopCore.LOG.info("Menu shortcut: joining {}", item.arg);
				String name = item.label.isEmpty() ? item.arg : item.label;
				//? if >=1.20.5 {
				ServerData data = new ServerData(name, item.arg, ServerData.Type.OTHER);
				ConnectScreen.startConnecting(parent, client, ServerAddress.parseString(item.arg), data, false, null);
				//?} else if >=1.20.2 {
				/*ServerData data = new ServerData(name, item.arg, ServerData.Type.OTHER);
				ConnectScreen.startConnecting(parent, client, ServerAddress.parseString(item.arg), data, false);
				*///?} else if <1.17 {
				/*ServerData data = new ServerData(name, item.arg, false);
				Mc.setScreen(new ConnectScreen(parent, client, data));
				*///?} else if <1.20 {
				/*ServerData data = new ServerData(name, item.arg, false);
				ConnectScreen.startConnecting(parent, client, ServerAddress.parseString(item.arg), data);
				*///?} else {
				/*ServerData data = new ServerData(name, item.arg, false);
				ConnectScreen.startConnecting(parent, client, ServerAddress.parseString(item.arg), data, false);
				*///?}
				break;
			}
			case OPEN_WORLD:
				SwoopCore.LOG.info("Menu shortcut: opening world {}", item.arg);
				//? if >=1.20.5 {
				client.createWorldOpenFlows().openWorld(item.arg, () -> Mc.setScreen(parent));
				//?} else if >=1.20.3 {
				/*client.createWorldOpenFlows().checkForBackupAndLoad(item.arg, () -> Mc.setScreen(parent));
				*///?} else if >=1.19 {
				/*client.createWorldOpenFlows().loadLevel(parent, item.arg);
				*///?} else if >=1.16 {
				/*client.loadLevel(item.arg);
				*///?} else {
				/*client.selectLevel(item.arg, item.arg, null);
				*///?}
				break;
			case SWOOP_SETTINGS:
				Mc.setScreen(new SwoopSettingsScreen(parent));
				break;
			case SCREENSHOTS:
				openFolder(new File(client.gameDirectory, "screenshots"));
				break;
			default:
				break;
		}
	}

	/** Open a folder in the system's file browser. */
	public static void openFolder(File dir) {
		dir.mkdirs();
		String os = System.getProperty("os.name", "").toLowerCase(Locale.ROOT);
		String[] cmd = os.contains("mac") ? new String[] {"open", dir.getAbsolutePath()}
				: os.contains("win") ? new String[] {"explorer", dir.getAbsolutePath()}
				: new String[] {"xdg-open", dir.getAbsolutePath()};
		try {
			new ProcessBuilder(cmd).start();
		} catch (Exception e) {
			SwoopCore.LOG.warn("Could not open {}", dir, e);
		}
	}

	/** Saved servers: {name, address}. */
	public static List<String[]> servers() {
		List<String[]> out = new ArrayList<String[]>();
		try {
			ServerList list = new ServerList(Mc.client());
			list.load();
			for (int i = 0; i < list.size(); i++) {
				ServerData s = list.get(i);
				out.add(new String[] {s.name, s.ip});
			}
		} catch (Exception e) {
			SwoopCore.LOG.debug("Could not read the server list", e);
		}
		return out;
	}

	/**
	 * Singleplayer worlds, most recently played first: {display name, folder}. Read in the
	 * background the first time (empty until then).
	 */
	public static synchronized List<String[]> worlds() {
		if (worlds == null) {
			worlds = new ArrayList<String[]>();
			try {
				//? if >=1.19 {
				Mc.client().getLevelSource().loadLevelSummaries(Mc.client().getLevelSource().findLevelCandidates())
						.thenAccept(Shortcuts::setWorlds);
				//?} else {
				/*final List<LevelSummary> found = Mc.client().getLevelSource().getLevelList();
				java.util.concurrent.CompletableFuture.runAsync(() -> setWorlds(found));
				*///?}
			} catch (Exception e) {
				SwoopCore.LOG.debug("Could not read the world list", e);
			}
		}
		return worlds;
	}

	/** Read the world list again next time (a world was made or deleted). */
	public static synchronized void forgetWorlds() {
		worlds = null;
	}

	private static synchronized void setWorlds(List<LevelSummary> levels) {
		List<LevelSummary> sorted = new ArrayList<LevelSummary>(levels);
		Collections.sort(sorted);
		List<String[]> out = new ArrayList<String[]>();
		for (LevelSummary l : sorted) {
			out.add(new String[] {l.getLevelName(), l.getLevelId()});
		}
		worlds = out;
	}
}
