package com.swoopclient.beacon.velocity;

import com.google.inject.Inject;
import com.velocitypowered.api.command.SimpleCommand;
import com.velocitypowered.api.event.Subscribe;
import com.velocitypowered.api.event.connection.DisconnectEvent;
import com.velocitypowered.api.event.connection.PluginMessageEvent;
import com.velocitypowered.api.event.player.ServerPostConnectEvent;
import com.velocitypowered.api.event.proxy.ProxyInitializeEvent;
import com.velocitypowered.api.event.proxy.ProxyShutdownEvent;
import com.velocitypowered.api.plugin.Plugin;
import com.velocitypowered.api.plugin.annotation.DataDirectory;
import com.velocitypowered.api.proxy.Player;
import com.velocitypowered.api.proxy.ProxyServer;
import com.velocitypowered.api.proxy.ServerConnection;
import com.velocitypowered.api.proxy.messages.ChannelIdentifier;
import com.velocitypowered.api.proxy.messages.MinecraftChannelIdentifier;
import com.velocitypowered.api.scheduler.ScheduledTask;
import com.swoopclient.beacon.BeaconConfig;
import com.swoopclient.beacon.ChannelInjector;
import com.swoopclient.beacon.ProxyPolicy;
import com.swoopclient.beacon.ServerMessages;
import com.swoopclient.beacon.StatusRewriter;
import io.netty.channel.Channel;
import net.kyori.adventure.text.Component;
import org.slf4j.Logger;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collections;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicInteger;

@Plugin(id = "swoop-beacon", name = "Swoop Beacon", version = "0.1.0",
		description = "Tells Swoop Client what it needs to join, and which Swoop modules are off.",
		url = "https://swoopclient.com", authors = {"Xena Studios"})
public final class SwoopBeaconVelocity implements StatusRewriter.Settings {
	private static final ChannelIdentifier CHANNEL = MinecraftChannelIdentifier.from(ServerMessages.CHANNEL);

	private final ProxyServer proxy;
	private final Logger logger;
	private final Path dataDir;
	private final Set<UUID> swoopPlayers = ConcurrentHashMap.newKeySet();
	/** The last policy each player's backend sent, merged into the proxy's (ProxyPolicy). */
	private final Map<UUID, ProxyPolicy.Backend> backendPolicies = new ConcurrentHashMap<>();
	private final ChannelInjector injector = new ChannelInjector(this);
	private volatile BeaconConfig config = BeaconConfig.empty();
	private ScheduledTask injectTask;

	@Inject
	public SwoopBeaconVelocity(ProxyServer proxy, Logger logger, @DataDirectory Path dataDir) {
		this.proxy = proxy;
		this.logger = logger;
		this.dataDir = dataDir;
	}

	@Subscribe
	public void onInit(ProxyInitializeEvent event) {
		reload();
		proxy.getChannelRegistrar().register(CHANNEL);
		proxy.getCommandManager().register(proxy.getCommandManager().metaBuilder("swoopproxy").plugin(this).build(),
				new SwoopCommand());
		// The proxy binds its listeners after plugins start, so look for them for a while.
		AtomicInteger tries = new AtomicInteger();
		injectTask = proxy.getScheduler().buildTask(this, () -> {
			List<Channel> listeners;
			try {
				listeners = ChannelInjector.findServerChannels(proxy, "com.velocitypowered.");
			} catch (RuntimeException e) {
				logger.error("Swoop Beacon: looking for the proxy listener failed", e);
				injectTask.cancel();
				return;
			}
			if (!listeners.isEmpty()) {
				int hooked = injector.inject(listeners);
				logger.info("Advertising Swoop info on {} listener(s): {}", hooked, config.info.json);
				injectTask.cancel();
			} else if (tries.incrementAndGet() >= 60) {
				logger.error("Couldn't find the proxy's network listener, so status pings won't include Swoop info. "
						+ "Please report this with your Velocity version.");
				injectTask.cancel();
			}
		}).delay(500, TimeUnit.MILLISECONDS).repeat(1, TimeUnit.SECONDS).schedule();
	}

	@Subscribe
	public void onShutdown(ProxyShutdownEvent event) {
		injector.uninject();
	}

	@Override
	public String swoopJson() {
		return config.info.json;
	}

