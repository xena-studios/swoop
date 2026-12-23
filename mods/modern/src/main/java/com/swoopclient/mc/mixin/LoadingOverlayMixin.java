package com.swoopclient.mc.mixin;

import com.swoopclient.common.Brand;
import com.swoopclient.mc.menus.LoadingScreen;
import com.swoopclient.mc.platform.Gfx;
import net.minecraft.client.Minecraft;
import net.minecraft.client.gui.screens.LoadingOverlay;
import net.minecraft.client.gui.screens.Screen;
import org.spongepowered.asm.mixin.Final;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.Shadow;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;
//? if >=26 {
import net.minecraft.client.gui.GuiGraphicsExtractor;
import net.minecraft.util.ARGB;
//?} else if >=1.21.2 {
/*import net.minecraft.client.gui.GuiGraphics;
*///?} else if <1.16 {
/*import org.spongepowered.asm.mixin.injection.Redirect;
*///?} else if <1.20 {
/*import com.mojang.blaze3d.vertex.PoseStack;
import org.spongepowered.asm.mixin.injection.Redirect;
*///?} else {
/*import net.minecraft.client.gui.GuiGraphics;
import net.minecraft.client.renderer.RenderType;
import net.minecraft.resources.ResourceLocation;
import org.spongepowered.asm.mixin.injection.Redirect;
*///?}

/**
 * The loading overlay (startup and resource reloads) in Swoop's look (see {@link LoadingScreen}),
 * with vanilla's timing: its fades, the hand-over to the screen underneath and the reload itself
 * are left alone. 26.x keeps all of that outside the drawing method, so Swoop draws the whole
 * overlay; 1.20.1 does it inside, so there only the Mojang logo, colour and bar are swapped.
 */
@Mixin(LoadingOverlay.class)
public abstract class LoadingOverlayMixin {
	@Shadow
	@Final
	private Minecraft minecraft;
	@Shadow
	@Final
	private boolean fadeIn;
	@Shadow
	private float currentProgress;
	@Shadow
	private long fadeOutStart;
	@Shadow
	private long fadeInStart;
	//? if >=1.21.2 && <26.4 {
	/*@Shadow
	@Final
	private net.minecraft.server.packs.resources.ReloadInstance reload;
	*///?}
	//? if >=1.21.2 && <1.21.9 {
	/*@Shadow
	@Final
	private java.util.function.Consumer<java.util.Optional<Throwable>> onFinish;
	*///?}

