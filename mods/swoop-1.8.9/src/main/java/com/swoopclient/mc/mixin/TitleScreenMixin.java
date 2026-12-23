package com.swoopclient.mc.mixin;

import com.swoopclient.mc.gui.SwoopSettingsScreen;
import net.minecraft.client.gui.screen.Screen;
import net.minecraft.client.gui.screen.TitleScreen;
import net.minecraft.client.gui.widget.ButtonWidget;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

/** Classic theme: vanilla's title screen, plus one vanilla-styled "Swoop" button. */
@Mixin(TitleScreen.class)
public abstract class TitleScreenMixin extends Screen {
	private static final int SWOOP_BUTTON = 0x414D4252; // "AMBR"

	@Inject(method = "init", at = @At("TAIL"))
	private void swoop$addButton(CallbackInfo ci) {
		buttons.add(new ButtonWidget(SWOOP_BUTTON, 4, 4, 56, 20, "Swoop"));
	}

	@Inject(method = "buttonClicked", at = @At("HEAD"), cancellable = true)
	private void swoop$click(ButtonWidget button, CallbackInfo ci) {
		if (button.id == SWOOP_BUTTON) {
			client.setScreen(new SwoopSettingsScreen(this));
			ci.cancel();
		}
	}
}
