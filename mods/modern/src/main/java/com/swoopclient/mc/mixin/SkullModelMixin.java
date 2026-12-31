package com.swoopclient.mc.mixin;

import com.swoopclient.mc.skins.Skins3D;
import net.minecraft.client.model.geom.ModelPart;
import org.spongepowered.asm.mixin.Final;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.Shadow;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

/** The head model's hat, for 3D skin layers on player heads (see SkullSkinMixin). */
//? if >=1.21.11 {
@Mixin(net.minecraft.client.model.object.skull.SkullModel.class)
//?} else if >=1.17 {
/*@Mixin(net.minecraft.client.model.SkullModel.class)
*///?} else {
/*@Mixin(net.minecraft.client.model.HumanoidHeadModel.class)
*///?}
public abstract class SkullModelMixin {
	@Shadow
	@Final
	//? if >=1.17 {
	protected ModelPart head;
	//?} else {
	/*private ModelPart hat;
	*///?}

	@Inject(method = "<init>", at = @At("RETURN"))
	private void swoop$hat(CallbackInfo ci) {
		//? if >=1.17 {
		try {
			Skins3D.rememberHead(head.getChild("hat"));
		} catch (java.util.NoSuchElementException e) {
			// A mob's head without a hat layer.
		}
		//?} else {
		/*Skins3D.rememberHead(hat);
		*///?}
	}

	//? if >=1.21.9 {
	//? if >=1.21.11 {
	@Inject(method = "setupAnim(Lnet/minecraft/client/model/object/skull/SkullModelBase$State;)V", at = @At("HEAD"))
	private void swoop$skin(net.minecraft.client.model.object.skull.SkullModelBase.State state, CallbackInfo ci) {
	//?} else {
	/*@Inject(method = "setupAnim(Lnet/minecraft/client/model/SkullModelBase$State;)V", at = @At("HEAD"))
	private void swoop$skin(net.minecraft.client.model.SkullModelBase.State state, CallbackInfo ci) {
	*///?}
		Skins3D.head(state);
	}
	//?}
}
