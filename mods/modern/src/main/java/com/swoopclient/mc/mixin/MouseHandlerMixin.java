package com.swoopclient.mc.mixin;

import com.swoopclient.mc.hud.Clicks;
import com.swoopclient.mc.platform.Mc;
import net.minecraft.client.MouseHandler;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.ModifyArg;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;
//? if >=1.21.9 {
import net.minecraft.client.input.MouseButtonInfo;
//?}

/** Mouse buttons, for clicks-per-second and the keystrokes display. */
@Mixin(MouseHandler.class)
public abstract class MouseHandlerMixin {
	//? if >=1.21.9 {
	@Inject(method = "onButton", at = @At("HEAD"))
	private void swoop$button(long window, MouseButtonInfo info, int action, CallbackInfo ci) {
		Clicks.onButton(info.button(), action, Mc.screen() == null);
	}
	//?} else {
	/*@Inject(method = "onPress", at = @At("HEAD"))
	private void swoop$button(long window, int button, int action, int modifiers, CallbackInfo ci) {
		Clicks.onButton(button, action, Mc.screen() == null);
	}
	*///?}

	/** Zoom: scrolling changes the zoom while it's held. */
	@Inject(method = "onScroll", at = @At("HEAD"), cancellable = true)
	private void swoop$scroll(long window, double x, double y, CallbackInfo ci) {
		if (Mc.screen() == null && com.swoopclient.mc.tweaks.Tweaks.onScroll(y)) {
			ci.cancel();
		}
	}

	/** Zoom: the mouse turns more slowly while zoomed in. */
	@ModifyArg(method = "turnPlayer", at = @At(value = "INVOKE", target = "Lnet/minecraft/client/player/LocalPlayer;turn(DD)V"), index = 0)
	private double swoop$turnX(double x) {
		return x * com.swoopclient.mc.tweaks.Tweaks.turnScale();
	}

	@ModifyArg(method = "turnPlayer", at = @At(value = "INVOKE", target = "Lnet/minecraft/client/player/LocalPlayer;turn(DD)V"), index = 1)
	private double swoop$turnY(double y) {
		return y * com.swoopclient.mc.tweaks.Tweaks.turnScale();
	}
}
