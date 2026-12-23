package com.swoopclient.mc.dev.forge;

import com.swoopclient.mc.platform.Mc;
import net.minecraft.client.Minecraft;
import net.minecraft.client.gui.screens.Screen;
import net.minecraftforge.fml.ModList;
import java.util.Optional;
import java.util.function.BiFunction;
//? if >=1.19 {
import net.minecraftforge.client.ConfigScreenHandler;
//?} else if >=1.18 {
/*import net.minecraftforge.client.ConfigGuiHandler;
*///?} else if >=1.17 {
/*import net.minecraftforge.fmlclient.ConfigGuiHandler;
*///?} else {
/*import net.minecraftforge.fml.ExtensionPoint;
*///?}

/**
 * Dev builds, Forge only (the {@code modlist} walk in DevShots): asks Forge for Swoop Core's
 * config screen the way the mods screen's Config button does, and opens it.
 */
public final class ForgeConfigButton {
	private ForgeConfigButton() {
	}

	public static Screen open() {
		//? if >=26 {
		Optional<BiFunction<Minecraft, Screen, Screen>> factory = ModList.getModContainerById("swoop_core")
				.flatMap(c -> ConfigScreenHandler.getScreenFactoryFor(c.getModInfo()));
		//?} else if >=1.19 {
		/*Optional<BiFunction<Minecraft, Screen, Screen>> factory = ModList.get().getModContainerById("swoop_core")
				.flatMap(c -> ConfigScreenHandler.getScreenFactoryFor(c.getModInfo()));
		*///?} else if >=1.17 {
		/*Optional<BiFunction<Minecraft, Screen, Screen>> factory = ModList.get().getModContainerById("swoop_core")
				.flatMap(c -> ConfigGuiHandler.getGuiFactoryFor(c.getModInfo()));
		*///?} else {
		/*Optional<BiFunction<Minecraft, Screen, Screen>> factory = ModList.get().getModContainerById("swoop_core")
				.flatMap(c -> c.getCustomExtension(ExtensionPoint.CONFIGGUIFACTORY));
		*///?}
		if (!factory.isPresent()) {
			return null;
		}
		Screen screen = factory.get().apply(Mc.client(), Mc.screen());
		Mc.setScreen(screen);
		return screen;
	}
}
