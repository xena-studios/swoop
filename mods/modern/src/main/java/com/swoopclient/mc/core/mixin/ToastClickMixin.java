package com.swoopclient.mc.core.mixin;

import com.swoopclient.mc.platform.Mc;
import com.swoopclient.mc.serverapi.Toasts;
import net.minecraft.client.MouseHandler;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;
//? if >=1.21.9 {
import net.minecraft.client.input.MouseButtonInfo;
//?}

/**
 * A left click on a clickable Swoop notice (a friend's invite or message) while a screen with a
 * pointer is open: chat, the pause menu, an inventory. The notice takes the click and the screen
 * doesn't see it; every other click goes on as before (docs/core-social.md, hook 6).
 */
@Mixin(MouseHandler.class)
public abstract class ToastClickMixin {
	//? if >=1.21.9 {
	@Inject(method = "onButton", at = @At("HEAD"), cancellable = true)
	private void swoop$clickToast(long window, MouseButtonInfo info, int action, CallbackInfo ci) {
		if (info.button() == 0 && action == 1 && Mc.screen() != null && Toasts.click(Mc.mouseX(), Mc.mouseY())) {
			ci.cancel();
		}
	}
	//?} else {
	/*@Inject(method = "onPress", at = @At("HEAD"), cancellable = true)
	private void swoop$clickToast(long window, int button, int action, int modifiers, CallbackInfo ci) {
		if (button == 0 && action == 1 && Mc.screen() != null && Toasts.click(Mc.mouseX(), Mc.mouseY())) {
			ci.cancel();
		}
	}
	*///?}
}
