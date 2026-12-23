package com.swoopclient.mc.social.mixin;

import com.swoopclient.mc.serverapi.Toasts;
import net.minecraft.client.MinecraftClient;
import net.minecraft.client.gui.screen.Screen;
import org.lwjgl.input.Mouse;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

/**
 * A left click on a clickable toast (a friend's invite or message) in any screen with a pointer:
 * chat, the pause menu, an inventory. The toast takes the click; the screen under it doesn't
 * see it. Every other click goes on to the screen as before.
 */
@Mixin(Screen.class)
public abstract class SocialScreenMixin {
	@Inject(method = "handleMouse", at = @At("HEAD"), cancellable = true)
	private void swoop$clickToast(CallbackInfo ci) {
		if (!Mouse.getEventButtonState() || Mouse.getEventButton() != 0) {
			return;
		}
		Screen self = (Screen) (Object) this;
		MinecraftClient client = MinecraftClient.getInstance();
		int x = Mouse.getEventX() * self.width / Math.max(1, client.width);
		int y = self.height - Mouse.getEventY() * self.height / Math.max(1, client.height) - 1;
		if (Toasts.click(x, y)) {
			ci.cancel();
		}
	}
}
