package com.swoopclient.mc.core.loader.forge;

import com.swoopclient.mc.core.SwoopCore;
import com.swoopclient.mc.gui.SwoopSettingsScreen;
import net.minecraft.client.KeyMapping;
import net.minecraftforge.api.distmarker.Dist;
import net.minecraftforge.fml.ModList;
import net.minecraftforge.fml.ModLoadingContext;
import net.minecraftforge.fml.common.Mod;
import net.minecraftforge.fml.javafmlmod.FMLJavaModLoadingContext;
import net.minecraftforge.fml.loading.FMLEnvironment;
//? if >=1.20.2 {
import net.minecraftforge.client.ConfigScreenHandler;
import net.minecraftforge.client.event.RegisterKeyMappingsEvent;
import net.minecraftforge.fml.IExtensionPoint;
//?} else if >=1.19 {
/*import net.minecraftforge.client.ConfigScreenHandler;
import net.minecraftforge.client.event.RegisterKeyMappingsEvent;
import net.minecraftforge.fml.IExtensionPoint;
import net.minecraftforge.network.NetworkConstants;
*///?} else if >=1.18 {
/*import net.minecraftforge.client.ClientRegistry;
import net.minecraftforge.client.ConfigGuiHandler;
import net.minecraftforge.fml.IExtensionPoint;
import net.minecraftforge.fml.event.lifecycle.FMLClientSetupEvent;
import net.minecraftforge.network.NetworkConstants;
*///?} else if >=1.17 {
/*import net.minecraftforge.fml.IExtensionPoint;
import net.minecraftforge.fml.event.lifecycle.FMLClientSetupEvent;
import net.minecraftforge.fmlclient.ConfigGuiHandler;
import net.minecraftforge.fmlclient.registry.ClientRegistry;
import net.minecraftforge.fmllegacy.network.FMLNetworkConstants;
*///?} else {
/*import net.minecraftforge.fml.ExtensionPoint;
import net.minecraftforge.fml.client.registry.ClientRegistry;
import net.minecraftforge.fml.event.lifecycle.FMLClientSetupEvent;
import net.minecraftforge.fml.network.FMLNetworkConstants;
import org.apache.commons.lang3.tuple.Pair;
*///?}

/**
 * Forge entrypoint for Swoop Core: client only (servers without Swoop are fine), settings from
 * the mod list's Config button, and Swoop's keys. Plugin messages use the vanilla packet hooks
 * (mixins), as on Fabric. Each Forge era names these hooks differently (version comments below).
 */
@Mod("swoop_core")
public final class SwoopCoreForge {
	// Forge 26.4 hands the loading context to the constructor (no static getter any more).
	//? if >=26.4 {
	public SwoopCoreForge(FMLJavaModLoadingContext ctx) {
	//?} else {
	/*public SwoopCoreForge() {
		ModLoadingContext ctx = ModLoadingContext.get();
	*///?}
		clientOnly(ctx);
		if (FMLEnvironment.dist != Dist.CLIENT) {
			return;
		}
		SwoopCore.init();
		//? if >=1.19 {
		ctx.registerExtensionPoint(ConfigScreenHandler.ConfigScreenFactory.class,
				() -> new ConfigScreenHandler.ConfigScreenFactory((client, parent) -> new SwoopSettingsScreen(parent)));
		//?}
		//? if >=1.20.2 && <1.20.5 {
		/*// Forge 1.20.2-1.20.4 hands payloads on channels it doesn't know to no one (and expects its
		// own payload type for them): Swoop's channels are Forge event channels there. Any version
		// on the other side is fine, a vanilla server included.
		for (String channel : com.swoopclient.mc.platform.Payloads.channels()) {
			net.minecraftforge.network.ChannelBuilder.named(new net.minecraft.resources.ResourceLocation(channel))
					.acceptedVersions((status, version) -> true)
					.eventNetworkChannel()
					.addListener(event -> {
						if (event.getPayload() != null) {
							byte[] bytes = com.swoopclient.mc.platform.Payloads.bytes(event.getPayload());
							event.getSource().enqueueWork(() -> com.swoopclient.mc.serverapi.ServerApiClient.onPayload(channel, bytes));
						}
						event.getSource().setPacketHandled(true);
					});
		}
		*///?}
		// Event bus 7 (Forge 1.21.6+) has a bus per event; 26.x's mod events have static ones.
		//? if >=26 {
		RegisterKeyMappingsEvent.BUS.addListener(SwoopCoreForge::registerKeys);
		//?} else if >=1.21.6 {
		/*RegisterKeyMappingsEvent.getBus(FMLJavaModLoadingContext.get().getModBusGroup()).addListener(SwoopCoreForge::registerKeys);
		*///?} else if >=1.19 {
		/*FMLJavaModLoadingContext.get().getModEventBus().addListener(SwoopCoreForge::registerKeys);
		*///?} else if >=1.17 {
		/*ctx.registerExtensionPoint(ConfigGuiHandler.ConfigGuiFactory.class,
				() -> new ConfigGuiHandler.ConfigGuiFactory((client, parent) -> new SwoopSettingsScreen(parent)));
		FMLJavaModLoadingContext.get().getModEventBus().addListener(SwoopCoreForge::registerKeys);
		*///?} else {
		/*ctx.registerExtensionPoint(ExtensionPoint.CONFIGGUIFACTORY,
				() -> (client, parent) -> new SwoopSettingsScreen(parent));
		FMLJavaModLoadingContext.get().getModEventBus().addListener(SwoopCoreForge::registerKeys);
		*///?}
	}

	//? if >=1.19 {
	private static void registerKeys(RegisterKeyMappingsEvent event) {
		for (KeyMapping key : SwoopCore.keys()) {
			event.register(key);
		}
	}
	//?} else {
	/*/^* Before 1.19 keys are added to the options once the client is set up. ^/
	private static void registerKeys(FMLClientSetupEvent event) {
		for (KeyMapping key : SwoopCore.keys()) {
			ClientRegistry.registerKeyBinding(key);
		}
	}
	*///?}

	/** Whether a mod is loaded (for LoaderImpl). */
	public static boolean isLoaded(String id) {
		//? if >=26 {
		try {
			return ModList.isLoaded(id);
		} catch (NullPointerException e) {
			return false; // asked before Forge has indexed the mods (the check runs again later)
		}
		//?} else {
		/*ModList mods = ModList.get();
		return mods != null && mods.isLoaded(id);
		*///?}
	}

	/** Servers without Swoop don't need it: the mod list doesn't mark them as missing it. */
	public static void clientOnly(ModLoadingContext ctx) {
		//? if >=1.20.2 {
		ctx.registerExtensionPoint(IExtensionPoint.DisplayTest.class,
				() -> new IExtensionPoint.DisplayTest(() -> IExtensionPoint.DisplayTest.IGNORESERVERONLY, (version, network) -> true));
		//?} else if >=1.18 {
		/*ctx.registerExtensionPoint(IExtensionPoint.DisplayTest.class,
				() -> new IExtensionPoint.DisplayTest(() -> NetworkConstants.IGNORESERVERONLY, (version, network) -> true));
		*///?} else if >=1.17 {
		/*ctx.registerExtensionPoint(IExtensionPoint.DisplayTest.class,
				() -> new IExtensionPoint.DisplayTest(() -> FMLNetworkConstants.IGNORESERVERONLY, (version, network) -> true));
		*///?} else {
		/*ctx.registerExtensionPoint(ExtensionPoint.DISPLAYTEST,
				() -> Pair.of(() -> FMLNetworkConstants.IGNORESERVERONLY, (version, network) -> true));
		*///?}
	}
}
