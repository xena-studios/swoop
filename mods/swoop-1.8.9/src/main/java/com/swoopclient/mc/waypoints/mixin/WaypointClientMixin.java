package com.swoopclient.mc.waypoints.mixin;

import com.swoopclient.mc.waypoints.Waypoints;
import net.minecraft.client.MinecraftClient;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

/** Waypoint keys and death tracking, every client tick. */
@Mixin(MinecraftClient.class)
public abstract class WaypointClientMixin {
	@Inject(method = "tick", at = @At("TAIL"))
	private void swoop$waypointsTick(CallbackInfo ci) {
		Waypoints.tick((MinecraftClient) (Object) this);
	}
}
