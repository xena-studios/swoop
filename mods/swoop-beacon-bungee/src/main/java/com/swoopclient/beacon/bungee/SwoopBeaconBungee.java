package com.swoopclient.beacon.bungee;

import com.swoopclient.beacon.BeaconConfig;
import com.swoopclient.beacon.ChannelInjector;
import com.swoopclient.beacon.ProxyPolicy;
import com.swoopclient.beacon.ServerMessages;
import com.swoopclient.beacon.StatusRewriter;
import io.netty.channel.Channel;
import net.md_5.bungee.api.CommandSender;
import net.md_5.bungee.api.chat.TextComponent;
import net.md_5.bungee.api.connection.ProxiedPlayer;
import net.md_5.bungee.api.connection.Server;
import net.md_5.bungee.api.event.PlayerDisconnectEvent;
import net.md_5.bungee.api.event.PluginMessageEvent;
import net.md_5.bungee.api.event.ServerSwitchEvent;
import net.md_5.bungee.api.plugin.Command;
import net.md_5.bungee.api.plugin.Listener;
import net.md_5.bungee.api.plugin.Plugin;
import net.md_5.bungee.api.scheduler.ScheduledTask;
import net.md_5.bungee.event.EventHandler;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicInteger;

public final class SwoopBeaconBungee extends Plugin implements Listener, StatusRewriter.Settings {
	private final Set<UUID> swoopPlayers = ConcurrentHashMap.newKeySet();
	/** The last policy each player's backend sent, merged into the proxy's (ProxyPolicy). */
	private final Map<UUID, ProxyPolicy.Backend> backendPolicies = new ConcurrentHashMap<>();
	private final ChannelInjector injector = new ChannelInjector(this);
	private volatile BeaconConfig config = BeaconConfig.empty();
	private ScheduledTask injectTask;

	@Override
	public void onEnable() {
		reload();
		getProxy().registerChannel(ServerMessages.CHANNEL);
		getProxy().getPluginManager().registerListener(this, this);
		getProxy().getPluginManager().registerCommand(this, new SwoopCommand());
		// BungeeCord binds its listeners after plugins are enabled, so look for them for a while.
		AtomicInteger tries = new AtomicInteger();
		injectTask = getProxy().getScheduler().schedule(this, () -> {
			List<Channel> listeners;
			try {
				listeners = ChannelInjector.findServerChannels(getProxy(), "net.md_5.bungee.", "io.github.waterfallmc.");
			} catch (RuntimeException e) {
				getLogger().log(java.util.logging.Level.SEVERE, "Looking for the proxy listener failed", e);
				injectTask.cancel();
				return;
			}
			if (!listeners.isEmpty()) {
				int hooked = injector.inject(listeners);
				getLogger().info("Advertising Swoop info on " + hooked + " listener(s): " + config.info.json);
				injectTask.cancel();
			} else if (tries.incrementAndGet() >= 60) {
				getLogger().severe("Couldn't find the proxy's network listener, so status pings won't include Swoop info. "
						+ "Please report this with your BungeeCord/Waterfall version.");
				injectTask.cancel();
			}
		}, 500, 1000, TimeUnit.MILLISECONDS);
	}

	@Override
	public void onDisable() {
		injector.uninject();
	}

	@Override
	public String swoopJson() {
		return config.info.json;
	}

	@EventHandler
	public void onPluginMessage(PluginMessageEvent event) {
		if (!event.getTag().equals(ServerMessages.CHANNEL)) {
			return;
		}
		if (event.getSender() instanceof ProxiedPlayer) {
			// The proxy answers Swoop's hello itself; backends behind it never see it.
			event.setCancelled(true);
			ProxiedPlayer player = (ProxiedPlayer) event.getSender();
			if (ServerMessages.isHello(event.getData())) {
				swoopPlayers.add(player.getUniqueId());
				sendState(player);
			}
		} else if (event.getSender() instanceof Server && event.getReceiver() instanceof ProxiedPlayer) {
			// The client keeps one policy: send the backend's merged with the proxy's instead.
			Server backend = (Server) event.getSender();
			ProxyPolicy.Backend policy = ProxyPolicy.parse(backend.getInfo().getName(), event.getData());
			if (policy != null) {
				event.setCancelled(true);
				ProxiedPlayer player = (ProxiedPlayer) event.getReceiver();
				backendPolicies.put(player.getUniqueId(), policy);
				player.sendData(ServerMessages.CHANNEL, policyFor(player));
			}
		}
	}

