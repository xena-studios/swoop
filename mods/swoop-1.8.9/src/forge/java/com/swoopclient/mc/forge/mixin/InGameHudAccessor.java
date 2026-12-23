package com.swoopclient.mc.forge.mixin;

import net.minecraft.client.gui.hud.InGameHud;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.gen.Invoker;

/** Vanilla's crosshair condition, for ForgeHudMixin. */
@Mixin(InGameHud.class)
public interface InGameHudAccessor {
	@Invoker("showCrosshair")
	boolean swoop$showCrosshair();
}
