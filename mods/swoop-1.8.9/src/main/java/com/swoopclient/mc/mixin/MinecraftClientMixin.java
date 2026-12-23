package com.swoopclient.mc.mixin;

import com.swoopclient.mc.SwoopPack;
import com.swoopclient.mc.menus.SwoopTitleScreen;
import com.swoopclient.mc.menus.Splash;
import com.swoopclient.mc.gui.Theme;
import net.minecraft.client.MinecraftClient;
import net.minecraft.client.gui.screen.Screen;
import net.minecraft.client.gui.screen.TitleScreen;
import net.minecraft.client.option.GameOptions;
import net.minecraft.client.texture.TextureManager;
import net.minecraft.client.world.ClientWorld;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.Shadow;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.ModifyVariable;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

/** Window-level hooks: splash, title screen and the pack default. (Ticks, window title and icon are Swoop Core's.) */
@Mixin(MinecraftClient.class)
public abstract class MinecraftClientMixin {
	@Shadow
	public ClientWorld world;

	@Shadow
	public GameOptions options;

	/** Before the first resource load: turn on the Swoop pack (first run only). */
	@Inject(method = "initializeGame", at = @At(value = "NEW", target = "net/minecraft/client/resource/ResourcePackLoader"))
	private void swoop$defaultPack(CallbackInfo ci) {
		SwoopPack.applyFirstRun((MinecraftClient) (Object) this, options);
	}

	/** Every route to a title screen lands on the one for the current theme. */
	@ModifyVariable(method = "setScreen", at = @At("HEAD"), argsOnly = true)
	private Screen swoop$titleScreen(Screen screen) {
		boolean title = screen instanceof TitleScreen || screen instanceof SwoopTitleScreen || (screen == null && world == null);
		if (!title) {
			return screen;
		}
		if (Theme.swoop()) {
			return screen instanceof SwoopTitleScreen ? screen : new SwoopTitleScreen();
		}
		return screen instanceof TitleScreen ? screen : new TitleScreen();
	}

	//? if <1.8 {
	/*@Inject(method = "method_2915", at = @At("HEAD"), cancellable = true)
	private void swoop$splash(CallbackInfo ci) {
		TextureManager textures = ((MinecraftClient) (Object) this).getTextureManager();
	*///?} else {
	@Inject(method = "loadLogo", at = @At("HEAD"), cancellable = true)
	private void swoop$splash(TextureManager textures, CallbackInfo ci) {
	//?}
		Splash.draw((MinecraftClient) (Object) this, textures);
		ci.cancel();
	}
}
