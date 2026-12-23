package com.swoopclient.mc.mixin;

import com.swoopclient.mc.menus.Splash;
import net.minecraft.client.MinecraftClient;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

/**
 * Loading milestones for the splash bar, at the slow steps of startup. The fractions are rough
 * shares of a typical load on this version (model baking, between the atlas and the item
 * renderer, is most of it).
 */
@Mixin(MinecraftClient.class)
public abstract class SplashProgressMixin {
	private MinecraftClient swoop$self() {
		return (MinecraftClient) (Object) this;
	}

	@Inject(method = "initializeGame", at = @At(value = "NEW", target = "net/minecraft/client/sound/SoundManager"))
	private void swoop$sounds(CallbackInfo ci) {
		Splash.progress(swoop$self(), 0.14f);
	}

	//? if <1.8 {
	/*// 1.7.10 makes the game renderer next, and its block atlas only after the world renderer.
	@Inject(method = "initializeGame", at = @At(value = "NEW", target = "net/minecraft/client/render/GameRenderer"))
	*///?} else {
	@Inject(method = "initializeGame", at = @At(value = "NEW", target = "net/minecraft/client/texture/SpriteAtlasTexture"))
	//?}
	private void swoop$atlas(CallbackInfo ci) {
		Splash.progress(swoop$self(), 0.28f);
	}

	//? if <1.8 {
	/*@Inject(method = "initializeGame", at = @At(value = "NEW", target = "net/minecraft/client/render/WorldRenderer"))
	*///?} else {
	@Inject(method = "initializeGame", at = @At(value = "NEW", target = "net/minecraft/client/render/item/ItemRenderer"))
	//?}
	private void swoop$models(CallbackInfo ci) {
		Splash.progress(swoop$self(), 0.72f);
	}

	//? if <1.8 {
	/*@Inject(method = "initializeGame", at = @At(value = "NEW", target = "net/minecraft/client/particle/ParticleManager"))
	*///?} else {
	@Inject(method = "initializeGame", at = @At(value = "NEW", target = "net/minecraft/client/render/WorldRenderer"))
	//?}
	private void swoop$world(CallbackInfo ci) {
		Splash.progress(swoop$self(), 0.9f);
	}

	@Inject(method = "initializeGame", at = @At(value = "NEW", target = "net/minecraft/client/gui/hud/InGameHud"))
	private void swoop$hud(CallbackInfo ci) {
		Splash.progress(swoop$self(), 1f);
	}
}
