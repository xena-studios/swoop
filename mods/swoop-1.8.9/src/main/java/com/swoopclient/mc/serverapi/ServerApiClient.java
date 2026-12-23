package com.swoopclient.mc.serverapi;

import com.swoopclient.common.Module;
import com.swoopclient.common.serverapi.SwoopProtocol;
import com.swoopclient.common.serverapi.Notification;
import com.swoopclient.common.serverapi.PolicySource;
import com.swoopclient.common.serverapi.ServerApi;
import com.swoopclient.common.serverapi.ServerWaypoints;
import com.swoopclient.mc.core.SwoopCore;
import io.netty.buffer.Unpooled;
import net.minecraft.client.network.ClientPlayNetworkHandler;
import net.minecraft.network.packet.c2s.play.CustomPayloadC2SPacket;
import net.minecraft.util.PacketByteBuf;

import java.util.ArrayList;
import java.util.List;

/**
 * The 1.8.9 side of Swoop's server APIs ({@link ServerApi}): registers the channels and says
 * hello on join, feeds plugin messages in, and turns what servers say into toasts.
 *
 * <p>For other modules: {@link #waypoints()} has the server's waypoints, and
 * {@link #blockedReason(Module)} says why a module is off ("Disabled by server (Lunar Apollo)").
 */
public final class ServerApiClient {

	private static final ServerApi API = new ServerApi(SwoopCore.MODULES, new ServerApi.Listener() {
		@Override
		public void policyChanged(List<Module> disabled) {
			List<String> names = new ArrayList<String>();
			for (Module m : disabled) {
				names.add(m.name());
			}
			SwoopCore.LOGGER.info("Server turned off: {}", names.isEmpty() ? "nothing" : names);
			Toasts.policy(names);
		}

		@Override
		public void notification(Notification n) {
			SwoopCore.LOGGER.info("Server notification: {}", n);
			Toasts.show(n.title, n.text, (long) (n.seconds * 1000));
		}
	});

	static {
		API.setProfileHintListener(new ServerApi.ProfileHintListener() {
			@Override
			public void profileHint(String profile) {
				com.swoopclient.mc.core.Profiles.onHint(profile);
			}
		});
	}

	private ServerApiClient() {
	}

	/** Waypoints the current server sent (empty when not on a server). */
	public static ServerWaypoints waypoints() {
		return API.waypoints();
	}

	/** Why the server turned this module off, e.g. "Disabled by server (Lunar Apollo)", or null if it didn't. */
	/** Who turned a module off on this server, by id (also for modules this build doesn't have). */
	public static java.util.List<com.swoopclient.common.serverapi.PolicySource> blockedBy(String moduleId) {
		return API.blockedBy(moduleId);
	}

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
	public static void onJoin(ClientPlayNetworkHandler handler) {
		byte[] hello = API.onJoin(com.swoopclient.common.Brand.VERSION, com.swoopclient.mc.core.Platform.minecraftVersion());
		Toasts.clear();
		// Bukkit only sends plugin messages on channels the client registered.
		send(handler, "REGISTER", ServerApi.registerPayload());
		send(handler, SwoopProtocol.CHANNEL, hello);
		String address = address(handler);
		com.swoopclient.mc.core.Profiles.onJoin(address);
		com.swoopclient.mc.social.Social.joined(address); // the launcher's friends and Discord see it
	}

	/** The server's address as the player typed it, or null in singleplayer. */
	private static String address(ClientPlayNetworkHandler handler) {
		net.minecraft.client.MinecraftClient client = net.minecraft.client.MinecraftClient.getInstance();
		if (client.isIntegratedServerRunning()) {
			return null;
		}
		net.minecraft.client.network.ServerInfo entry = client.getCurrentServerEntry();
		if (entry != null && entry.address != null && !entry.address.isEmpty()) {
			return entry.address;
		}
		java.net.SocketAddress a = handler.getClientConnection().getAddress();
		if (a instanceof java.net.InetSocketAddress) {
			java.net.InetSocketAddress i = (java.net.InetSocketAddress) a;
			return i.getHostString() + ":" + i.getPort();
		}
		return "unknown";
	}

	public static void onDisconnect() {
		API.onDisconnect();
		Toasts.clear();
		com.swoopclient.mc.core.Profiles.onLeave();
		com.swoopclient.mc.social.Social.left();
	}

	/** A plugin message from the server, on the client thread. Returns whether it was ours. */
	public static boolean onPayload(String channel, PacketByteBuf buf) {
		byte[] bytes = new byte[buf.readableBytes()];
		buf.getBytes(buf.readerIndex(), bytes);
		return API.onPayload(channel, bytes);
	}

	/** The same, for versions whose packet hands over a byte array (1.7.10). */
	public static boolean onPayload(String channel, byte[] bytes) {
		return API.onPayload(channel, bytes);
	}

	private static void send(ClientPlayNetworkHandler handler, String channel, byte[] payload) {
		handler.sendPacket(new CustomPayloadC2SPacket(channel, new PacketByteBuf(Unpooled.wrappedBuffer(payload))));
	}
}
