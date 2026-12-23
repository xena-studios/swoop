package com.swoopclient.mc.debug.mixin;

import com.swoopclient.mc.core.Mc;
import com.swoopclient.mc.debug.BetterF3;
import net.minecraft.client.MinecraftClient;
import net.minecraft.client.gui.hud.InGameHud;
import net.minecraft.client.option.GameOptions;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Redirect;

/**
 * 1.7.10's version of the 1.8.9 mixin (same file in mods/swoop-1.8.9). 1.7.10 has no debug
 * screen class: the HUD draws F3 itself when the option is on. While Better F3 replaces vanilla,
 * it draws there and the HUD reads the option as off.
 */
@Mixin(InGameHud.class)
public abstract class DebugHudMixin {
	@Redirect(method = "render", at = @At(value = "FIELD", target = "Lnet/minecraft/client/option/GameOptions;debugEnabled:Z"))
	private boolean swoop$betterF3(GameOptions options) {
		if (options.debugEnabled && BetterF3.replacesVanilla()) {
			MinecraftClient client = MinecraftClient.getInstance();
			client.profiler.push("debug");
			BetterF3.render(client, Mc.window(client));
			client.profiler.pop();
			return false;
		}
		return options.debugEnabled;
	}
}
