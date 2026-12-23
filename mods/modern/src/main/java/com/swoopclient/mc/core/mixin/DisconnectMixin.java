package com.swoopclient.mc.core.mixin;

import org.spongepowered.asm.mixin.Mixin;
//? if >=1.20.2 {
import com.swoopclient.mc.serverapi.ServerApiClient;
import net.minecraft.client.multiplayer.ClientCommonPacketListenerImpl;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;
//?}

/** 26.x: disconnects go through the common listener. (Before 26.x ServerApiMixin catches them.) */
//? if >=1.20.2 {
@Mixin(ClientCommonPacketListenerImpl.class)
//?} else {
/*@Mixin(net.minecraft.client.Minecraft.class)
*///?}
public abstract class DisconnectMixin {
	//? if >=1.20.2 {
	@Inject(method = "onDisconnect", at = @At("HEAD"))
	//? if >=1.21 {
	private void swoop$leave(net.minecraft.network.DisconnectionDetails details, CallbackInfo ci) {
	//?} else {
	/*private void swoop$leave(net.minecraft.network.chat.Component reason, CallbackInfo ci) {
	*///?}
		ServerApiClient.onDisconnect();
	}
	//?}
}
