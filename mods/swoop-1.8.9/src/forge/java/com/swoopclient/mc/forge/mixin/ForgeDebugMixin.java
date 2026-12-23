package com.swoopclient.mc.forge.mixin;

import com.swoopclient.mc.core.Mc;
import com.swoopclient.mc.debug.BetterF3;
import net.minecraft.client.MinecraftClient;
import net.minecraft.client.option.GameOptions;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.Pseudo;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Redirect;

/**
 * Forge's HUD draws the F3 text itself (renderHUDText, on every Forge from 1.7.10 to 1.12.2), so
 * the vanilla hook (DebugHudMixin on the debug screen) never runs there. While Better F3 replaces
 * vanilla, it draws here and Forge reads the option as off (the method reads it once). SRG names,
 * as in ForgeToastsMixin.
 */
@Pseudo
@Mixin(targets = "net.minecraftforge.client.GuiIngameForge", remap = false)
public abstract class ForgeDebugMixin {
	@Redirect(method = "renderHUDText(II)V", remap = false, at = @At(value = "FIELD",
			target = "Lnet/minecraft/client/settings/GameSettings;field_74330_P:Z", remap = false))
	private boolean swoop$betterF3(GameOptions options) {
		if (options.debugEnabled && BetterF3.replacesVanilla()) {
			MinecraftClient client = MinecraftClient.getInstance();
			BetterF3.render(client, Mc.window(client));
			return false;
		}
		return options.debugEnabled;
	}
}
