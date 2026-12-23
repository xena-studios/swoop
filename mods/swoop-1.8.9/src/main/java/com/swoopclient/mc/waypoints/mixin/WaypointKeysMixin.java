package com.swoopclient.mc.waypoints.mixin;

import com.swoopclient.mc.waypoints.Waypoints;
import net.minecraft.client.option.GameOptions;
import net.minecraft.client.option.KeyBinding;
import org.apache.commons.lang3.ArrayUtils;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.Shadow;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

/** Adds the waypoint keys to Controls (under "Swoop") before options are read, so they're rebindable and saved. */
@Mixin(GameOptions.class)
public abstract class WaypointKeysMixin {
	@Shadow
	public KeyBinding[] allKeys;

	@Inject(method = "<init>(Lnet/minecraft/client/MinecraftClient;Ljava/io/File;)V",
			at = @At(value = "INVOKE", target = "Lnet/minecraft/client/option/GameOptions;load()V"))
	private void swoop$waypointKeys(CallbackInfo ci) {
		com.swoopclient.mc.SwoopMod.load();
		for (KeyBinding key : new KeyBinding[] {Waypoints.ADD_KEY, Waypoints.LIST_KEY}) {
			if (!ArrayUtils.contains(allKeys, key)) {
				allKeys = ArrayUtils.add(allKeys, key);
			}
		}
	}
}
