package com.swoopclient.mc.perf;

import net.minecraft.client.Minecraft;
import net.minecraft.client.gui.screens.Screen;
import net.minecraft.world.entity.Entity;
import net.minecraft.world.phys.Vec3;

/**
 * The few game calls the performance modules need whose names or shapes differ between Minecraft
 * versions.
 */
public final class PerfMc {
	private PerfMc() {
	}

	/** Where the camera is (eye position, third person included). */
	public static Vec3 cameraPosition(Minecraft client) {
		//? if >=26.2 {
		return client.gameRenderer.mainCamera().position();
		//?} else if >=1.21.11 {
		/*return client.gameRenderer.getMainCamera().position();
		*///?} else {
		/*return client.gameRenderer.getMainCamera().getPosition();
		*///?}
	}

	/** Whether the game culls this entity against the view at all (false for the ender dragon and the like). */
	public static boolean affectedByCulling(Minecraft client, Entity e) {
		//? if >=1.21.2 {
		Object renderer = client.getEntityRenderDispatcher().getRenderer(e);
		return !(renderer instanceof com.swoopclient.mc.perf.mixin.EntityRendererInvoker)
				|| ((com.swoopclient.mc.perf.mixin.EntityRendererInvoker) renderer).swoopPerf$affectedByCulling(e);
		//?} else {
		/*return !e.noCulling;
		*///?}
	}

	/** Whether the entity glows (its outline shows through walls). */
	public static boolean glowing(Entity e) {
		//? if >=1.17 {
		return e.isCurrentlyGlowing();
		//?} else {
		/*return e.isGlowing();
		*///?}
	}

	/** The world's lowest 16-block section (0 before 1.17). */
	public static int minSection(net.minecraft.world.level.Level level) {
		//? if >=1.21.2 {
		return level.getMinSectionY();
		//?} else if >=1.17 {
		/*return level.getMinSection();
		*///?} else {
		/*return 0;
		*///?}
	}

	/** The screen showing now. */
	public static Screen screen(Minecraft client) {
		//? if >=26.2 {
		return client.gui.screen();
		//?} else {
		/*return client.screen;
		*///?}
	}

	public static void setScreen(Minecraft client, Screen screen) {
		//? if >=26.2 {
		client.gui.setScreen(screen);
		//?} else {
		/*client.setScreen(screen);
		*///?}
	}

	/** True while the loading overlay (resource reload) covers the screen. */
	public static boolean loading(Minecraft client) {
		//? if >=26.2 {
		return client.gui.overlay() != null;
		//?} else {
		/*return client.getOverlay() != null;
		*///?}
	}

	/** Plain text as a chat component. */
	public static net.minecraft.network.chat.Component text(String s) {
		//? if >=1.19 {
		return net.minecraft.network.chat.Component.literal(s);
		//?} else {
		/*return new net.minecraft.network.chat.TextComponent(s);
		*///?}
	}
}
