package com.swoopclient.mc.serverapi.mixin;

import com.swoopclient.mc.serverapi.ServerApiClient;
import net.minecraft.client.MinecraftClient;
import net.minecraft.client.world.ClientWorld;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

/** Leaving a world from the menu (connect(null)): forget the server's rules right away. */
@Mixin(MinecraftClient.class)
public abstract class MinecraftClientLeaveMixin {
	@Inject(method = "connect(Lnet/minecraft/client/world/ClientWorld;Ljava/lang/String;)V", at = @At("HEAD"))
	private void swoop$serverApiLeave(ClientWorld world, String loadingMessage, CallbackInfo ci) {
		if (world == null) {
			ServerApiClient.onDisconnect();
		}
	}
}
