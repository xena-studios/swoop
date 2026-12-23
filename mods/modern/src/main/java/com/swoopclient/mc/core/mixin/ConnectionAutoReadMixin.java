package com.swoopclient.mc.core.mixin;

import net.minecraft.network.Connection;
import org.spongepowered.asm.mixin.Mixin;
//? if <1.20.2 {
/*import io.netty.channel.Channel;
import io.netty.channel.ChannelConfig;
import org.spongepowered.asm.mixin.Shadow;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Redirect;
*///?}

/**
 * Minecraft 1.13 to 1.20.1: a join can sit on "Connecting" until it times out, the client never
 * reading anything the server sends. Sending a packet of the next protocol (the handshake, then
 * the login start, sent from the "Server Connector" thread) turns the channel's auto read off
 * from that thread, and Netty then clears the read interest in a task queued on the event loop.
 * When the connection's own activation hasn't run yet, that task runs after the activation has
 * turned auto read back on and asked for a read, and the later protocol switches see auto read
 * already on and never ask again: the channel stays without read interest for good. Forge 1.13.2
 * makes this likely on a session's first join (its handshake setup runs at activation, before
 * the protocol is set), with or without Swoop; elsewhere it's rare. Here the off-thread switch
 * is queued on the event loop instead, ahead of the send that switches the protocol and turns
 * auto read on again, so the order always holds. docs/modern-status.md, "Minecraft 1.13.2".
 * Listed only before 1.20.2, which changes protocols differently, and not on Forge 1.14 to 1.19.4,
 * whose own patch already queues that switch.
 */
@Mixin(Connection.class)
public abstract class ConnectionAutoReadMixin {
	//? if <1.20.2 {
	/*@Shadow
	private Channel channel;

	@Redirect(method = "sendPacket", at = @At(value = "INVOKE", target = "Lio/netty/channel/ChannelConfig;setAutoRead(Z)Lio/netty/channel/ChannelConfig;",
			remap = false))
	private ChannelConfig swoop$setAutoRead(ChannelConfig config, boolean autoRead) {
		if (!autoRead && !channel.eventLoop().inEventLoop()) {
			channel.eventLoop().execute(() -> config.setAutoRead(false));
			return config;
		}
		return config.setAutoRead(autoRead);
	}
	*///?}
}
