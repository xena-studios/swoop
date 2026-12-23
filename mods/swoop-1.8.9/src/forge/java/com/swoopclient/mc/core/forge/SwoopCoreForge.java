package com.swoopclient.mc.core.forge;

//? if <1.8 {
/*import cpw.mods.fml.common.Mod;
*///?} else {
import net.minecraftforge.fml.common.Mod;
//?}

/**
 * Swoop Core on Forge. The class only registers the mod with FML (so its assets load and it
 * shows in the mod list); Swoop starts from {@link mixin.CoreForgeInitMixin}, at the same point in
 * game startup as on Fabric, and Mixin is bootstrapped by the jar's TweakClass. Client only: any
 * server, with or without Swoop, is fine.
 */
//? if <1.8 {
/*@Mod(modid = "swoop_core", name = "Swoop Core", version = "0.1.0",
		acceptedMinecraftVersions = ForgeTarget.MINECRAFT, acceptableRemoteVersions = "*")
*///?} else {
@Mod(modid = "swoop_core", name = "Swoop Core", version = "0.1.0", clientSideOnly = true,
		acceptedMinecraftVersions = ForgeTarget.MINECRAFT, acceptableRemoteVersions = "*")
//?}
public final class SwoopCoreForge {
}
