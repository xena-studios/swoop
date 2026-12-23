package com.swoopclient.mc.mixin;

import com.swoopclient.mc.debug.BetterF3;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.ModifyArg;
//? if <1.15 {
/*import com.swoopclient.mc.platform.Gfx;
import com.swoopclient.mc.platform.Mc;
import org.spongepowered.asm.mixin.Shadow;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;
import java.util.List;
*///?} else if <1.20 {
/*import com.mojang.blaze3d.vertex.PoseStack;
import com.swoopclient.mc.platform.Gfx;
import com.swoopclient.mc.platform.Mc;
import org.spongepowered.asm.mixin.Shadow;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;
import java.util.List;
*///?} else if <26.4 {
/*import com.swoopclient.mc.platform.Gfx;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;
import java.util.List;
*///?}
//? if >=26.4 {
import com.swoopclient.mc.debug.KeptDebugGroups;
import com.swoopclient.mc.platform.Gfx;
import net.minecraft.client.gui.Font;
import net.minecraft.client.gui.GuiGraphicsExtractor;
import net.minecraft.client.gui.components.debug.DebugColumn;
import net.minecraft.client.gui.components.debug.DebugGroupContents;
import net.minecraft.client.renderer.Rect2i;
import net.minecraft.network.chat.Component;
import net.minecraft.network.chat.FormattedText;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.Redirect;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfoReturnable;
//?} else if >=26 {
/*import net.minecraft.client.gui.GuiGraphicsExtractor;
*///?} else if <26 && >=1.20 {
/*import net.minecraft.client.gui.GuiGraphics;
*///?}

/** Better F3 (see {@link BetterF3}): vanilla's debug lines in Swoop's look. */
//? if >=26.4 {
@Mixin(net.minecraft.client.gui.components.debug.DebugGroupContents.class)
//?} else {
/*@Mixin(net.minecraft.client.gui.components.DebugScreenOverlay.class)
*///?}
public abstract class BetterF3Mixin {
	//? if >=26.4 {
	private static final String FILL = "Lnet/minecraft/client/gui/GuiGraphicsExtractor;fill(IIIII)V";
	private static final String TEXT = "Lnet/minecraft/client/gui/GuiGraphicsExtractor;text(Lnet/minecraft/client/gui/Font;Ljava/lang/String;IIIZ)V";
	private static final String VALUE = "Lnet/minecraft/client/gui/GuiGraphicsExtractor;text(Lnet/minecraft/client/gui/Font;Lnet/minecraft/network/chat/Component;IIIZ)V";

	@ModifyArg(method = "extract", at = @At(value = "INVOKE", target = FILL, ordinal = 0), index = 4)
	private int swoop$titleBg(int c) {
		return BetterF3.titleBackground(c);
	}

	@ModifyArg(method = "extract", at = @At(value = "INVOKE", target = FILL, ordinal = 1), index = 4)
	private int swoop$body(int c) {
		return BetterF3.body(c);
	}

	@ModifyArg(method = "extract", at = @At(value = "INVOKE", target = VALUE, ordinal = 0), index = 4)
	private int swoop$title(int c) {
		return BetterF3.title(c);
	}

	@ModifyArg(method = "extract", at = @At(value = "INVOKE", target = TEXT, ordinal = 0), index = 4)
	private int swoop$name(int c) {
		return BetterF3.name(c);
	}

	@ModifyArg(method = "extract", at = @At(value = "INVOKE", target = VALUE, ordinal = 1), index = 4)
	private int swoop$value(int c) {
		return BetterF3.value(c);
	}

	@ModifyArg(method = "extract", at = @At(value = "INVOKE", target = TEXT, ordinal = 1), index = 4)
	private int swoop$line(int c) {
		return BetterF3.value(c);
	}

	// Most lines say the same from frame to frame: keep their layout (Gfx.debugText).
	@Redirect(method = "extract", at = @At(value = "INVOKE", target = TEXT), require = 0)
	private void swoop$keepText(GuiGraphicsExtractor g, Font font, String s, int x, int y, int color, boolean shadow) {
		if (!BetterF3.active() || !Gfx.debugText(g, font, s, x, y, color, shadow)) {
			g.text(font, s, x, y, color, shadow);
		}
	}

	@Redirect(method = "extract", at = @At(value = "INVOKE", target = VALUE), require = 0)
	private void swoop$keepValue(GuiGraphicsExtractor g, Font font, Component s, int x, int y, int color, boolean shadow) {
		if (!BetterF3.active() || !Gfx.debugText(g, font, s, x, y, color, shadow)) {
			g.text(font, s, x, y, color, shadow);
		}
	}

	// A group that says the same is handed over as it was (KeptDebugGroups).
	@Inject(method = "extract", at = @At("HEAD"), cancellable = true, require = 0)
	private void swoop$kept(GuiGraphicsExtractor g, int top, Font font, DebugColumn.Side side, int width, CallbackInfoReturnable<Rect2i> cir) {
		if (BetterF3.active()) {
			Rect2i r = KeptDebugGroups.draw((DebugGroupContents) (Object) this, g, top, side, width);
			if (r != null) {
				cir.setReturnValue(r);
			}
		}
	}

