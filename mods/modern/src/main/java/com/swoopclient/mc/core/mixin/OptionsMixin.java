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

/** Tells Swoop Core when the game's options exist (every loader). */
@Mixin(Options.class)
public abstract class OptionsMixin {
	/** After options are read (every entrypoint has run): hand-overs, then the full mod's hooks. */
	//? if >=1.14 {
	@Inject(method = "<init>", at = @At("TAIL"))
	//?} else {
	/*@Inject(method = "<init>(Lnet/minecraft/client/Minecraft;Ljava/io/File;)V", at = @At("TAIL")) // 1.13 also has an empty one
	*///?}
	private void swoop$ready(net.minecraft.client.Minecraft client, java.io.File dir, CallbackInfo ci) {
		// A key that was renamed keeps the binding saved under its old name: read the file again.
		if (com.swoopclient.common.KeyRenames.apply(new java.io.File(dir, "options.txt"))) {
			((Options) (Object) this).load();
		}
		SwoopCore.optionsReady((Options) (Object) this, dir);
	}
}
