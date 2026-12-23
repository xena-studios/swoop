package com.swoopclient.mc.core.mixin;

import io.netty.channel.Channel;
import io.netty.channel.ChannelConfig;
import net.minecraft.network.ClientConnection;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.Shadow;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Redirect;

/**
 * A join that sits on "Connecting" while the server logs the player in, until the server drops
 * it: the client never reads what the server sends. Sending a packet of the next protocol (the
 * handshake, then the login start, from the connecting thread) turns the channel's auto read off
 * from that thread, and Netty clears the read interest in a task queued on the event loop. When
 * the connection's activation hasn't run yet, that task runs after the activation has turned
 * auto read back on and asked for a read, and the later protocol switches see auto read already
 * on and never ask again, so the channel never reads. Rare here (a few joins in a hundred), the
 * same race as Forge 1.13.2's hung joins (docs/legacy-versions.md, "Known gaps"). The off-thread
 * switch is queued on the event loop instead, ahead of the send that switches the protocol and
 * turns auto read back on, so the order always holds. Same vanilla code from 1.7.10 to 1.12.2.
 */
@Mixin(ClientConnection.class)
public abstract class CoreConnectionAutoReadMixin {
	@Shadow
	private Channel channel;

	@Redirect(method = "sendImmediately", at = @At(value = "INVOKE", target = "Lio/netty/channel/ChannelConfig;setAutoRead(Z)Lio/netty/channel/ChannelConfig;",
			remap = false))
	private ChannelConfig swoop$setAutoRead(ChannelConfig config, boolean autoRead) {
		if (!autoRead && !channel.eventLoop().inEventLoop()) {
			final ChannelConfig c = config;
			channel.eventLoop().execute(new Runnable() {
				@Override
				public void run() {
					c.setAutoRead(false);
				}
			});
			return config;
		}
		return config.setAutoRead(autoRead);
	}
}
