package com.swoopclient.mc.serverapi.mixin;

import com.swoopclient.mc.serverapi.ServerApiClient;
import net.minecraft.client.network.ClientPlayNetworkHandler;
import net.minecraft.network.packet.s2c.play.CustomPayloadS2CPacket;
import net.minecraft.network.packet.s2c.play.GameJoinS2CPacket;
import net.minecraft.text.Text;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

/** Feeds the server APIs: join, plugin messages and disconnect. */
@Mixin(ClientPlayNetworkHandler.class)
public abstract class ClientPlayNetworkHandlerMixin {
	@Inject(method = "onGameJoin", at = @At("TAIL"))
	private void swoop$serverApiJoin(GameJoinS2CPacket packet, CallbackInfo ci) {
		ServerApiClient.onJoin((ClientPlayNetworkHandler) (Object) this);
	}

	// After forceMainThread, so this only runs on the client thread (the first, network-thread
	// call is stopped there and re-queued by vanilla).
	@Inject(method = "onCustomPayload",
			at = @At(value = "INVOKE", target = "Lnet/minecraft/network/NetworkThreadUtils;forceMainThread(Lnet/minecraft/network/Packet;Lnet/minecraft/network/listener/PacketListener;Lnet/minecraft/util/ThreadExecutor;)V", shift = At.Shift.AFTER),
			cancellable = true)
	private void swoop$serverApiPayload(CustomPayloadS2CPacket packet, CallbackInfo ci) {
		if (ServerApiClient.onPayload(packet.getChannel(), packet.getPayload())) {
			ci.cancel();
		}
	}

	@Inject(method = "onDisconnected", at = @At("HEAD"))
	private void swoop$serverApiDisconnect(Text reason, CallbackInfo ci) {
		ServerApiClient.onDisconnect();
	}
}
