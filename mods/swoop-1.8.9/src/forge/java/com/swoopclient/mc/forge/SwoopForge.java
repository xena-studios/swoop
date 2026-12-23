package com.swoopclient.mc.forge;

import com.swoopclient.mc.core.forge.ForgeTarget;
//? if <1.8 {
/*import cpw.mods.fml.common.Mod;
*///?} else {
import net.minecraftforge.fml.common.Mod;
//?}

/** Swoop on Forge (see {@code core.forge.SwoopCoreForge}); starts from {@link mixin.SwoopForgeInitMixin}. */
//? if <1.8 {
/*@Mod(modid = "swoop", name = "Swoop", version = "0.1.0",
		dependencies = "required-after:swoop_core", acceptedMinecraftVersions = ForgeTarget.MINECRAFT,
		acceptableRemoteVersions = "*")
*///?} else {
@Mod(modid = "swoop", name = "Swoop", version = "0.1.0", clientSideOnly = true,
		dependencies = "required-after:swoop_core", acceptedMinecraftVersions = ForgeTarget.MINECRAFT,
		acceptableRemoteVersions = "*")
//?}
public final class SwoopForge {
}
