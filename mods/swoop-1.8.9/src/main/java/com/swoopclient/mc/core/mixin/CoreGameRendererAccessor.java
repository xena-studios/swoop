package com.swoopclient.mc.core.mixin;

import net.minecraft.client.render.GameRenderer;
import net.minecraft.util.Identifier;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.gen.Invoker;

/** Loads a post-processing shader (vanilla's blur) behind Swoop's menus; see gui.Blur. */
@Mixin(GameRenderer.class)
public interface CoreGameRendererAccessor {
	@Invoker("loadShader")
	void swoop$loadShader(Identifier id);
}
