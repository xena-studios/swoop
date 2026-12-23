package com.swoopclient.mc.mixin;

import net.minecraft.client.renderer.GameRenderer;
import org.spongepowered.asm.mixin.Mixin;

/** 1.20.1: the field of view the world is drawn with (waypoints project with it; 26.x's camera has it). */
@Mixin(GameRenderer.class)
public interface GameRendererInvoker {
	//? if <1.14 {
	/*@org.spongepowered.asm.mixin.gen.Invoker("getFov")
	double swoop$fov(float partialTicks, boolean useFovSetting);
	*///?} else if >=1.21.2 && <26 {
	/*@org.spongepowered.asm.mixin.gen.Invoker("getFov")
	float swoop$fov(net.minecraft.client.Camera camera, float partialTicks, boolean useFovSetting);
	*///?} else if <26 {
	/*@org.spongepowered.asm.mixin.gen.Invoker("getFov")
	double swoop$fov(net.minecraft.client.Camera camera, float partialTicks, boolean useFovSetting);
	*///?}
}
