package com.swoopclient.mc.core.mixin;

import com.swoopclient.mc.serverapi.ServerApiClient;
import net.minecraft.client.multiplayer.ClientPacketListener;
import net.minecraft.network.protocol.game.ClientboundLoginPacket;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;
//? if >=1.20.2 {
import com.swoopclient.mc.platform.Payloads;
import net.minecraft.network.protocol.common.custom.CustomPacketPayload;
//?} else {
/*import com.swoopclient.mc.platform.Payloads;
import net.minecraft.network.FriendlyByteBuf;
import net.minecraft.network.chat.Component;
import net.minecraft.network.protocol.game.ClientboundCustomPayloadPacket;
*///?}

/** Feeds the server APIs: join, plugin messages on Swoop's channels, and disconnect. */
@Mixin(ClientPacketListener.class)
public abstract class ServerApiMixin {
	@Inject(method = "handleLogin", at = @At("TAIL"))
	private void swoop$join(ClientboundLoginPacket packet, CallbackInfo ci) {
		ServerApiClient.onJoin((ClientPacketListener) (Object) this);
	}

	//? if >=1.20.2 && (fabric || forge || >=1.20.5) {
	// Already on the client thread here (the common listener checks the thread first).
	// (NeoForge 20.2 and 20.4 replace this method; Swoop's channels reach Core through NeoForge.)
	@Inject(method = "handleCustomPayload(Lnet/minecraft/network/protocol/common/custom/CustomPacketPayload;)V", at = @At("HEAD"), cancellable = true)
	private void swoop$payload(CustomPacketPayload payload, CallbackInfo ci) {
		if (payload instanceof Payloads.Raw raw && ServerApiClient.onPayload(raw.id().toString(), raw.data())) {
			ci.cancel();
		}
	}
	//?} else if <1.20.2 {
	/*// After the thread check, so this runs once, on the client thread.
	@Inject(method = "handleCustomPayload", at = @At(value = "INVOKE",
			target = "Lnet/minecraft/network/protocol/PacketUtils;ensureRunningOnSameThread(Lnet/minecraft/network/protocol/Packet;Lnet/minecraft/network/PacketListener;Lnet/minecraft/util/thread/BlockableEventLoop;)V",
			shift = At.Shift.AFTER), cancellable = true)
	private void swoop$payload(ClientboundCustomPayloadPacket packet, CallbackInfo ci) {
		String channel = packet.getIdentifier().toString();
		if (!Payloads.handles(channel)) {
			return;
		}
		// getData() hands out a new copy each time: vanilla releases the one it reads, this one is ours.
		FriendlyByteBuf data = packet.getData();
		byte[] bytes;
		try {
			bytes = Payloads.bytes(data);
		} finally {
			data.release();
		}
		if (ServerApiClient.onPayload(channel, bytes)) {
			ci.cancel();
		}
	}

	@Inject(method = "onDisconnect", at = @At("HEAD"))
	private void swoop$leave(Component reason, CallbackInfo ci) {
		ServerApiClient.onDisconnect();
	}
	*///?}
}
