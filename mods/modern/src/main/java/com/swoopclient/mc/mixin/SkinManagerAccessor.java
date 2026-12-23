package com.swoopclient.mc.mixin;

import net.minecraft.client.resources.SkinManager;
import org.spongepowered.asm.mixin.Mixin;
//? if <1.20.2 {
/*import org.spongepowered.asm.mixin.gen.Accessor;
*///?}

/** 1.20.1: 3D skin layers read downloaded skins from the game's skin cache folder (26.x: by name, see SkinFiles). */
@Mixin(SkinManager.class)
public interface SkinManagerAccessor {
	//? if <1.20.2 {
	/*@Accessor("skinsDirectory")
	java.io.File swoop$skinsDirectory();
	*///?}
}
