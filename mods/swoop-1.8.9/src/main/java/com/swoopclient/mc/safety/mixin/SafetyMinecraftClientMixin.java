package com.swoopclient.mc.safety.mixin;

import com.swoopclient.mc.safety.Session;
import net.minecraft.client.MinecraftClient;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

/** Marks clean shutdowns for the launcher's crash safety net. */
@Mixin(MinecraftClient.class)
public abstract class SafetyMinecraftClientMixin {
	// stop() runs at the end of a normal quit; a crash exits before reaching it.
	@Inject(method = "stop", at = @At("HEAD"))
	private void swoop$sessionStopped(CallbackInfo ci) {
		Session.stopped();
	}
}