	private byte[] policyFor(ProxiedPlayer player) {
		String server = player.getServer() == null ? null : player.getServer().getInfo().getName();
		return ProxyPolicy.merged(config.disabledFor(server), config.profile, backendPolicies.get(player.getUniqueId()), server);
	}

	@EventHandler
	public void onServerSwitch(ServerSwitchEvent event) {
		if (swoopPlayers.contains(event.getPlayer().getUniqueId())) {
			sendState(event.getPlayer());
		}
	}

	@EventHandler
	public void onDisconnect(PlayerDisconnectEvent event) {
		swoopPlayers.remove(event.getPlayer().getUniqueId());
		backendPolicies.remove(event.getPlayer().getUniqueId());
	}

	/** Policy for the player's current backend, then the configured waypoints. */
	private void sendState(ProxiedPlayer player) {
		player.sendData(ServerMessages.CHANNEL, policyFor(player));
		player.sendData(ServerMessages.CHANNEL, ServerMessages.waypointClear());
		for (BeaconConfig.Waypoint w : config.waypoints) {
			player.sendData(ServerMessages.CHANNEL, w.message());
		}
	}

	private String reload() {
		Path dir = getDataFolder().toPath();
		Path file = dir.resolve("config.json");
		try {
			Files.createDirectories(dir);
			if (!Files.exists(file)) {
				Files.write(file, BeaconConfig.defaultJson(true).getBytes(StandardCharsets.UTF_8));
			}
			config = BeaconConfig.parse(new String(Files.readAllBytes(file), StandardCharsets.UTF_8));
		} catch (IOException e) {
			getLogger().severe("Couldn't read " + file + ": " + e);
			return "Couldn't read config.json: " + e.getMessage();
		}
		if (!config.warnings.isEmpty()) {
			getLogger().warning("config.json: " + config.warnings);
		}
		for (ProxiedPlayer p : getProxy().getPlayers()) {
			if (swoopPlayers.contains(p.getUniqueId())) {
				sendState(p);
			}
		}
		return config.warnings.isEmpty() ? "Reloaded." : "Reloaded with warnings: " + config.warnings;
	}

	private final class SwoopCommand extends Command {
		SwoopCommand() {
			super("swoopproxy", "swoop.admin");
		}

		@Override
		public void execute(CommandSender sender, String[] args) {
			if (args.length >= 1 && args[0].equalsIgnoreCase("reload")) {
				sender.sendMessage(new TextComponent("Swoop Beacon: " + reload()));
				return;
			}
			if (args.length >= 3 && args[0].equalsIgnoreCase("notify")) {
				String rest = String.join(" ", Arrays.copyOfRange(args, 2, args.length));
				int bar = rest.indexOf('|');
				String title = bar < 0 ? rest : rest.substring(0, bar).trim();
				String text = bar < 0 ? "" : rest.substring(bar + 1).trim();
				List<ProxiedPlayer> targets = new ArrayList<>();
				if (args[1].equals("*")) {
					targets.addAll(getProxy().getPlayers());
				} else if (getProxy().getPlayer(args[1]) != null) {
					targets.add(getProxy().getPlayer(args[1]));
				}
				int sent = 0;
				for (ProxiedPlayer p : targets) {
					if (swoopPlayers.contains(p.getUniqueId())) {
						p.sendData(ServerMessages.CHANNEL, ServerMessages.notify(title, text, 6));
						sent++;
					}
				}
				sender.sendMessage(new TextComponent("Notification sent to " + sent + " Swoop player(s)."));
				return;
			}
			sender.sendMessage(new TextComponent("Usage: /swoopproxy reload | /swoopproxy notify <player|*> <title> | <text>"));
		}
	}
}
