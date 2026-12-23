package com.swoopclient.mc.debug.mixin;

import com.swoopclient.mc.debug.FrameTimes;
import net.minecraft.client.MinecraftClient;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

/** 1.8 and 1.8.1 only: the frame times Better F3 graphs (see FrameTimes). */
@Mixin(MinecraftClient.class)
public abstract class FrameTimesMixin {
	@Inject(method = "runGameLoop", at = @At("HEAD"))
	private void swoop$frame(CallbackInfo ci) {
		FrameTimes.INSTANCE.frame();
	}
}
