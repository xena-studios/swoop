package com.swoopclient.mc.mixin;

import com.mojang.blaze3d.platform.Window;
import org.spongepowered.asm.mixin.Mixin;

/**
 * Dev builds, during scripted checks only: the game window opens without taking focus, so a
 * check running in the background never catches keys typed into other apps. 26.x opens its
 * window with SDL, which reads the same wish from environment hints (scripts/modern-shots.sh).
 */
@Mixin(Window.class)
public abstract class WindowMixin {
	//? if <26 {
	/*// Where vanilla resets the window hints, just before it creates the window. Not a redirect of
	// glfwCreateWindow: Sodium 0.5 redirects that call, and two redirects of one call crash the
	// game. A redirect, not an injection: Forge's Mixin can't inject into a constructor mid-way.
	@org.spongepowered.asm.mixin.injection.Redirect(method = "<init>", require = 0, at = @org.spongepowered.asm.mixin.injection.At(value = "INVOKE",
			target = "Lorg/lwjgl/glfw/GLFW;glfwDefaultWindowHints()V", remap = false))
	private void swoop$noFocus() {
		org.lwjgl.glfw.GLFW.glfwDefaultWindowHints();
		if (com.swoopclient.mc.core.BuildFlags.DEV && com.swoopclient.mc.dev.DevShots.active()) {
			// Not focused when created (GLFW_FOCUSED) nor when shown later (GLFW_FOCUS_ON_SHOW).
			org.lwjgl.glfw.GLFW.glfwWindowHint(org.lwjgl.glfw.GLFW.GLFW_FOCUSED, org.lwjgl.glfw.GLFW.GLFW_FALSE);
			// GLFW_FOCUS_ON_SHOW by value: GLFW 3.3's, and 1.13 compiles against LWJGL 3.1.
			org.lwjgl.glfw.GLFW.glfwWindowHint(0x0002000C, org.lwjgl.glfw.GLFW.GLFW_FALSE);
			com.swoopclient.mc.core.SwoopCore.LOG.info("Swoop dev: the window opens without focus");
		}
	}
	*///?}
}
