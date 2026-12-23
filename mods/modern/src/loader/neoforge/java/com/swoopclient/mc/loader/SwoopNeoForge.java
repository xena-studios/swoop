package com.swoopclient.mc.loader;

import com.swoopclient.mc.SwoopMod;
import com.swoopclient.mc.hud.Hud;
import com.swoopclient.mc.platform.Gfx;
import com.swoopclient.mc.platform.Mc;
import net.neoforged.api.distmarker.Dist;
import net.neoforged.bus.api.IEventBus;
import net.neoforged.fml.common.Mod;
//? if >=26.4 {
import net.neoforged.neoforge.client.event.RegisterHudLayersEvent;
//?} else if >=1.20.5 {
/*import net.neoforged.neoforge.client.event.RegisterGuiLayersEvent;
*///?} else {
/*import net.neoforged.neoforge.client.event.RegisterGuiOverlaysEvent;
*///?}

/** NeoForge entrypoint for the full Swoop mod; the HUD is a layer above all of the game's. */
//? if >=1.20.5 {
@Mod(value = "swoop", dist = Dist.CLIENT)
//?} else {
/*@Mod("swoop")
*///?}
public final class SwoopNeoForge {
	//? if >=1.20.5 {
	public SwoopNeoForge(IEventBus bus) {
	//?} else {
	/*public SwoopNeoForge(IEventBus bus, Dist dist) {
		if (dist != Dist.CLIENT) {
			return;
		}
	*///?}
		SwoopMod.init();
		//? if >=26.4 {
		bus.addListener(RegisterHudLayersEvent.class, event -> event.registerAboveAll(Mc.id("hud"), graphics -> hud(graphics)));
		//?} else if >=1.20.5 {
		/*bus.addListener(RegisterGuiLayersEvent.class, event -> event.registerAboveAll(Mc.id("hud"), (graphics, delta) -> hud(graphics)));
		*///?} else {
		/*bus.addListener(RegisterGuiOverlaysEvent.class, event -> event.registerAboveAll(Mc.id("hud"),
				(gui, graphics, partialTick, width, height) -> hud(graphics)));
		*///?}
	}

	//? if >=26 {
	private static void hud(net.minecraft.client.gui.GuiGraphicsExtractor graphics) {
	//?} else {
	/*private static void hud(net.minecraft.client.gui.GuiGraphics graphics) {
	*///?}
		Gfx.begin(graphics);
		try {
			Hud.render();
		} finally {
			Gfx.end();
		}
	}
}
