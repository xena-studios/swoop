package com.swoopclient.mc.loader.forge;

import com.swoopclient.mc.SwoopMod;
import com.swoopclient.mc.core.loader.forge.SwoopCoreForge;
import net.minecraftforge.api.distmarker.Dist;
import net.minecraftforge.fml.common.Mod;
import net.minecraftforge.fml.loading.FMLEnvironment;
//? if >=1.20.6 {
//?} else {
/*import com.swoopclient.mc.debug.BetterF3;
import com.swoopclient.mc.hud.Hud;
import com.swoopclient.mc.platform.Gfx;
import com.swoopclient.mc.platform.Mc;
import net.minecraftforge.common.MinecraftForge;
import net.minecraftforge.eventbus.api.EventPriority;
import java.util.List;
*///?}
//? if >=1.20.6 {
//?} else if >=1.19 {
/*import net.minecraftforge.client.event.CustomizeGuiOverlayEvent;
import net.minecraftforge.client.event.RenderGuiEvent;
*///?} else {
/*import net.minecraftforge.client.event.RenderGameOverlayEvent;
*///?}

/**
 * Forge entrypoint for the full Swoop mod.
 *
 * <p>From 1.14 to 1.20.4 Forge draws the HUD itself (its own Gui) instead of vanilla's: Swoop's
 * HUD draws from Forge's post-overlay event, after everything else. Forge also draws F3's text
 * itself from its debug-text event there: with Better F3 on, Swoop takes what's left in those
 * lists last (after other mods add theirs) and draws it as panels, so mods' F3 lines (Embeddium's
 * renderer lines) sit under Swoop's panels instead of over them. From 1.20.6 Forge draws through
 * vanilla's Gui again: the HUD and Better F3 use the same mixins as Fabric.
 */
@Mod("swoop")
public final class SwoopForge {
	//? if >=26.4 {
	public SwoopForge(net.minecraftforge.fml.javafmlmod.FMLJavaModLoadingContext ctx) {
		SwoopCoreForge.clientOnly(ctx);
	//?} else {
	/*public SwoopForge() {
		SwoopCoreForge.clientOnly(net.minecraftforge.fml.ModLoadingContext.get());
	*///?}
		if (FMLEnvironment.dist != Dist.CLIENT) {
			return;
		}
		SwoopMod.init();
		//? if >=1.20.6 {
		//?} else if >=1.20 {
		/*MinecraftForge.EVENT_BUS.addListener(EventPriority.LOWEST, (CustomizeGuiOverlayEvent.DebugText event) ->
				debugText(event.getGuiGraphics(), event.getLeft(), event.getRight()));
		MinecraftForge.EVENT_BUS.addListener((RenderGuiEvent.Post event) -> hud(event.getGuiGraphics()));
		*///?} else if >=1.19 {
		/*MinecraftForge.EVENT_BUS.addListener(EventPriority.LOWEST, (CustomizeGuiOverlayEvent.DebugText event) ->
				debugText(event.getPoseStack(), event.getLeft(), event.getRight()));
		MinecraftForge.EVENT_BUS.addListener((RenderGuiEvent.Post event) -> hud(event.getPoseStack()));
		*///?} else if >=1.16 {
		/*MinecraftForge.EVENT_BUS.addListener(EventPriority.LOWEST, (RenderGameOverlayEvent.Text event) ->
				debugText(event.getMatrixStack(), event.getLeft(), event.getRight()));
		MinecraftForge.EVENT_BUS.addListener((RenderGameOverlayEvent.Post event) -> {
			if (event.getType() == RenderGameOverlayEvent.ElementType.ALL) {
				hud(event.getMatrixStack());
			}
		});
		*///?} else {
		/*MinecraftForge.EVENT_BUS.addListener(EventPriority.LOWEST, (RenderGameOverlayEvent.Text event) ->
				debugText(Gfx.GL, event.getLeft(), event.getRight()));
		MinecraftForge.EVENT_BUS.addListener((RenderGameOverlayEvent.Post event) -> {
			if (event.getType() == RenderGameOverlayEvent.ElementType.ALL) {
				hud(Gfx.GL);
			}
		});
		*///?}
	}

	//? if <1.20.6 {
	/*// Draws Swoop's HUD with the graphics Forge's overlay event hands over.
	//? if >=1.20 {
	private static void hud(net.minecraft.client.gui.GuiGraphics g) {
	//?} else if >=1.16 {
	/^private static void hud(com.mojang.blaze3d.vertex.PoseStack g) {
	^///?} else {
	/^private static void hud(Object g) {
	^///?}
		Gfx.begin(g);
		try {
			Hud.render();
		} finally {
			Gfx.end();
		}
	}

	private static void debugText(Object g, List<String> left, List<String> right) {
		if (!BetterF3.active() || (left.isEmpty() && right.isEmpty())) {
			return;
		}
		Object saved = Gfx.save();
		Gfx.restore(g);
		try {
			int w = Mc.guiWidth();
			BetterF3.drawExtra(left, true, w);
			BetterF3.drawExtra(right, false, w);
		} finally {
			Gfx.restore(saved);
		}
		left.clear();
		right.clear();
	}
	*///?}
}
