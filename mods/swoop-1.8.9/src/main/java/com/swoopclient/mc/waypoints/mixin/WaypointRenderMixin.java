package com.swoopclient.mc.waypoints.mixin;

import com.swoopclient.mc.waypoints.WaypointRenderer;
import net.minecraft.client.MinecraftClient;
import net.minecraft.client.render.GameRenderer;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.Shadow;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

/** Draws waypoints at the end of each world pass, after the depth clear and before the hand. */
@Mixin(GameRenderer.class)
public abstract class WaypointRenderMixin {
	@Shadow
	private MinecraftClient client;

	//? if <1.8 {
	/*@Inject(method = "renderWorld(FJ)V",
			at = @At(value = "INVOKE", target = "Lnet/minecraft/client/render/GameRenderer;renderHand(FI)V"))
	private void swoop$waypoints(float tickDelta, long limitTime, CallbackInfo ci) {
	*///?} else {
	@Inject(method = "renderWorld(IFJ)V",
			at = @At(value = "INVOKE", target = "Lnet/minecraft/client/render/GameRenderer;renderHand(FI)V"))
	private void swoop$waypoints(int anaglyphPass, float tickDelta, long limitTime, CallbackInfo ci) {
	//?}
		WaypointRenderer.render(client, tickDelta);
	}
}
