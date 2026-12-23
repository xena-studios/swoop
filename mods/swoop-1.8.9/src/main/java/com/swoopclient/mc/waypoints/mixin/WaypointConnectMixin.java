package com.swoopclient.mc.waypoints.mixin;

import com.swoopclient.mc.waypoints.Waypoints;
import net.minecraft.client.gui.screen.ConnectScreen;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

/**
 * Remembers the address of every connection, for joins that have no server-list entry (the
 * launcher's --server, Direct Connect), so waypoints still know which server they're on.
 */
@Mixin(ConnectScreen.class)
public abstract class WaypointConnectMixin {
	@Inject(method = "connect", at = @At("HEAD"))
	private void swoop$rememberAddress(String host, int port, CallbackInfo ci) {
		Waypoints.onConnect(host, port);
	}
}
