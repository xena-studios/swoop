package com.swoopclient.mc.serverapi;

import com.swoopclient.mc.core.SwoopCore;
import com.swoopclient.common.Brand;
import com.swoopclient.common.Module;
import com.swoopclient.common.serverapi.SwoopProtocol;
import com.swoopclient.common.serverapi.Notification;
import com.swoopclient.common.serverapi.PolicySource;
import com.swoopclient.common.serverapi.ServerApi;
import com.swoopclient.common.serverapi.ServerWaypoints;
import com.swoopclient.mc.platform.Payloads;
import net.minecraft.client.multiplayer.ClientPacketListener;

import java.util.ArrayList;
import java.util.List;

/**
 * Swoop's server APIs on modern versions ({@link ServerApi}, shared with 1.8.9): registers the
 * channels and says hello on join, feeds plugin messages in, and turns what servers say into
 * toasts. Swoop's own protocol, Badlion's mod API and Lunar Apollo are all understood.
 */
public final class ServerApiClient {
	private static final ServerApi API = new ServerApi(SwoopCore.MODULES, new ServerApi.Listener() {
		@Override
		public void policyChanged(List<Module> disabled) {
			List<String> names = new ArrayList<String>();
			for (Module m : disabled) {
				names.add(m.name());
			}
			SwoopCore.LOG.info("Server turned off: {}", names.isEmpty() ? "nothing" : names);
			Toasts.policy(names);
		}

		@Override
		public void notification(Notification n) {
			SwoopCore.LOG.info("Server notification: {}", n);
			Toasts.show(n.title, n.text, (long) (n.seconds * 1000));
		}
	});

	static {
		API.setProfileHintListener(new ServerApi.ProfileHintListener() {
			@Override
			public void profileHint(String profile) {
				com.swoopclient.mc.platform.Mc.execute(() -> com.swoopclient.mc.core.Profiles.onHint(profile));
			}
		});
	}

	private ServerApiClient() {
	}

	/** Waypoints the current server sent (empty when not on a server). */
	public static ServerWaypoints waypoints() {
		return API.waypoints();
	}

	/** Why the server turned this module off, e.g. "Disabled by server (Lunar Apollo)", or null. */
	public static String blockedReason(Module module) {
		if (!module.isBlockedByServer()) {
			return null;
		}
		List<PolicySource> sources = API.blockedBy(module.id());
		if (sources.isEmpty()) {
			return "Disabled by server";
		}
		StringBuilder sb = new StringBuilder("Disabled by server (");
		for (int i = 0; i < sources.size(); i++) {
			sb.append(i == 0 ? "" : ", ").append(sources.get(i).label());
		}
		return sb.append(')').toString();
	}

	/** Joined a server (or switched servers behind a proxy). */
	public static void onJoin(ClientPacketListener connection) {
		byte[] hello = API.onJoin(Brand.VERSION, com.swoopclient.mc.platform.Mc.gameVersion());
		Toasts.clear();
		// Bukkit and proxies only send plugin messages on channels the client registered.
		// NeoForge registers the channels Swoop declared with it on its own.
		if (!com.swoopclient.mc.core.loader.LoaderImpl.registersChannels()) {
			Payloads.send(connection, Payloads.REGISTER, Payloads.registerPayload());
		}
		//? if neoforge && >=1.20.3 && <1.20.5 {
		/*com.swoopclient.mc.core.loader.LoaderImpl.registerPlayChannels(connection);
		*///?}
		Payloads.send(connection, SwoopProtocol.CHANNEL, hello);
		String address = address();
		com.swoopclient.mc.platform.Mc.execute(() -> com.swoopclient.mc.core.Profiles.onJoin(address));
		if (!"unknown".equals(address)) {
			com.swoopclient.mc.platform.Mc.execute(() -> com.swoopclient.mc.social.Social.joined(address)); // hook 7
		}
	}

	/** The server's address as the player typed it, or null in singleplayer. */
	private static String address() {
		net.minecraft.client.Minecraft client = com.swoopclient.mc.platform.Mc.client();
		if (client.hasSingleplayerServer()) {
			return null;
		}
		net.minecraft.client.multiplayer.ServerData entry = client.getCurrentServer();
		if (entry != null && entry.ip != null && !entry.ip.isEmpty()) {
			return entry.ip;
		}
		return "unknown";
	}

	public static void onDisconnect() {
		API.onDisconnect();
		Toasts.clear();
		com.swoopclient.mc.platform.Mc.execute(com.swoopclient.mc.core.Profiles::onLeave);
		com.swoopclient.mc.platform.Mc.execute(com.swoopclient.mc.social.Social::left); // hook 7
	}

	/** A plugin message from the server, on the client thread. Returns whether it was ours. */
	public static boolean onPayload(String channel, byte[] bytes) {
		return API.onPayload(channel, bytes);
	}
}
