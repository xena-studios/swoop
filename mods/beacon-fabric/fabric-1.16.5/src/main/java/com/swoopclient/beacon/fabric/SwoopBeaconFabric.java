package com.swoopclient.beacon.fabric;

import com.mojang.brigadier.context.CommandContext;
import com.mojang.brigadier.exceptions.CommandSyntaxException;
import com.swoopclient.beacon.BeaconConfig;
import com.swoopclient.beacon.ChannelInjector;
import com.swoopclient.beacon.ServerMessages;
import com.swoopclient.beacon.StatusRewriter;
import net.fabricmc.api.DedicatedServerModInitializer;
import net.fabricmc.fabric.api.command.v1.CommandRegistrationCallback;
import net.fabricmc.fabric.api.event.lifecycle.v1.ServerLifecycleEvents;
import net.fabricmc.fabric.api.networking.v1.PacketByteBufs;
import net.fabricmc.fabric.api.networking.v1.ServerPlayConnectionEvents;
import net.fabricmc.fabric.api.networking.v1.ServerPlayNetworking;
import net.fabricmc.loader.api.FabricLoader;
import net.minecraft.commands.CommandSourceStack;
import net.minecraft.commands.Commands;
import net.minecraft.commands.arguments.EntityArgument;
import net.minecraft.commands.arguments.MessageArgument;
import net.minecraft.network.FriendlyByteBuf;
import net.minecraft.network.chat.TextComponent;
import net.minecraft.resources.ResourceLocation;
import net.minecraft.server.MinecraftServer;
import net.minecraft.server.level.ServerPlayer;
import org.apache.logging.log4j.LogManager;
import org.apache.logging.log4j.Logger;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;

/** Swoop Beacon for Fabric servers: the `swoop` status field plus the Server API (policy, notify, waypoints). */
public final class SwoopBeaconFabric implements DedicatedServerModInitializer, StatusRewriter.Settings {
	private static final Logger LOGGER = LogManager.getLogger("Swoop Beacon");
	private static final ResourceLocation CHANNEL = new ResourceLocation("swoop", "main");

	private final Set<UUID> swoopPlayers = ConcurrentHashMap.newKeySet();
	private final ChannelInjector injector = new ChannelInjector(this);
	private volatile BeaconConfig config = BeaconConfig.empty();

	@Override
	public void onInitializeServer() {
		reload(null);
		ServerPlayNetworking.registerGlobalReceiver(CHANNEL, (server, player, handler, buf, sender) -> {
			byte[] data = new byte[buf.readableBytes()];
			buf.readBytes(data);
			if (ServerMessages.isHello(data)) {
				swoopPlayers.add(player.getUUID());
				server.execute(() -> sendState(player));
			}
		});
		ServerPlayConnectionEvents.DISCONNECT.register((handler, server) -> swoopPlayers.remove(handler.player.getUUID()));
		ServerLifecycleEvents.SERVER_STARTED.register(this::hookListeners);
		ServerLifecycleEvents.SERVER_STOPPING.register(server -> injector.uninject());
		CommandRegistrationCallback.EVENT.register((dispatcher, dedicated) -> dispatcher.register(
				Commands.literal("swoop")
						.requires(source -> source.hasPermission(2))
						.then(Commands.literal("reload").executes(ctx -> {
							String result = reload(ctx.getSource().getServer());
							ctx.getSource().sendSuccess(new TextComponent("Swoop Beacon: " + result), false);
							return 1;
						}))
						.then(Commands.literal("notify")
								.then(Commands.argument("targets", EntityArgument.players())
										.then(Commands.argument("message", MessageArgument.message())
												.executes(this::notifyCommand))))));
	}

	private void hookListeners(MinecraftServer server) {
		try {
			int hooked = injector.inject(server);
			LOGGER.info("Advertising Swoop info on {} listener(s): {}", hooked, config.info.json);
		} catch (RuntimeException e) {
			LOGGER.error("Couldn't hook the server's network listener, so status pings won't include Swoop info. "
					+ "Please report this with your Minecraft version.", e);
		}
	}

	@Override
	public String swoopJson() {
		return config.info.json;
	}

	private void sendState(ServerPlayer player) {
		send(player, ServerMessages.policy(config.disabledFor(null), config.profile));
		send(player, ServerMessages.waypointClear());
		for (BeaconConfig.Waypoint w : config.waypoints) {
			send(player, w.message());
		}
	}

	private static void send(ServerPlayer player, byte[] message) {
		FriendlyByteBuf buf = PacketByteBufs.create();
		buf.writeBytes(message);
		ServerPlayNetworking.send(player, CHANNEL, buf);
	}

	/** {@code /swoop notify <players> <title> | <text>} */
	private int notifyCommand(CommandContext<CommandSourceStack> ctx) throws CommandSyntaxException {
		String message = MessageArgument.getMessage(ctx, "message").getString();
		int bar = message.indexOf('|');
		String title = bar < 0 ? message : message.substring(0, bar).trim();
		String text = bar < 0 ? "" : message.substring(bar + 1).trim();
		int sent = 0;
		for (ServerPlayer p : EntityArgument.getPlayers(ctx, "targets")) {
			if (swoopPlayers.contains(p.getUUID())) {
				send(p, ServerMessages.notify(title, text, 6));
				sent++;
			}
		}
		int n = sent;
		ctx.getSource().sendSuccess(new TextComponent("Notification sent to " + n + " Swoop player(s)."), false);
		return n;
	}

	private String reload(MinecraftServer server) {
		Path file = FabricLoader.getInstance().getConfigDir().resolve("swoop-beacon.json");
		try {
			if (!Files.exists(file)) {
				Files.createDirectories(file.getParent());
				Files.write(file, BeaconConfig.defaultJson(false).getBytes(StandardCharsets.UTF_8));
			}
			config = BeaconConfig.parse(new String(Files.readAllBytes(file), StandardCharsets.UTF_8));
		} catch (IOException e) {
			LOGGER.error("Couldn't read {}: {}", file, e.toString());
			return "Couldn't read swoop-beacon.json: " + e.getMessage();
		}
		if (!config.warnings.isEmpty()) {
			LOGGER.warn("swoop-beacon.json: {}", config.warnings);
		}
		if (server != null) {
			for (ServerPlayer p : server.getPlayerList().getPlayers()) {
				if (swoopPlayers.contains(p.getUUID())) {
					sendState(p);
				}
			}
		}
		return config.warnings.isEmpty() ? "Reloaded." : "Reloaded with warnings: " + config.warnings;
	}
}
