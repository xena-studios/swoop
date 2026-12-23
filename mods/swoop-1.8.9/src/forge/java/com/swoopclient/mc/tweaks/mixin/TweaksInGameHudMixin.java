// Forge variant: Forge draws the HUD with GuiIngameForge, which never runs vanilla's render, so the
// toggle-sprint line (and on 1.8.9 the crosshair) is drawn from com.swoopclient.mc.forge.mixin.ForgeHudMixin.
package com.swoopclient.mc.tweaks.mixin;

import net.minecraft.client.gui.hud.InGameHud;
import org.spongepowered.asm.mixin.Mixin;

/** On 1.8.9 empty (see the note above); kept so the mixin config is the same on both loaders. */
@Mixin(InGameHud.class)
public abstract class TweaksInGameHudMixin {
	//? if >=1.9 {
	/*// From 1.9, Forge's renderCrosshairs calls vanilla's method that draws the crosshair, then the
	// attack indicator under it: only the cross itself is swapped. A plain @Redirect (Forge's Mixin
	// has no MixinExtras); keep it in step with src/main.
	@org.spongepowered.asm.mixin.injection.Redirect(method = "method_12164", at = @org.spongepowered.asm.mixin.injection.At(value = "INVOKE",
			target = "Lnet/minecraft/client/gui/hud/InGameHud;drawTexture(IIIIII)V", ordinal = 0))
	private void swoop$crosshair(InGameHud hud, int x, int y, int u, int v, int w, int h) {
		if (com.swoopclient.mc.tweaks.Tweaks.crosshair != null && com.swoopclient.mc.tweaks.Tweaks.crosshair.isActive()) {
			com.swoopclient.mc.tweaks.Crosshair.draw(net.minecraft.client.MinecraftClient.getInstance());
			return;
		}
		hud.drawTexture(x, y, u, v, w, h);
	}
	*///?}
}
