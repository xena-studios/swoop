package com.swoopclient.mc.mixin;

import com.swoopclient.mc.menus.MenuRestyle;
//? if >=1.20 {
import net.minecraft.client.gui.components.SplashRenderer;
//?}
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

/** No yellow splash text on Swoop's restyled title screen. */
//? if >=1.20 {
@Mixin(SplashRenderer.class)
//?} else {
/*@Mixin(targets = "net.minecraft.client.gui.components.SplashRenderer") // not in the mixin list before 1.20 (TitleScreenMixin hides the splash)
*///?}
public abstract class SplashRendererMixin {
	//? if >=26 {
	@Inject(method = "extractRenderState", at = @At("HEAD"), cancellable = true)
	//?} else {
	/*@Inject(method = "render", at = @At("HEAD"), cancellable = true)
	*///?}
	private void swoop$splash(CallbackInfo ci) {
		if (MenuRestyle.drawing()) {
			ci.cancel();
		}
	}
}
