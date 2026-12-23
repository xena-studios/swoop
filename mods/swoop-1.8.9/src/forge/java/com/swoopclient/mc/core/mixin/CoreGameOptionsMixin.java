// Forge variant: Mixin 0.7.11 (all of these Forge builds but 1.12.2) only injects into constructors at RETURN, so the keys are
// added when the constructor returns and the options file is read again (it was read without them).
package com.swoopclient.mc.core.mixin;

import com.swoopclient.mc.core.SwoopCore;
import net.minecraft.client.option.GameOptions;
import net.minecraft.client.option.KeyBinding;
import org.apache.commons.lang3.ArrayUtils;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.Shadow;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

/** Adds Swoop's keys to the game's list before options are read, so they show in Controls and save. */
@Mixin(GameOptions.class)
public abstract class CoreGameOptionsMixin {
	@Shadow
	public KeyBinding[] allKeys;

	@Inject(method = "<init>(Lnet/minecraft/client/MinecraftClient;Ljava/io/File;)V",
			at = @At("RETURN"))
	private void swoop$addKeys(CallbackInfo ci) {
		boolean added = false;
		for (KeyBinding key : SwoopCore.keys()) {
			if (!ArrayUtils.contains(allKeys, key)) {
				allKeys = ArrayUtils.add(allKeys, key);
				added = true;
			}
		}
		if (added) {
			load(); // read the saved bindings for the keys just added
		}
	}

	@Shadow
	public abstract void load();
}
