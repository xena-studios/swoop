package com.swoopclient.beacon;

import org.bukkit.Bukkit;
import org.bukkit.entity.Player;
import org.bukkit.event.EventHandler;
import org.bukkit.event.HandlerList;
import org.bukkit.event.Listener;
import org.bukkit.event.player.PlayerQuitEvent;
import org.bukkit.plugin.Plugin;
import org.bukkit.plugin.messaging.PluginMessageListener;

import java.util.ArrayList;
import java.util.Collection;
import java.util.Collections;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Swoop's server API: when a Swoop player says hello on {@code swoop:main}, send them the
 * server's policy (the modules config.yml turns off). Also sends notifications.
 */
final class ServerApiChannel implements PluginMessageListener, Listener {
	private final Plugin plugin;
	private final Set<UUID> swoopPlayers = Collections.newSetFromMap(new ConcurrentHashMap<UUID, Boolean>());
	private volatile List<String> disabled = Collections.emptyList();
	private volatile String profile;

	ServerApiChannel(Plugin plugin) {
		this.plugin = plugin;
	}

	void register() {
		Bukkit.getMessenger().registerOutgoingPluginChannel(plugin, ServerMessages.CHANNEL);
		Bukkit.getMessenger().registerIncomingPluginChannel(plugin, ServerMessages.CHANNEL, this);
		Bukkit.getPluginManager().registerEvents(this, plugin);
	}

	void unregister() {
		Bukkit.getMessenger().unregisterOutgoingPluginChannel(plugin, ServerMessages.CHANNEL);
		Bukkit.getMessenger().unregisterIncomingPluginChannel(plugin, ServerMessages.CHANNEL, this);
		HandlerList.unregisterAll(this);
		swoopPlayers.clear();
	}

	@EventHandler
	public void onQuit(PlayerQuitEvent event) {
		swoopPlayers.remove(event.getPlayer().getUniqueId());
	}

	/** New policy from config.yml; sent to every Swoop player online now. */
	void setDisabled(List<String> modules) {
		disabled = Collections.unmodifiableList(new ArrayList<String>(modules));
		for (Player p : swoopPlayersOnline()) {
			sendPolicy(p);
		}
	}

	List<String> disabled() {
		return disabled;
	}

	/** The Swoop profile to suggest (config.yml {@code profile}), or null. */
	void setProfile(String profile) {
		this.profile = profile == null || profile.trim().isEmpty() ? null : profile.trim();
	}

	@Override
	public void onPluginMessageReceived(String channel, Player player, byte[] message) {
		if (!ServerMessages.CHANNEL.equals(channel) || !ServerMessages.isHello(message)) {
			return;
		}
		swoopPlayers.add(player.getUniqueId());
		sendPolicy(player);
	}

	void sendPolicy(Player player) {
		player.sendPluginMessage(plugin, ServerMessages.CHANNEL, ServerMessages.policy(disabled, profile));
	}

	void sendNotification(Player player, String title, String text, double seconds) {
		player.sendPluginMessage(plugin, ServerMessages.CHANNEL, ServerMessages.notify(title, text, seconds));
	}

	boolean isSwoop(Player player) {
		return swoopPlayers.contains(player.getUniqueId());
	}

	Collection<Player> swoopPlayersOnline() {
		List<Player> out = new ArrayList<Player>();
		for (UUID id : swoopPlayers) {
			Player p = Bukkit.getPlayer(id);
			if (p == null) {
				swoopPlayers.remove(id); // left the server
			} else {
				out.add(p);
			}
		}
		return out;
	}
}
