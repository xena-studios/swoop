package com.swoopclient.mc.debug.mixin;

import com.swoopclient.mc.debug.BetterF3;
import net.minecraft.client.MinecraftClient;
import net.minecraft.client.network.ClientPlayNetworkHandler;
import net.minecraft.network.packet.s2c.play.WorldTimeUpdateS2CPacket;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

/**
 * Better F3's TPS estimate: the server's world time, stamped as each packet arrives. The handler
 * runs first on the network thread (then hands itself to the game thread), so the stamp is taken
 * there, before any client frame hitch can delay it.
 */
@Mixin(ClientPlayNetworkHandler.class)
public abstract class WorldTimeMixin {
	@Inject(method = "onWorldTimeUpdate", at = @At("HEAD"))
	private void swoop$serverTime(WorldTimeUpdateS2CPacket packet, CallbackInfo ci) {
		//? if <1.8 {
		/*{ // 1.7 handles packets on the game thread only
		*///?} else {
		if (!MinecraftClient.getInstance().isOnThread()) {
		//?}
			BetterF3.onServerTime(packet.getTime());
		}
	}
}
