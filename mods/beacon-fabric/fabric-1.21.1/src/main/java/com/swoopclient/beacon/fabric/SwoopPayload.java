package com.swoopclient.beacon.fabric;

import net.minecraft.network.RegistryFriendlyByteBuf;
import net.minecraft.network.codec.StreamCodec;
import net.minecraft.network.protocol.common.custom.CustomPacketPayload;
import net.minecraft.resources.ResourceLocation;

/** One raw Swoop Server API message (UTF-8 JSON) on the swoop:main channel. */
record SwoopPayload(byte[] data) implements CustomPacketPayload {
	static final Type<SwoopPayload> TYPE = new Type<>(ResourceLocation.fromNamespaceAndPath("swoop", "main"));
	static final StreamCodec<RegistryFriendlyByteBuf, SwoopPayload> CODEC = StreamCodec.of(
			(buf, payload) -> buf.writeBytes(payload.data),
			buf -> {
				byte[] bytes = new byte[buf.readableBytes()];
				buf.readBytes(bytes);
				return new SwoopPayload(bytes);
			});

	@Override
	public Type<SwoopPayload> type() {
		return TYPE;
	}
}
