package com.swoopclient.mc.mixin;

import com.swoopclient.mc.core.BuildFlags;
import com.swoopclient.mc.gui.ScreenTransition;
import net.minecraft.client.MinecraftClient;
import net.minecraft.client.render.GameRenderer;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

/** Frame boundaries for {@link ScreenTransition}: the old menu is drawn over the finished frame. */
@Mixin(GameRenderer.class)
public abstract class GameRendererTransitionMixin {
	//? if <1.8 {
	/*@Inject(method = "renderGui(F)V", at = @At("HEAD"))
	private void swoop$frameStart(float tickDelta, CallbackInfo ci) {
	*///?} else if <1.8.2 {
	/*// 1.8 and 1.8.1: GameRenderer#render(float) (1.8.2 added the frame's end time).
	@Inject(method = "method_9775(F)V", at = @At("HEAD"))
	private void swoop$frameStart(float tickDelta, CallbackInfo ci) {
	*///?} else {
	@Inject(method = "render(FJ)V", at = @At("HEAD"))
	private void swoop$frameStart(float tickDelta, long nanoTime, CallbackInfo ci) {
	//?}
		if (BuildFlags.DEV) {
			if (com.swoopclient.mc.dev.MotionDevShots.ENABLED) {
				com.swoopclient.mc.dev.MotionDevShots.beforeFrame();
			}
			if (com.swoopclient.mc.dev.MenusDevShots.ENABLED) {
				com.swoopclient.mc.dev.MenusDevShots.beforeFrame();
			}
			if (com.swoopclient.mc.dev.RShiftDevShots.ENABLED) {
				com.swoopclient.mc.dev.RShiftDevShots.beforeFrame();
			}
		}
		ScreenTransition.frameStart();
	}

	//? if <1.8 {
	/*@Inject(method = "renderGui(F)V", at = @At("RETURN"))
	private void swoop$frameEnd(float tickDelta, CallbackInfo ci) {
	*///?} else if <1.8.2 {
	/*// 1.8 and 1.8.1: GameRenderer#render(float) (1.8.2 added the frame's end time).
	@Inject(method = "method_9775(F)V", at = @At("RETURN"))
	private void swoop$frameEnd(float tickDelta, CallbackInfo ci) {
	*///?} else {
	@Inject(method = "render(FJ)V", at = @At("RETURN"))
	private void swoop$frameEnd(float tickDelta, long nanoTime, CallbackInfo ci) {
	//?}
		MinecraftClient client = MinecraftClient.getInstance();
		ScreenTransition.frameEnd(client);
		if (BuildFlags.DEV) {
			if (com.swoopclient.mc.dev.MotionDevShots.ENABLED) {
				com.swoopclient.mc.dev.MotionDevShots.afterFrame(client);
			}
			if (com.swoopclient.mc.dev.MenusDevShots.ENABLED) {
				com.swoopclient.mc.dev.MenusDevShots.afterFrame(client);
			}
			if (com.swoopclient.mc.dev.RShiftDevShots.ENABLED) {
				com.swoopclient.mc.dev.RShiftDevShots.afterFrame(client);
			}
		}
	}
}
