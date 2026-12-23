package com.swoopclient.mc.core.mixin;

import com.swoopclient.mc.core.SwoopCore;
import net.minecraft.client.Minecraft;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

/** Ticks Swoop with the game. */
@Mixin(Minecraft.class)
public abstract class MinecraftMixin {
	@Inject(method = "tick", at = @At("TAIL"))
	private void swoop$tick(CallbackInfo ci) {
		SwoopCore.tick((Minecraft) (Object) this);
	}

	/** A normal exit: the session ended cleanly (see {@link com.swoopclient.mc.core.Session}). */
	//? if >=1.14 {
	@Inject(method = "close", at = @At("HEAD"))
	//?} else {
	/*@Inject(method = "destroy", at = @At("HEAD")) // 1.13's exit
	*///?}
	private void swoop$close(CallbackInfo ci) {
		com.swoopclient.mc.core.Session.stopped();
		com.swoopclient.mc.social.Social.stop(); // hook 1: the bridge and the lookup stop with the game
	}
}
