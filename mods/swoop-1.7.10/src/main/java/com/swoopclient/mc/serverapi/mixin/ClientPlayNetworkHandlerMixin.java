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

/**
 * 1.7.10's version of the 1.8.9 mixin (same file in mods/swoop-1.8.9): 1.7 handles play packets
 * on the client thread already, and its plugin message hands over a byte array.
 */
@Mixin(ClientPlayNetworkHandler.class)
public abstract class ClientPlayNetworkHandlerMixin {
	@Inject(method = "onGameJoin", at = @At("TAIL"))
	private void swoop$serverApiJoin(GameJoinS2CPacket packet, CallbackInfo ci) {
		ServerApiClient.onJoin((ClientPlayNetworkHandler) (Object) this);
	}

	@Inject(method = "onCustomPayload", at = @At("HEAD"), cancellable = true)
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
