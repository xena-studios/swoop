package com.swoopclient.mc.mixin;

import com.swoopclient.mc.gui.Theme;
import com.swoopclient.mc.gui.UiStyle;
import net.minecraft.client.MinecraftClient;
import net.minecraft.client.gui.widget.ButtonWidget;
import net.minecraft.client.gui.widget.OptionButtonWidget;
import net.minecraft.client.gui.widget.OptionSliderWidget;
import org.lwjgl.input.Mouse;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.Shadow;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

/**
 * In the Swoop and Pixel styles, Minecraft's own buttons and option sliders (Options,
 * Multiplayer, Video Settings and the rest) are painted like Swoop's, through {@link UiStyle},
 * so vanilla screens don't clash with Swoop's. Only vanilla's own classes: Swoop's buttons and
 * other mods' subclasses draw themselves. The Minecraft style leaves them all alone (the
 * resource pack's look).
 */
@Mixin(ButtonWidget.class)
public abstract class ButtonWidgetMixin {
	@Shadow
	protected int width;
	@Shadow
	protected int height;

	//? if >=1.12 {
	/*@Inject(method = "method_891", at = @At("HEAD"), cancellable = true)
	private void swoop$paint(MinecraftClient client, int mouseX, int mouseY, float tickDelta, CallbackInfo ci) {
	*///?} else {
	@Inject(method = "render", at = @At("HEAD"), cancellable = true)
	private void swoop$paint(MinecraftClient client, int mouseX, int mouseY, CallbackInfo ci) {
	//?}
		ButtonWidget self = (ButtonWidget) (Object) this;
		Class<?> c = self.getClass();
		boolean slider = c == OptionSliderWidget.class;
		if (!self.visible || !Theme.swoop() || !(slider || c == ButtonWidget.class || c == OptionButtonWidget.class)) {
			return;
		}
		ci.cancel();
		boolean hovered = self.active && mouseX >= self.x && mouseY >= self.y && mouseX < self.x + width && mouseY < self.y + height;
		if (slider) {
			UiStyle.slider(self.x, self.y, width, height, ((OptionSliderAccessor) self).swoop$value(), self.message, self.active, hovered);
			return;
		}
		boolean pressed = hovered && Mouse.isButtonDown(0);
		UiStyle.button(self.x, self.y, width, height, self.message, false, self.active, hovered ? 1 : 0, pressed ? UiStyle.DEPTH : 0);
	}
}
