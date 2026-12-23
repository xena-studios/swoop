package com.swoopclient.mc.mixin;

import com.swoopclient.mc.WindowTitle;
import com.swoopclient.mc.platform.Mc;
import net.minecraft.client.Minecraft;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

/** Swoop's window title (see {@link WindowTitle}). */
@Mixin(Minecraft.class)
public abstract class WindowTitleMixin {
	//? if >=1.15 && <1.16 {
	/*// The 1.15.2 jar also runs on 1.15 and 1.15.1, which set the title once (SwoopMod names it on the first tick).
	@Inject(method = "updateTitle", at = @At("HEAD"), cancellable = true, require = 0)
	*///?} else {
	@Inject(method = "updateTitle", at = @At("HEAD"), cancellable = true)
	//?}
	private void swoop$title(CallbackInfo ci) {
		//? if >=1.15 {
		Mc.window().setTitle(WindowTitle.text());
		//?} else {
		/*org.lwjgl.glfw.GLFW.glfwSetWindowTitle(Mc.window().getWindow(), WindowTitle.text());
		*///?}
		ci.cancel();
	}
}
