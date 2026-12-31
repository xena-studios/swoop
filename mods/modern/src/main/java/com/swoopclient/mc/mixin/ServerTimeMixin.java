package com.swoopclient.mc.mixin;

import com.swoopclient.common.debug.TpsEstimator;
import net.minecraft.client.multiplayer.ClientPacketListener;
import net.minecraft.network.protocol.game.ClientboundSetTimePacket;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

/**
 * The server's own time, for the Server TPS element. The handler runs first on the network
 * thread, which is when the packet arrived, then again on the client thread (the same time: ignored).
 */
@Mixin(ClientPacketListener.class)
public abstract class ServerTimeMixin {
	@Inject(method = "handleSetTime", at = @At("HEAD"))
	private void swoop$time(ClientboundSetTimePacket packet, CallbackInfo ci) {
		//? if >=1.21.2 {
		TpsEstimator.SERVER.sample(packet.gameTime(), System.nanoTime());
		//?} else {
		/*TpsEstimator.SERVER.sample(packet.getGameTime(), System.nanoTime());
		*///?}
	}
}