	//? if >=1.21.2 {
	//? if >=26 {
	@Inject(method = "extractRenderState", at = @At("HEAD"), cancellable = true)
	//?} else {
	/*@Inject(method = "render", at = @At("HEAD"), cancellable = true)
	*///?}
	//? if >=26.4 {
	private void swoop$draw(GuiGraphicsExtractor g, CallbackInfo ci) {
	//?} else if >=26 {
	/*private void swoop$draw(GuiGraphicsExtractor g, int mouseX, int mouseY, float partialTicks, CallbackInfo ci) {
	*///?} else {
	/*private void swoop$draw(GuiGraphics g, int mouseX, int mouseY, float partialTicks, CallbackInfo ci) {
	*///?}
		if (!LoadingScreen.enabled()) {
			return;
		}
		//? if >=1.21.11 {
		long now = net.minecraft.util.Util.getMillis();
		//?} else {
		/*long now = net.minecraft.Util.getMillis();
		*///?}
		//? if <26.4 {
		/*// Before 26.4 the drawing method also keeps time and ends the overlay (below).
		if (fadeIn && fadeInStart == -1L) {
			fadeInStart = now;
		}
		currentProgress = clamp(currentProgress * 0.95F + reload.getActualProgress() * 0.050000012F, 0, 1);
		*///?}
		float out = fadeOutStart > -1L ? (now - fadeOutStart) / 1000f : -1f;
		float in = fadeInStart > -1L ? (now - fadeInStart) / 500f : -1f;
		float back;
		Screen screen = com.swoopclient.mc.platform.Mc.screen();
		if (out >= 1) {
			if (screen != null) {
				//? if >=26.4 {
				g.extractWithoutMouse(() -> screen.extractRenderStateWithTooltipAndSubtitles(g));
				//?} else if >=26 {
				/*screen.extractRenderStateWithTooltipAndSubtitles(g, 0, 0, partialTicks);
				*///?} else if >=1.21.9 {
				/*screen.renderWithTooltipAndSubtitles(g, 0, 0, partialTicks);
				*///?} else if >=1.21.6 {
				/*screen.renderWithTooltip(g, 0, 0, partialTicks);
				*///?} else {
				/*screen.render(g, 0, 0, partialTicks);
				*///?}
			} else {
				//? if >=26.2 {
				minecraft.gui.hud.extractDeferredSubtitles();
				//?} else if >=26 {
				/*minecraft.gui.extractDeferredSubtitles();
				*///?} else if >=1.21.9 {
				/*minecraft.gui.renderDeferredSubtitles();
				*///?}
			}
			//? if >=1.21.6 {
			g.nextStratum();
			//?} else {
			/*g.flush();
			*///?}
			back = 1 - clamp(out - 1, 0, 1);
		} else if (fadeIn) {
			if (screen != null && in < 1) {
				//? if >=26.4 {
				screen.extractRenderStateWithTooltipAndSubtitles(g);
				//?} else if >=26 {
				/*screen.extractRenderStateWithTooltipAndSubtitles(g, mouseX, mouseY, partialTicks);
				*///?} else if >=1.21.9 {
				/*screen.renderWithTooltipAndSubtitles(g, mouseX, mouseY, partialTicks);
				*///?} else if >=1.21.6 {
				/*screen.renderWithTooltip(g, mouseX, mouseY, partialTicks);
				*///?} else {
				/*screen.render(g, mouseX, mouseY, partialTicks);
				*///?}
			} else {
				//? if >=26.2 {
				minecraft.gui.hud.extractDeferredSubtitles();
				//?} else if >=26 {
				/*minecraft.gui.extractDeferredSubtitles();
				*///?} else if >=1.21.9 {
				/*minecraft.gui.renderDeferredSubtitles();
				*///?}
			}
			//? if >=1.21.6 {
			g.nextStratum();
			//?} else {
			/*g.flush();
			*///?}
			back = clamp(in, 0.15f, 1f);
		} else {
			//? if >=26.2 {
			ARGB.setVector4fFromARGB32(minecraft.gameRenderer.gameRenderState().guiRenderState.clearColorOverride, Brand.BG);
			//?} else if >=26 {
			/*minecraft.gameRenderer.getGameRenderState().guiRenderState.clearColorOverride = Brand.BG;
			*///?} else if >=1.21.5 {
			/*com.mojang.blaze3d.systems.RenderSystem.getDevice().createCommandEncoder()
					.clearColorTexture(minecraft.getMainRenderTarget().getColorTexture(), Brand.BG);
			*///?} else {
			/*com.mojang.blaze3d.platform.GlStateManager._clearColor((Brand.BG >> 16 & 255) / 255f, (Brand.BG >> 8 & 255) / 255f, (Brand.BG & 255) / 255f, 1);
			com.mojang.blaze3d.platform.GlStateManager._clear(16384);
			*///?}
			back = 1;
		}
		Object saved = Gfx.save();
		Gfx.begin(g);
		try {
			LoadingScreen.draw(back, out < 1 ? 1 - clamp(out, 0, 1) : 0, currentProgress);
		} finally {
			Gfx.restore(saved);
		}
		//? if <26.4 {
		/*if (out >= 2) {
			com.swoopclient.mc.platform.Mc.clearOverlay();
		}
		*///?}
		//? if <1.21.9 {
		/*// Before 1.21.9 the drawing method also finishes the reload (later versions do it in tick).
		if (fadeOutStart == -1L && reload.isDone() && (!fadeIn || in >= 2.0F)) {
			try {
				reload.checkExceptions();
				onFinish.accept(java.util.Optional.empty());
			} catch (Throwable t) {
				onFinish.accept(java.util.Optional.of(t));
			}
			fadeOutStart = net.minecraft.Util.getMillis();
			Screen current = com.swoopclient.mc.platform.Mc.screen();
			if (current != null) {
				current.init(minecraft, g.guiWidth(), g.guiHeight());
			}
		}
		*///?}
		ci.cancel();
	}
	//?} else if <1.16 {
	/*// Before 1.16: the Mojang logo in one blit, fills with no matrix, no clear colour.
	@Redirect(method = "render", at = @At(value = "INVOKE", target = "Lnet/minecraft/client/gui/screens/LoadingOverlay;blit(IIIIII)V"))
	private void swoop$logo(LoadingOverlay self, int x, int y, int u, int v, int w, int h) {
		if (!LoadingScreen.enabled()) {
			self.blit(x, y, u, v, w, h);
		}
	}

	@Redirect(method = "render", at = @At(value = "INVOKE", target = "Lnet/minecraft/client/gui/screens/LoadingOverlay;fill(IIIII)V"))
	private void swoop$fill(int x1, int y1, int x2, int y2, int argb) {
		net.minecraft.client.gui.GuiComponent.fill(x1, y1, x2, y2, LoadingScreen.enabled() ? (argb & 0xFF000000) | (Brand.BG & 0xFFFFFF) : argb);
	}

	@Inject(method = "drawProgressBar", at = @At("HEAD"), cancellable = true)
	private void swoop$bar(CallbackInfo ci) {
		if (LoadingScreen.enabled()) {
			ci.cancel();
		}
	}

	@Inject(method = "render", at = @At("TAIL"))
	private void swoop$draw(int mouseX, int mouseY, float partialTicks, CallbackInfo ci) {
		if (!LoadingScreen.enabled()) {
			return;
		}
		long now = net.minecraft.Util.getMillis();
		float out = fadeOutStart > -1L ? (now - fadeOutStart) / 1000f : -1f;
		float in = fadeInStart > -1L ? (now - fadeInStart) / 500f : -1f;
		float back = out >= 1 ? 1 - clamp(out - 1, 0, 1) : fadeIn ? clamp(in, 0.15f, 1f) : 1;
		Object saved = Gfx.save();
		Gfx.begin(Gfx.GL);
		try {
			LoadingScreen.draw(back, out < 1 ? 1 - clamp(out, 0, 1) : 0, currentProgress);
		} finally {
			Gfx.restore(saved);
		}
	}
	*///?} else if <1.20 {
	/*@Redirect(method = "render", at = @At(value = "INVOKE", target = "Lnet/minecraft/client/gui/screens/LoadingOverlay;blit(Lcom/mojang/blaze3d/vertex/PoseStack;IIIIFFIIII)V"))
	private void swoop$logo(PoseStack g, int x, int y, int w, int h, float u, float v, int rw, int rh, int tw, int th) {
		if (!LoadingScreen.enabled()) {
			net.minecraft.client.gui.GuiComponent.blit(g, x, y, w, h, u, v, rw, rh, tw, th);
		}
	}

	@Redirect(method = "render", at = @At(value = "INVOKE", target = "Lnet/minecraft/client/gui/screens/LoadingOverlay;fill(Lcom/mojang/blaze3d/vertex/PoseStack;IIIII)V"))
	private void swoop$fill(PoseStack g, int x1, int y1, int x2, int y2, int argb) {
		net.minecraft.client.gui.GuiComponent.fill(g, x1, y1, x2, y2, LoadingScreen.enabled() ? (argb & 0xFF000000) | (Brand.BG & 0xFFFFFF) : argb);
	}

	//? if >=1.17 {
	@Redirect(method = "render", at = @At(value = "INVOKE", target = "Lcom/mojang/blaze3d/platform/GlStateManager;_clearColor(FFFF)V"))
	private void swoop$clear(float r, float gr, float b, float a) {
		if (LoadingScreen.enabled()) {
			com.mojang.blaze3d.platform.GlStateManager._clearColor((Brand.BG >> 16 & 255) / 255f, (Brand.BG >> 8 & 255) / 255f, (Brand.BG & 255) / 255f, 1);
		} else {
			com.mojang.blaze3d.platform.GlStateManager._clearColor(r, gr, b, a);
		}
	}
	//?}

	@Inject(method = "drawProgressBar", at = @At("HEAD"), cancellable = true)
	private void swoop$bar(CallbackInfo ci) {
		if (LoadingScreen.enabled()) {
			ci.cancel();
		}
	}

	@Inject(method = "render", at = @At("TAIL"))
	private void swoop$draw(PoseStack g, int mouseX, int mouseY, float partialTicks, CallbackInfo ci) {
		if (!LoadingScreen.enabled()) {
			return;
		}
		long now = net.minecraft.Util.getMillis();
		float out = fadeOutStart > -1L ? (now - fadeOutStart) / 1000f : -1f;
		float in = fadeInStart > -1L ? (now - fadeInStart) / 500f : -1f;
		float back = out >= 1 ? 1 - clamp(out - 1, 0, 1) : fadeIn ? clamp(in, 0.15f, 1f) : 1;
		Object saved = Gfx.save();
		Gfx.begin(g);
		try {
			LoadingScreen.draw(back, out < 1 ? 1 - clamp(out, 0, 1) : 0, currentProgress);
		} finally {
			Gfx.restore(saved);
		}
	}
	*///?} else {
	/*@Redirect(method = "render", at = @At(value = "INVOKE", target = "Lnet/minecraft/client/gui/GuiGraphics;blit(Lnet/minecraft/resources/ResourceLocation;IIIIFFIIII)V"))
	private void swoop$logo(GuiGraphics g, ResourceLocation id, int x, int y, int w, int h, float u, float v, int rw, int rh, int tw, int th) {
		if (!LoadingScreen.enabled()) {
			g.blit(id, x, y, w, h, u, v, rw, rh, tw, th);
		}
	}

	@Redirect(method = "render", at = @At(value = "INVOKE", target = "Lnet/minecraft/client/gui/GuiGraphics;fill(Lnet/minecraft/client/renderer/RenderType;IIIII)V"))
	private void swoop$fill(GuiGraphics g, RenderType type, int x1, int y1, int x2, int y2, int argb) {
		g.fill(type, x1, y1, x2, y2, LoadingScreen.enabled() ? (argb & 0xFF000000) | (Brand.BG & 0xFFFFFF) : argb);
	}

	@Redirect(method = "render", at = @At(value = "INVOKE", target = "Lcom/mojang/blaze3d/platform/GlStateManager;_clearColor(FFFF)V"))
	private void swoop$clear(float r, float gr, float b, float a) {
		if (LoadingScreen.enabled()) {
			com.mojang.blaze3d.platform.GlStateManager._clearColor((Brand.BG >> 16 & 255) / 255f, (Brand.BG >> 8 & 255) / 255f, (Brand.BG & 255) / 255f, 1);
		} else {
			com.mojang.blaze3d.platform.GlStateManager._clearColor(r, gr, b, a);
		}
	}

	@Inject(method = "drawProgressBar", at = @At("HEAD"), cancellable = true)
	private void swoop$bar(CallbackInfo ci) {
		if (LoadingScreen.enabled()) {
			ci.cancel();
		}
	}

	@Inject(method = "render", at = @At("TAIL"))
	private void swoop$draw(GuiGraphics g, int mouseX, int mouseY, float partialTicks, CallbackInfo ci) {
		if (!LoadingScreen.enabled()) {
			return;
		}
		long now = net.minecraft.Util.getMillis();
		float out = fadeOutStart > -1L ? (now - fadeOutStart) / 1000f : -1f;
		float in = fadeInStart > -1L ? (now - fadeInStart) / 500f : -1f;
		float back = out >= 1 ? 1 - clamp(out - 1, 0, 1) : fadeIn ? clamp(in, 0.15f, 1f) : 1;
		Object saved = Gfx.save();
		Gfx.begin(g);
		try {
			LoadingScreen.draw(back, out < 1 ? 1 - clamp(out, 0, 1) : 0, currentProgress);
		} finally {
			Gfx.restore(saved);
		}
	}
	*///?}

	private static float clamp(float v, float lo, float hi) {
		return Math.max(lo, Math.min(hi, v));
	}
}
