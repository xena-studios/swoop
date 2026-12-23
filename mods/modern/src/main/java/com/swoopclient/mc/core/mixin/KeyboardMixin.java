package com.swoopclient.mc.core.mixin;

import com.swoopclient.mc.core.SwoopCore;
import net.minecraft.client.KeyboardHandler;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

/**
 * Right Shift ("Open Swoop settings") while a screen is open: key bindings don't fire then, so
 * the title screen, the pause menu and Swoop's own menus get it here (SwoopCore.menuKey).
 */
@Mixin(KeyboardHandler.class)
public abstract class KeyboardMixin {
	//? if >=1.21.9 {
	@Inject(method = "keyPress", at = @At("HEAD"), cancellable = true)
	private void swoop$menuKey(long handle, int action, net.minecraft.client.input.KeyEvent event, CallbackInfo ci) {
		if (action == 1 && SwoopCore.OPEN_SETTINGS.matches(event) && SwoopCore.menuKey()) {
			ci.cancel();
		}
	}
	//?} else {
	/*@Inject(method = "keyPress", at = @At("HEAD"), cancellable = true)
	private void swoop$menuKey(long handle, int key, int scancode, int action, int modifiers, CallbackInfo ci) {
		if (action == 1 && SwoopCore.OPEN_SETTINGS.matches(key, scancode) && SwoopCore.menuKey()) {
			ci.cancel();
		}
	}
	*///?}
}
