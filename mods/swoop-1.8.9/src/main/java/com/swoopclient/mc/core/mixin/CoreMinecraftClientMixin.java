package com.swoopclient.mc.core.mixin;

import com.swoopclient.mc.core.SwoopCore;
import com.swoopclient.mc.gui.WindowBranding;
import net.minecraft.client.MinecraftClient;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

/** Core's game hooks: the tick, and the window title and icon. */
@Mixin(MinecraftClient.class)
public abstract class CoreMinecraftClientMixin {
	@Inject(method = "tick", at = @At("TAIL"))
	private void swoop$tick(CallbackInfo ci) {
		SwoopCore.tick((MinecraftClient) (Object) this);
	}

	//? if <1.8 {
	/*// 1.7.10 sets its title and icon inline while starting (and the icon not at all on macOS).
	@Inject(method = "initializeGame", at = @At("TAIL"))
	private void swoop$window(CallbackInfo ci) {
		WindowBranding.setTitle();
		WindowBranding.setIcon();
	}
	*///?} else {
	@Inject(method = "setDefaultIcon", at = @At("HEAD"), cancellable = true)
	private void swoop$window(CallbackInfo ci) {
		WindowBranding.setTitle();
		WindowBranding.setIcon();
		ci.cancel();
	}
	//?}
}
