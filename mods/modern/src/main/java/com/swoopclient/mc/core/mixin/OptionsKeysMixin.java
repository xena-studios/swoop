package com.swoopclient.mc.core.mixin;

import com.swoopclient.mc.core.SwoopCore;
import net.minecraft.client.KeyMapping;
import net.minecraft.client.Options;
import org.spongepowered.asm.mixin.Final;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.Mutable;
import org.spongepowered.asm.mixin.Shadow;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

import java.util.Arrays;

/**
 * Fabric only (no Fabric API): adds Swoop's keys to the game's list before options are read,
 * so they show in Controls and save. NeoForge and Forge use their key event instead (and their
 * Mixin can't inject mid-constructor).
 */
@Mixin(Options.class)
public abstract class OptionsKeysMixin {
	@Shadow
	@Final
	@Mutable
	public KeyMapping[] keyMappings;

	//? if >=1.14 {
	@Inject(method = "<init>", at = @At(value = "INVOKE", target = "Lnet/minecraft/client/Options;load()V"))
	//?} else {
	/*@Inject(method = "<init>(Lnet/minecraft/client/Minecraft;Ljava/io/File;)V", at = @At(value = "INVOKE", target = "Lnet/minecraft/client/Options;load()V"))
	*///?}
	private void swoop$addKeys(CallbackInfo ci) {
		for (KeyMapping key : SwoopCore.keys()) {
			if (!Arrays.asList(keyMappings).contains(key)) {
				keyMappings = Arrays.copyOf(keyMappings, keyMappings.length + 1);
				keyMappings[keyMappings.length - 1] = key;
			}
		}
	}
}
