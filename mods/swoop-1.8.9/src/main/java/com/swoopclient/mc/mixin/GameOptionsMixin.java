package com.swoopclient.mc.mixin;

import net.minecraft.client.option.GameOptions;
import net.minecraft.client.option.KeyBinding;
import org.apache.commons.lang3.ArrayUtils;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.Shadow;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

/** Adds the full mod's keys (Core adds its own) to the game's list before options are read, so they show in Controls and save. */
@Mixin(GameOptions.class)
public abstract class GameOptionsMixin {
	@Shadow
	public KeyBinding[] allKeys;

	@Inject(method = "<init>(Lnet/minecraft/client/MinecraftClient;Ljava/io/File;)V",
			at = @At(value = "INVOKE", target = "Lnet/minecraft/client/option/GameOptions;load()V"))
	private void swoop$addKeys(net.minecraft.client.MinecraftClient client, java.io.File dir, CallbackInfo ci) {
		// A key that was renamed keeps the binding saved under its old name.
		com.swoopclient.common.KeyRenames.apply(new java.io.File(dir, "options.txt"));
		com.swoopclient.mc.SwoopMod.load();
		for (KeyBinding key : new KeyBinding[] {com.swoopclient.mc.hud.Hud.EDIT_KEY, com.swoopclient.mc.hud.Hud.STOPWATCH_KEY}) {
			if (!ArrayUtils.contains(allKeys, key)) {
				allKeys = ArrayUtils.add(allKeys, key);
			}
		}
	}
}