	@Subscribe
	public void onPluginMessage(PluginMessageEvent event) {
		if (!event.getIdentifier().getId().equals(ServerMessages.CHANNEL)) {
			return;
		}
		if (event.getSource() instanceof Player player) {
			// The proxy answers Swoop's hello itself; backends behind it never see it.
			event.setResult(PluginMessageEvent.ForwardResult.handled());
			if (ServerMessages.isHello(event.getData())) {
				swoopPlayers.add(player.getUniqueId());
				sendState(player);
			}
		} else if (event.getSource() instanceof ServerConnection backend) {
			// The client keeps one policy: send the backend's merged with the proxy's instead.
			ProxyPolicy.Backend policy = ProxyPolicy.parse(backend.getServerInfo().getName(), event.getData());
			if (policy != null) {
				event.setResult(PluginMessageEvent.ForwardResult.handled());
				Player player = backend.getPlayer();
				backendPolicies.put(player.getUniqueId(), policy);
				player.sendPluginMessage(CHANNEL, policyFor(player));
			}
		}
	}

	private byte[] policyFor(Player player) {
		String server = player.getCurrentServer().map(s -> s.getServerInfo().getName()).orElse(null);
		return ProxyPolicy.merged(config.disabledFor(server), config.profile, backendPolicies.get(player.getUniqueId()), server);
	}

	@Subscribe
	public void onServerSwitch(ServerPostConnectEvent event) {
		if (swoopPlayers.contains(event.getPlayer().getUniqueId())) {
			sendState(event.getPlayer());
		}
	}

	@Subscribe
	public void onDisconnect(DisconnectEvent event) {
		swoopPlayers.remove(event.getPlayer().getUniqueId());
		backendPolicies.remove(event.getPlayer().getUniqueId());
	}

	/** Policy for the player's current backend, then the configured waypoints. */
	private void sendState(Player player) {
		player.sendPluginMessage(CHANNEL, policyFor(player));
		player.sendPluginMessage(CHANNEL, ServerMessages.waypointClear());
		for (BeaconConfig.Waypoint w : config.waypoints) {
			player.sendPluginMessage(CHANNEL, w.message());
		}
	}

	private String reload() {
		Path file = dataDir.resolve("config.json");
		try {
			Files.createDirectories(dataDir);
			if (!Files.exists(file)) {
				Files.write(file, BeaconConfig.defaultJson(true).getBytes(StandardCharsets.UTF_8));
			}
			config = BeaconConfig.parse(new String(Files.readAllBytes(file), StandardCharsets.UTF_8));
		} catch (IOException e) {
			logger.error("Couldn't read {}: {}", file, e.toString());
			return "Couldn't read config.json: " + e.getMessage();
		}
		if (!config.warnings.isEmpty()) {
			logger.warn("config.json: {}", config.warnings);
		}
		for (Player p : proxy.getAllPlayers()) {
			if (swoopPlayers.contains(p.getUniqueId())) {
				sendState(p);
			}
		}
		return config.warnings.isEmpty() ? "Reloaded." : "Reloaded with warnings: " + config.warnings;
	}

	private final class SwoopCommand implements SimpleCommand {
		@Override
		public void execute(Invocation inv) {
			String[] args = inv.arguments();
			if (args.length >= 1 && args[0].equalsIgnoreCase("reload")) {
				inv.source().sendMessage(Component.text("Swoop Beacon: " + reload()));
				return;
			}
			if (args.length >= 3 && args[0].equalsIgnoreCase("notify")) {
				String rest = String.join(" ", Arrays.copyOfRange(args, 2, args.length));
				int bar = rest.indexOf('|');
				String title = bar < 0 ? rest : rest.substring(0, bar).trim();
				String text = bar < 0 ? "" : rest.substring(bar + 1).trim();
				List<Player> targets = new ArrayList<>();
				if (args[1].equals("*")) {
					targets.addAll(proxy.getAllPlayers());
				} else {
					Optional<Player> p = proxy.getPlayer(args[1]);
					p.ifPresent(targets::add);
				}
				int sent = 0;
				for (Player p : targets) {
					if (swoopPlayers.contains(p.getUniqueId())) {
						p.sendPluginMessage(CHANNEL, ServerMessages.notify(title, text, 6));
						sent++;
					}
				}
				inv.source().sendMessage(Component.text("Notification sent to " + sent + " Swoop player(s)."));
				return;
			}
			inv.source().sendMessage(Component.text(
					"Usage: /swoopproxy reload | /swoopproxy notify <player|*> <title> | <text>"));
		}

		@Override
		public boolean hasPermission(Invocation inv) {
			return inv.source().hasPermission("swoop.admin");
		}

		@Override
		public List<String> suggest(Invocation inv) {
			return inv.arguments().length <= 1 ? Arrays.asList("reload", "notify") : Collections.emptyList();
		}
	}
}
