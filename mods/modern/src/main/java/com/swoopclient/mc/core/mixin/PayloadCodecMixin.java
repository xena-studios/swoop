package com.swoopclient.mc.core.mixin;

import org.spongepowered.asm.mixin.Mixin;
//? if >=1.20.5 {
import com.swoopclient.mc.platform.Payloads;
import net.minecraft.network.codec.StreamCodec;
import net.minecraft.network.protocol.common.custom.DiscardedPayload;
//? if >=1.21.11 {
import net.minecraft.resources.Identifier;
//?} else {
/*import net.minecraft.resources.ResourceLocation;
*///?}
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfoReturnable;
//?} else if >=1.20.2 {
/*import com.swoopclient.mc.platform.Payloads;
import net.minecraft.network.FriendlyByteBuf;
import net.minecraft.network.protocol.common.ClientboundCustomPayloadPacket;
import net.minecraft.network.protocol.common.custom.CustomPacketPayload;
import net.minecraft.resources.ResourceLocation;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfoReturnable;
*///?}

/**
 * 26.x: payloads on channels vanilla doesn't know are decoded as {@code DiscardedPayload}, which
 * drops the bytes. For Swoop's channels (and REGISTER) keep them, both ways. 1.20.2 to 1.20.4
 * drop them too, in the clientbound packet's reader. Before 1.20.2 vanilla keeps every
 * payload's bytes, so this mixin is empty there.
 */
//? if >=1.20.5 {
@Mixin(DiscardedPayload.class)
//?} else if >=1.20.2 {
/*@Mixin(ClientboundCustomPayloadPacket.class)
*///?} else {
/*@Mixin(net.minecraft.client.Minecraft.class)
*///?}
public abstract class PayloadCodecMixin {
	//? if >=1.20.5 {
	@SuppressWarnings({"unchecked", "rawtypes"})
	@Inject(method = "codec", at = @At("HEAD"), cancellable = true)
	//? if >=1.21.11 {
	private static void swoop$keepBytes(Identifier id, int max, CallbackInfoReturnable<StreamCodec> cir) {
	//?} else {
	/*private static void swoop$keepBytes(ResourceLocation id, int max, CallbackInfoReturnable<StreamCodec> cir) {
	*///?}
		if (Payloads.handles(id.toString())) {
			cir.setReturnValue((StreamCodec) Payloads.codec(id, max));
		}
	}
	//?} else if >=1.20.2 {
	/*@Inject(method = "readPayload", at = @At("HEAD"), cancellable = true)
	private static void swoop$keepBytes(ResourceLocation id, FriendlyByteBuf buf, CallbackInfoReturnable<CustomPacketPayload> cir) {
		if (Payloads.handles(id.toString())) {
			cir.setReturnValue(Payloads.read(id, buf));
		}
	}
	*///?}
}
