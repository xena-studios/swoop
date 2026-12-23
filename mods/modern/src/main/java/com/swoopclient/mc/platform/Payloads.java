package com.swoopclient.mc.platform;

import com.swoopclient.common.serverapi.ServerApi;
import io.netty.buffer.Unpooled;
import net.minecraft.client.multiplayer.ClientPacketListener;
import net.minecraft.network.FriendlyByteBuf;
//? if >=1.20.5 {
import net.minecraft.network.protocol.common.ServerboundCustomPayloadPacket;
import net.minecraft.network.codec.StreamCodec;
import net.minecraft.network.protocol.common.custom.CustomPacketPayload;
//? if >=1.21.11 {
import net.minecraft.resources.Identifier;
//?} else {
/*import net.minecraft.resources.ResourceLocation;
*///?}
//?} else if >=1.20.2 {
/*import net.minecraft.network.protocol.common.ServerboundCustomPayloadPacket;
import net.minecraft.network.protocol.common.custom.CustomPacketPayload;
import net.minecraft.resources.ResourceLocation;
*///?} else {
/*import net.minecraft.network.protocol.game.ServerboundCustomPayloadPacket;
import net.minecraft.resources.ResourceLocation;
*///?}

import java.util.ArrayList;
import java.util.List;

/**
 * Plugin messages (custom payloads) on Swoop's channels, without Fabric API. On 26.x vanilla
 * turns payloads on unknown channels into one that drops the bytes, so for Swoop's channels
 * (and "minecraft:register") a codec hook keeps them as {@link Raw}.
 */
public final class Payloads {
	/** Channels Swoop reads (valid modern ids only) plus the one it registers them with. */
	private static final List<String> CHANNELS = new ArrayList<String>();
	static {
		for (String c : ServerApi.channels()) {
			if (c.matches("[a-z0-9_.-]+:[a-z0-9_./-]+")) {
				CHANNELS.add(c);
			}
		}
	}
	public static final String REGISTER = "minecraft:register";

	private Payloads() {
	}

	public static List<String> channels() {
		return CHANNELS;
	}

	/** Whether Swoop keeps payloads on this channel. */
	public static boolean handles(String channel) {
		return CHANNELS.contains(channel) || REGISTER.equals(channel);
	}

	/** The REGISTER payload: channel names separated by NUL. */
	public static byte[] registerPayload() {
		return String.join("\0", CHANNELS).getBytes(java.nio.charset.StandardCharsets.UTF_8);
	}

	/**
	 * Send a payload. A server that doesn't speak the channel may be refused by the loader
	 * (NeoForge won't send payloads the server didn't agree to): then nothing is sent, and the
	 * player stays connected. Returns whether it was sent.
	 */
	public static boolean send(ClientPacketListener connection, String channel, byte[] bytes) {
		try {
			//? if >=1.20.5 {
			//? if >=1.21.11 {
			connection.send(new ServerboundCustomPayloadPacket(new Raw(Identifier.parse(channel), bytes)));
			//?} else if >=1.21 {
			/*connection.send(new ServerboundCustomPayloadPacket(new Raw(ResourceLocation.parse(channel), bytes)));
			*///?} else {
			/*connection.send(new ServerboundCustomPayloadPacket(new Raw(new ResourceLocation(channel), bytes)));
			*///?}
			//?} else if >=1.20.2 {
			/*connection.send(new ServerboundCustomPayloadPacket(new Raw(new ResourceLocation(channel), bytes)));
			*///?} else {
			/*connection.send(new ServerboundCustomPayloadPacket(new ResourceLocation(channel), new FriendlyByteBuf(Unpooled.wrappedBuffer(bytes))));
			*///?}
			return true;
		} catch (UnsupportedOperationException | IllegalStateException e) {
			com.swoopclient.mc.core.SwoopCore.LOG.debug("Swoop: {} not sent ({})", channel, e.getMessage());
			return false;
		}
	}

	/** The bytes of a buffer's readable region, without moving its reader index. */
	public static byte[] bytes(FriendlyByteBuf buf) {
		byte[] out = new byte[buf.readableBytes()];
		buf.getBytes(buf.readerIndex(), out);
		return out;
	}

	//? if >=1.20.5 {
	/** A payload on one of Swoop's channels, bytes kept as they came. */
	//? if >=1.21.11 {
	public record Raw(Identifier id, byte[] data) implements CustomPacketPayload {
	//?} else {
	/*public record Raw(ResourceLocation id, byte[] data) implements CustomPacketPayload {
	*///?}
		@Override
		public Type<Raw> type() {
			return new Type<Raw>(id);
		}
	}

	/** The codec for {@link Raw} on {@code id}, at most {@code max} bytes. */
	//? if >=1.21.11 {
	public static <B extends FriendlyByteBuf> StreamCodec<B, Raw> codec(Identifier id, int max) {
	//?} else {
	/*public static <B extends FriendlyByteBuf> StreamCodec<B, Raw> codec(ResourceLocation id, int max) {
	*///?}
		return StreamCodec.of(
				(buf, value) -> buf.writeBytes(value.data()),
				buf -> {
					int n = buf.readableBytes();
					if (n > max) {
						throw new IllegalArgumentException("Payload on " + id + " is too large: " + n);
					}
					byte[] data = new byte[n];
					buf.readBytes(data);
					return new Raw(id, data);
				});
	}
	//?} else if >=1.20.2 {
	/*/^* A payload on one of Swoop's channels, bytes kept as they came. ^/
	public record Raw(ResourceLocation id, byte[] data) implements CustomPacketPayload {
		@Override
		public void write(FriendlyByteBuf buf) {
			buf.writeBytes(data);
		}
	}

	/^* Reads the rest of {@code buf} as a {@link Raw} on {@code id} (at most 1 MiB, like vanilla). ^/
	public static Raw read(ResourceLocation id, FriendlyByteBuf buf) {
		int n = buf.readableBytes();
		if (n > 1048576) {
			throw new IllegalArgumentException("Payload on " + id + " is too large: " + n);
		}
		byte[] data = new byte[n];
		buf.readBytes(data);
		return new Raw(id, data);
	}
	*///?}
}
