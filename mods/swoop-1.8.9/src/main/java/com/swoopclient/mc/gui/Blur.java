package com.swoopclient.mc.gui;

import com.swoopclient.mc.core.SwoopCore;
import com.swoopclient.mc.core.mixin.CoreGameRendererAccessor;
import net.minecraft.client.MinecraftClient;
import net.minecraft.client.gl.ShaderEffect;
import net.minecraft.client.gui.screen.Screen;
import net.minecraft.client.render.GameRenderer;
import net.minecraft.util.Identifier;

/**
 * Blurs the world behind Swoop's in-game menus with vanilla's own blur shader (one GPU pass;
 * the HUD and the menu stay sharp because the game draws them after the shader). Only turned
 * on when no other shader is running, and only Swoop's own shader is ever turned off, so
 * spectator views, Super Secret Settings and shader mods are left alone. Off in the Classic
 * theme, with Reduce motion's "Blur" setting off, or where shaders aren't supported: the dim
 * overlay alone remains.
 */
public final class Blur {
	/** A screen that wants the world blurred behind it. */
	public interface Wanted {
	}

	private static final Identifier SHADER = new Identifier("shaders/post/blur.json");
	private static ShaderEffect ours;
	private static boolean failed;

	private Blur() {
	}

	/** Every client tick (Core): blur while a {@link Wanted} screen is open over a world. */
	public static void tick(MinecraftClient client) {
		//? if <1.8.2 {
		/*if (client != null) {
			return; // 1.7.10 to 1.8.1 have no blur: the dim overlay alone
		}
		*///?}
		Screen s = client.currentScreen;
		boolean want = s instanceof Wanted && client.world != null && Theme.swoop() && Interface.blur();
		GameRenderer r = client.gameRenderer;
		if (r == null) {
			return;
		}
		if (want && ours == null && !failed && r.getShader() == null) {
			try {
				((CoreGameRendererAccessor) r).swoop$loadShader(SHADER);
				ours = r.getShader();
				failed = ours == null; // framebuffers off: loadShader does nothing
			} catch (Throwable t) {
				failed = true; // drivers without framebuffer support: the dim overlay is enough
				SwoopCore.LOGGER.warn("Swoop: menu blur unavailable", t);
			}
		} else if (!want && ours != null) {
			if (r.getShader() == ours) {
				//? if >=1.8.2 {
				r.disableShader();
				//?}
			}
			ours = null;
		}
	}

	/** Whether the world behind is blurred right now. */
	public static boolean active() {
		return ours != null;
	}
}
