package com.swoopclient.mc.debug.mixin;

import com.swoopclient.mc.debug.BetterF3;
import net.minecraft.client.MinecraftClient;
import net.minecraft.client.gui.hud.DebugHud;
import net.minecraft.client.util.Window;
import org.spongepowered.asm.mixin.Final;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.Shadow;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

/** Better F3 draws the debug screen instead of vanilla while it's on. */
@Mixin(DebugHud.class)
public abstract class DebugHudMixin {
	@Shadow
	@Final
	private MinecraftClient client;

	@Inject(method = "render", at = @At("HEAD"), cancellable = true)
	private void swoop$betterF3(Window window, CallbackInfo ci) {
		if (BetterF3.replacesVanilla()) {
			client.profiler.push("debug");
			BetterF3.render(client, window);
			client.profiler.pop();
			ci.cancel();
		}
	}
}
