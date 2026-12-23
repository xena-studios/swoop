package com.swoopclient.beacon;

import org.bukkit.Bukkit;
import org.bukkit.command.Command;
import org.bukkit.command.CommandSender;
import org.bukkit.configuration.file.FileConfiguration;
import org.bukkit.entity.Player;
import org.bukkit.plugin.java.JavaPlugin;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collection;
import java.util.Collections;
import java.util.List;

/**
 * Swoop Beacon: tells Swoop Client what it needs to join this server (client
 * version, loader, and a pack of client-side mods) by adding an {@code swoop}
 * field to status pings, and speaks Swoop's server API to Swoop players
 * (turning modules off, notifications). See docs/server-protocol.md.
 */
public final class SwoopBeacon extends JavaPlugin implements StatusRewriter.Settings {
	private volatile SwoopInfo info = SwoopInfo.of("", "", "", "");
	private ChannelInjector injector;
	private ServerApiChannel api;

	@Override
	public void onEnable() {
		saveDefaultConfig();
		api = new ServerApiChannel(this);
		api.register();
		loadInfo();
		injector = new ChannelInjector(this);
		try {
			// CraftServer#getServer() is the MinecraftServer, whose listeners the injector finds.
			Object minecraftServer = getServer().getClass().getMethod("getServer").invoke(getServer());
			int channels = injector.inject(minecraftServer);
			getLogger().info("Advertising Swoop info on " + channels + " listener(s): " + info.json);
		} catch (Exception e) {
			getLogger().severe("Couldn't hook the server's network listener, so status pings won't include "
				+ "Swoop info. Please report this with your server version. (" + e + ")");
		}
	}

	@Override
	public void onDisable() {
		if (injector != null) {
			injector.uninject();
		}
		if (api != null) {
			api.unregister();
		}
	}

	@Override
	public String swoopJson() {
		return info.json;
	}

	private void loadInfo() {
		reloadConfig();
		FileConfiguration c = getConfig();
		info = SwoopInfo.of(c.getString("game"), c.getString("loader"), c.getString("pack.url"), c.getString("pack.sha1"));
		if (!info.warnings.isEmpty()) {
			getLogger().warning("config.yml: " + info.warnings);
		}
		List<String> disabled = new ArrayList<String>();
		for (String id : c.getStringList("modules.disabled")) {
			String trimmed = id == null ? "" : id.trim().toLowerCase();
			if (ServerMessages.validModuleId(trimmed)) {
				disabled.add(trimmed);
			} else if (!trimmed.isEmpty()) {
				getLogger().warning("config.yml: modules.disabled: '" + id + "' isn't a module id; ignored.");
			}
		}
		api.setProfile(c.getString("profile", ""));
		api.setDisabled(disabled);
		if (!disabled.isEmpty()) {
			getLogger().info("Swoop modules turned off for players: " + disabled);
		}
	}

	@Override
	public boolean onCommand(CommandSender sender, Command command, String label, String[] args) {
		if (args.length == 1 && args[0].equalsIgnoreCase("reload")) {
			loadInfo();
			sender.sendMessage("[Swoop] Reloaded. Advertising: " + info.json);
			sender.sendMessage("[Swoop] Modules off: " + describe(api.disabled()) + " (sent to "
				+ api.swoopPlayersOnline().size() + " Swoop player(s))");
			if (!info.warnings.isEmpty()) {
				sender.sendMessage("[Swoop] Warning: " + info.warnings);
			}
			return true;
		}
		if (args.length >= 3 && args[0].equalsIgnoreCase("notify")) {
			return notify(sender, label, args);
		}
		sender.sendMessage("[Swoop] Advertising: " + info.json);
		sender.sendMessage("[Swoop] Modules off: " + describe(api.disabled()) + "; Swoop players online: "
			+ api.swoopPlayersOnline().size());
		sender.sendMessage("[Swoop] /" + label + " reload - reload config.yml");
		sender.sendMessage("[Swoop] /" + label + " notify <player|*> <title> | <text> - show Swoop players a toast");
		return true;
	}

	/** {@code /swoop notify <player|*> <title> | <text>} */
	private boolean notify(CommandSender sender, String label, String[] args) {
		String rest = join(Arrays.copyOfRange(args, 2, args.length));
		int bar = rest.indexOf('|');
		String title = (bar < 0 ? rest : rest.substring(0, bar)).trim();
		String text = bar < 0 ? "" : rest.substring(bar + 1).trim();
		Collection<Player> targets;
		if (args[1].equals("*")) {
			targets = api.swoopPlayersOnline();
		} else {
			Player p = Bukkit.getPlayerExact(args[1]);
			if (p == null) {
				sender.sendMessage("[Swoop] No player named " + args[1] + " is online.");
				return true;
			}
			targets = Collections.singletonList(p);
		}
		int sent = 0;
		for (Player p : targets) {
			if (api.isSwoop(p)) {
				api.sendNotification(p, title, text, 5);
				sent++;
			}
		}
		sender.sendMessage("[Swoop] Notification sent to " + sent + " Swoop player(s).");
		return true;
	}

	private static String describe(List<String> modules) {
		return modules.isEmpty() ? "none" : modules.toString();
	}

	private static String join(String[] parts) {
		StringBuilder sb = new StringBuilder();
		for (String p : parts) {
			sb.append(sb.length() == 0 ? "" : " ").append(p);
		}
		return sb.toString();
	}
}