	@Redirect(method = "extract", at = @At(value = "INVOKE", target = FILL), require = 0)
	private void swoop$keepFill(GuiGraphicsExtractor g, int x0, int y0, int x1, int y1, int color) {
		if (!Gfx.debugFill(g, x0, y0, x1, y1, color)) {
			g.fill(x0, y0, x1, y1, color);
		}
	}

	@Inject(method = "extract", at = @At("RETURN"), require = 0)
	private void swoop$drawn(GuiGraphicsExtractor g, int top, Font font, DebugColumn.Side side, int width, CallbackInfoReturnable<Rect2i> cir) {
		if (BetterF3.active()) {
			KeptDebugGroups.drawn((DebugGroupContents) (Object) this, g, top, side, width, cir.getReturnValue());
		}
	}

	@Redirect(method = "extract", at = @At(value = "INVOKE", target = "Lnet/minecraft/client/gui/Font;width(Lnet/minecraft/network/chat/FormattedText;)I"), require = 0)
	private int swoop$keepWidth(Font font, FormattedText s) {
		return BetterF3.active() ? Gfx.debugWidth(font, s) : font.width(s);
	}

	@Redirect(method = "extract", at = @At(value = "INVOKE", target = "Lnet/minecraft/client/gui/Font;width(Ljava/lang/String;)I"), require = 0)
	private int swoop$keepLineWidth(Font font, String s) {
		return BetterF3.active() ? Gfx.debugWidth(font, s) : font.width(s);
	}
	//?} else if >=26 {
	/*@Inject(method = "extractLines", at = @At("HEAD"), cancellable = true)
	//? if >=26.3 {
	private void swoop$lines(GuiGraphicsExtractor g, List<String> lines, boolean left, int screenWidth, CallbackInfo ci) {
	//?} else {
	/^private void swoop$lines(GuiGraphicsExtractor g, List<String> lines, boolean left, CallbackInfo ci) {
		int screenWidth = g.guiWidth();
	^///?}
		if (!BetterF3.active()) {
			return;
		}
		Object saved = Gfx.save();
		Gfx.begin(g);
		try {
			BetterF3.drawLines(lines, left, screenWidth);
		} finally {
			Gfx.restore(saved);
		}
		ci.cancel();
	}
	*///?} else if <1.20 {
	/*@Shadow
	protected abstract List<String> getGameInformation();

	@Shadow
	protected abstract List<String> getSystemInformation();

	// Before 1.20 vanilla builds and draws each side in one method: build the same lines
	// (the left side's last three are vanilla's own, unchanged since 1.14) and draw them as panels.
	//? if <1.16 {
	/^@Inject(method = "drawGameInformation", at = @At("HEAD"), cancellable = true)
	private void swoop$left(CallbackInfo ci) {
		Object g = Gfx.GL;
	^///?} else {
	@Inject(method = "drawGameInformation", at = @At("HEAD"), cancellable = true)
	private void swoop$left(PoseStack g, CallbackInfo ci) {
	//?}
		if (!BetterF3.active()) {
			return;
		}
		List<String> lines = getGameInformation();
		lines.add("");
		net.minecraft.client.Minecraft mc = Mc.client();
		lines.add("Debug: Pie [shift]: " + (mc.options.renderDebugCharts ? "visible" : "hidden")
				+ (mc.getSingleplayerServer() != null ? " FPS + TPS" : " FPS")
				+ " [alt]: " + (mc.options.renderFpsChart ? "visible" : "hidden"));
		lines.add("For help: press F3 + Q");
		swoop$draw(g, lines, true);
		ci.cancel();
	}

	//? if <1.16 {
	/^@Inject(method = "drawSystemInformation", at = @At("HEAD"), cancellable = true)
	private void swoop$right(CallbackInfo ci) {
		Object g = Gfx.GL;
	^///?} else {
	@Inject(method = "drawSystemInformation", at = @At("HEAD"), cancellable = true)
	private void swoop$right(PoseStack g, CallbackInfo ci) {
	//?}
		if (!BetterF3.active()) {
			return;
		}
		swoop$draw(g, getSystemInformation(), false);
		ci.cancel();
	}

	private static void swoop$draw(Object g, List<String> lines, boolean left) {
		Object saved = Gfx.save();
		Gfx.restore(g);
		try {
			BetterF3.drawLines(lines, left, Mc.guiWidth());
		} finally {
			Gfx.restore(saved);
		}
	}
	*///?} else {
	/*@Inject(method = "renderLines", at = @At("HEAD"), cancellable = true)
	private void swoop$lines(GuiGraphics g, List<String> lines, boolean left, CallbackInfo ci) {
		if (!BetterF3.active()) {
			return;
		}
		Object saved = Gfx.save();
		Gfx.begin(g);
		try {
			BetterF3.drawLines(lines, left, g.guiWidth());
		} finally {
			Gfx.restore(saved);
		}
		ci.cancel();
	}
	*///?}
}
