package com.swoopclient.mc.menus;

import com.swoopclient.common.menus.MenuItem;
import com.swoopclient.mc.SwoopMod;
import com.swoopclient.mc.gui.SwoopSettingsScreen;
import net.minecraft.client.MinecraftClient;
import net.minecraft.client.gui.screen.ConnectScreen;
import net.minecraft.client.gui.screen.Screen;
import net.minecraft.client.network.ServerInfo;
import net.minecraft.client.option.ServerList;
import net.minecraft.world.level.storage.LevelSummary;

import java.io.File;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Locale;

/** What the buttons players add to a menu do, and the servers and worlds they can point at. */
public final class Shortcuts {
	private Shortcuts() {
	}

	/** Whether a shortcut can be used on this screen (joining a server from the pause menu can't). */
	public static boolean usableInWorld(MenuItem item) {
		return item.kind == MenuItem.Kind.SWOOP_SETTINGS || item.kind == MenuItem.Kind.SCREENSHOTS;
	}

	/** Run a shortcut; {@code parent} is where Back returns to. */
	public static void run(MinecraftClient client, Screen parent, MenuItem item) {
		switch (item.kind) {
			case JOIN_SERVER:
				SwoopMod.LOGGER.info("Menu shortcut: joining {}", item.arg);
				com.swoopclient.mc.core.Mc.prepareJoin();
				//? if >=1.8 <1.8.2 {
				/*client.setScreen(new ConnectScreen(parent, client, new ServerInfo(item.label.isEmpty() ? item.arg : item.label, item.arg)));
				*///?} else {
				client.setScreen(new ConnectScreen(parent, client, new ServerInfo(item.label.isEmpty() ? item.arg : item.label, item.arg, false)));
				//?}
				break;
			case OPEN_WORLD:
				if (client.getCurrentSave().levelExists(item.arg)) {
					SwoopMod.LOGGER.info("Menu shortcut: opening world {}", item.arg);
					client.startIntegratedServer(item.arg, item.label.isEmpty() ? item.arg : item.label, null);
				} else {
					SwoopMod.LOGGER.warn("Menu shortcut: world {} no longer exists", item.arg);
				}
				break;
			case SWOOP_SETTINGS:
				client.setScreen(new SwoopSettingsScreen(parent));
				break;
			case SCREENSHOTS:
				openFolder(new File(client.runDirectory, "screenshots"));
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
			SwoopMod.LOGGER.warn("Could not open {}", dir, e);
		}
	}

	/** Saved servers: {name, address}. */
	public static List<String[]> servers(MinecraftClient client) {
		List<String[]> out = new ArrayList<String[]>();
		try {
			ServerList list = new ServerList(client);
			list.loadFile();
			for (int i = 0; i < list.size(); i++) {
				ServerInfo s = list.get(i);
				out.add(new String[] {s.name, s.address});
			}
		} catch (Exception e) {
			SwoopMod.LOGGER.debug("Could not read the server list", e);
		}
		return out;
	}

	/** Singleplayer worlds, most recently played first: {display name, folder}. */
	public static List<String[]> worlds(MinecraftClient client) {
		List<String[]> out = new ArrayList<String[]>();
		try {
			List<LevelSummary> levels = new ArrayList<LevelSummary>(client.getCurrentSave().getLevelList());
			Collections.sort(levels);
			for (LevelSummary l : levels) {
				out.add(new String[] {l.getDisplayName(), l.getFileName()});
			}
		} catch (Exception e) {
			SwoopMod.LOGGER.debug("Could not read the world list", e);
		}
		return out;
	}
}
