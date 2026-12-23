package com.swoopclient.mc.core.loader;

import com.swoopclient.mc.core.SwoopCore;
import com.swoopclient.mc.gui.SwoopSettingsScreen;
import com.swoopclient.mc.platform.Payloads;
import com.swoopclient.mc.serverapi.ServerApiClient;
import net.minecraft.client.KeyMapping;
//? if >=1.20.5 {
import net.minecraft.network.protocol.common.custom.CustomPacketPayload;
//?}
//? if >=1.21.11 {
import net.minecraft.resources.Identifier;
//?} else {
/*import net.minecraft.resources.ResourceLocation;
*///?}
import net.neoforged.api.distmarker.Dist;
import net.neoforged.bus.api.IEventBus;
import net.neoforged.fml.ModContainer;
import net.neoforged.fml.common.Mod;
import net.neoforged.neoforge.client.event.RegisterKeyMappingsEvent;
//? if >=1.20.5 {
import net.neoforged.neoforge.client.gui.IConfigScreenFactory;
import net.neoforged.neoforge.network.event.RegisterPayloadHandlersEvent;
import net.neoforged.neoforge.network.registration.PayloadRegistrar;
//?} else if >=1.20.3 {
/*import net.neoforged.neoforge.client.ConfigScreenHandler;
import net.neoforged.neoforge.network.event.RegisterPayloadHandlerEvent;
*///?} else {
/*import net.neoforged.neoforge.client.ConfigScreenHandler;
import net.neoforged.neoforge.network.NetworkEvent;
import net.neoforged.neoforge.network.NetworkRegistry;
import net.neoforged.neoforge.network.PlayNetworkDirection;
*///?}
//? if >=1.20.5 && <1.21.6 {
/*import net.neoforged.neoforge.network.handling.DirectionalPayloadHandler;
*///?}

/**
 * NeoForge entrypoint for Swoop Core: settings from the mod list's Config button, Swoop's keys,
 * and Swoop's plugin channels registered as optional payloads (so NeoForge lets them through on
 * any server, and registers them with Bukkit-style servers itself).
 */
//? if >=1.20.5 {
@Mod(value = "swoop_core", dist = Dist.CLIENT)
//?} else {
/*@Mod("swoop_core")
*///?}
public final class SwoopCoreNeoForge {
	//? if >=1.20.5 {
	public SwoopCoreNeoForge(IEventBus bus, ModContainer container) {
	//?} else {
	/*// NeoForge 20.4's @Mod has no dist: a dedicated server constructs this too, and must not touch client classes.
	public SwoopCoreNeoForge(IEventBus bus, ModContainer container, Dist dist) {
		if (dist != Dist.CLIENT) {
			return;
		}
	*///?}
		SwoopCore.init();
		//? if >=1.20.5 {
		container.registerExtensionPoint(IConfigScreenFactory.class, (mod, parent) -> new SwoopSettingsScreen(parent));
		//?} else {
		/*container.registerExtensionPoint(ConfigScreenHandler.ConfigScreenFactory.class,
				() -> new ConfigScreenHandler.ConfigScreenFactory((client, parent) -> new SwoopSettingsScreen(parent)));
		*///?}
		bus.addListener(RegisterKeyMappingsEvent.class, event -> {
			for (KeyMapping key : SwoopCore.keys()) {
				event.register(key);
			}
		});
		//? if >=1.20.5 {
		bus.addListener(RegisterPayloadHandlersEvent.class, SwoopCoreNeoForge::payloads);
		//?} else if >=1.20.3 {
		/*bus.addListener(RegisterPayloadHandlerEvent.class, SwoopCoreNeoForge::payloads);
		*///?} else {
		/*channels();
		*///?}
	}

	//? if >=1.20.5 {
	private static void payloads(RegisterPayloadHandlersEvent event) {
		PayloadRegistrar registrar = event.registrar("1").optional();
		for (String channel : Payloads.channels()) {
			//? if >=1.21.11 {
			Identifier id = Identifier.parse(channel);
			//?} else if >=1.21 {
			/*ResourceLocation id = ResourceLocation.parse(channel);
			*///?} else {
			/*ResourceLocation id = new ResourceLocation(channel);
			*///?}
			CustomPacketPayload.Type<Payloads.Raw> type = new CustomPacketPayload.Type<>(id);
			//? if >=1.21.6 {
			registrar.playBidirectional(type, Payloads.codec(id, 1 << 20),
					(payload, context) -> { },
					(payload, context) -> ServerApiClient.onPayload(channel, payload.data()));
			//?} else {
			/*// Before 21.6 one handler takes both directions (client side first).
			registrar.playBidirectional(type, Payloads.codec(id, 1 << 20), new DirectionalPayloadHandler<>(
					(payload, context) -> ServerApiClient.onPayload(channel, payload.data()),
					(payload, context) -> { }));
			*///?}
		}
	}
	//?} else if >=1.20.3 {
	/*// NeoForge 20.4: a registrar per namespace, handlers on the network thread (moved to the client's).
	private static void payloads(RegisterPayloadHandlerEvent event) {
		for (String channel : Payloads.channels()) {
			ResourceLocation id = new ResourceLocation(channel);
			event.registrar(id.getNamespace()).optional().play(id, buf -> Payloads.read(id, buf), handlers -> handlers
					.client((payload, context) -> context.workHandler().execute(() -> ServerApiClient.onPayload(channel, payload.data()))));
		}
	}
	*///?} else {
	/*// NeoForge 20.2 still has Forge's channels: an event channel per Swoop channel, accepted with or
	// without the server having it. NeoForge lists them in its "minecraft:register" on join.
	private static void channels() {
		for (String channel : Payloads.channels()) {
			NetworkRegistry.ChannelBuilder.named(new ResourceLocation(channel))
					.networkProtocolVersion(() -> "1")
					.clientAcceptedVersions(version -> true)
					.serverAcceptedVersions(version -> true)
					.eventNetworkChannel()
					.addListener((NetworkEvent event) -> {
						NetworkEvent.Context context = event.getSource();
						if (context.getDirection() != PlayNetworkDirection.PLAY_TO_CLIENT || event.getPayload() == null) {
							return;
						}
						byte[] bytes = Payloads.bytes(event.getPayload());
						context.enqueueWork(() -> ServerApiClient.onPayload(channel, bytes));
						context.setPacketHandled(true);
					});
		}
	}
	*///?}
}
