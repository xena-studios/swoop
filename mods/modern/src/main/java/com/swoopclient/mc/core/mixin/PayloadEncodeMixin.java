package com.swoopclient.mc.core.mixin;

import org.spongepowered.asm.mixin.Mixin;
//? if >=1.20.5 {
import com.swoopclient.mc.platform.Payloads;
import net.minecraft.network.FriendlyByteBuf;
import net.minecraft.network.protocol.common.custom.CustomPacketPayload;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;
//?}

/**
 * 26.x: writes Swoop's raw payloads as id + bytes before the payload dispatcher looks up a codec
 * by id. Another mod (Fabric API) may own the codec for a shared channel such as
 * {@code minecraft:register}, and it can't encode Swoop's payload class. Empty before 26.x.
 */
//? if >=1.20.5 {
@Mixin(targets = "net.minecraft.network.protocol.common.custom.CustomPacketPayload$1")
//?} else {
/*@Mixin(net.minecraft.client.Minecraft.class)
*///?}
public abstract class PayloadEncodeMixin {
	//? if >=1.20.5 {
	@Inject(method = "encode(Lnet/minecraft/network/FriendlyByteBuf;Lnet/minecraft/network/protocol/common/custom/CustomPacketPayload;)V",
			at = @At("HEAD"), cancellable = true)
	private void swoop$writeRaw(FriendlyByteBuf buf, CustomPacketPayload payload, CallbackInfo ci) {
		if (payload instanceof Payloads.Raw raw) {
			//? if >=1.21.11 {
			buf.writeIdentifier(raw.id());
			//?} else {
			/*buf.writeResourceLocation(raw.id());
			*///?}
			buf.writeBytes(raw.data());
			ci.cancel();
		}
	}
	//?}
}
