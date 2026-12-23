package com.swoopclient.mc.gui;

import com.mojang.blaze3d.platform.GLX;
import com.mojang.blaze3d.platform.GlStateManager;
import com.swoopclient.common.motion.Ease;
import com.swoopclient.common.motion.Motion;
import net.minecraft.client.MinecraftClient;
import net.minecraft.client.gl.Framebuffer;
import net.minecraft.client.gui.screen.ChatScreen;
import net.minecraft.client.gui.screen.Screen;
import net.minecraft.client.gui.screen.ingame.HandledScreen;
//? if >=1.8 {
import net.minecraft.client.render.BufferBuilder;
//?}
//? if >=1.8 {
import net.minecraft.client.render.Tessellator;
//?}
//? if >=1.8 {
import net.minecraft.client.render.VertexFormats;
//?}
import net.minecraft.client.util.Window;
import org.lwjgl.opengl.GL11;

/**
 * Hands one menu over to the next. When the screen changes, the last frame of the old menu is
 * kept in a texture and drawn over the new one, fading out while it slides a few pixels the way
 * you're going (left going deeper, right coming back). Each Swoop screen then plays its own
 * short entrance underneath.
 * <p>
 * Swoop theme only: Classic keeps vanilla's instant cuts. Gameplay screens (chat, inventories,
 * containers) also cut instantly, since they're opened by key presses many times a minute.
 * Changing screens mid-transition starts from whatever is on screen, so it never jumps.
 */
public final class ScreenTransition {
	private static final int SLIDE = 14;
	/** Recently shown screens, by identity: opening one of these again means going back. */
	private static final int[] RECENT = new int[8];
	private static int recentNext;

	private static Framebuffer snapshot;
	private static long start;
	private static int duration;
	/** -1 slides the old screen left (going forward), +1 right (going back), 0 just fades. */
	private static int direction;
	private static boolean active;
	private static boolean inFrame;
	private static int frames;
	private static boolean backHint;

	private ScreenTransition() {
	}

	/** Say the next screen change is a step back (Done, Back, Escape). */
	public static void markBack() {
		backHint = true;
	}

	/** True while the old screen is still fading out. */
	public static boolean running() {
		return active;
	}

	/** Called as {@code setScreen} starts, before the new screen replaces {@code from}. */
	public static void onSetScreen(MinecraftClient client, Screen from, Screen to) {
		// Back: told so, returning to a screen shown before, or heading home.
		boolean back = backHint || (to != null && seen(to)) || (to != null && Theme.isTitleScreen(to))
				|| (to == null && client.world == null);
		backHint = false;
		remember(from);
		if (!eligible(client, from, to)) {
			return;
		}
		if (!capture(client)) {
			return;
		}
		boolean intoGame = to == null && client.world != null;
		boolean fromGame = from == null && client.world != null;
		direction = intoGame || fromGame ? 0 : back ? 1 : -1;
		duration = intoGame || fromGame ? Motion.SMALL : Motion.SCREEN;
		start = Motion.nanos();
		active = true;
	}

	private static boolean eligible(MinecraftClient client, Screen from, Screen to) {
		if (Motion.reduced() || !Theme.swoop() || inFrame || frames < 3 || from == to) {
			return false;
		}
		if (from == null && to == null) {
			return false;
		}
		return !gameplay(from) && !gameplay(to);
	}

	private static boolean gameplay(Screen s) {
		return s instanceof ChatScreen || s instanceof HandledScreen;
	}

	/** Copy the frame on screen now (the old menu) into the snapshot texture. */
	private static boolean capture(MinecraftClient client) {
		try {
			if (!GLX.supportsFbo()) {
				return false;
			}
			Framebuffer main = client.getFramebuffer();
			if (main == null || main.fbo < 0) {
				return false;
			}
			int w = main.viewportWidth;
			int h = main.viewportHeight;
			if (snapshot == null) {
				snapshot = new Framebuffer(w, h, false);
				snapshot.setTexFilter(GL11.GL_LINEAR);
			} else if (snapshot.viewportWidth != w || snapshot.viewportHeight != h) {
				snapshot.resize(w, h);
				snapshot.setTexFilter(GL11.GL_LINEAR);
			}
			// Opaque alpha: the copy below writes colour only.
			snapshot.setClearColor(0, 0, 0, 1);
			snapshot.clear();
			snapshot.bind(true);
			//? if <1.8 {
			/*main.draw(w, h);
			*///?} else {
			main.drawInternal(w, h, true);
			//?}
			snapshot.unbind();
			GlStateManager.enableBlend();
			GlStateManager.colorMask(true, true, true, true);
			return true;
		} catch (Throwable t) {
			// A missing or odd framebuffer only costs the animation.
			active = false;
			return false;
		}
	}

	/** Start of each frame. */
	public static void frameStart() {
		inFrame = true;
		if (frames < 1000) {
			frames++;
		}
	}

	/** End of each frame, after the screen (or the game) has drawn: draw the old screen on top. */
	public static void frameEnd(MinecraftClient client) {
		inFrame = false;
		drawOldScreen(client);
	}

	private static void drawOldScreen(MinecraftClient client) {
		if (!active) {
			return;
		}
		float t = Motion.millisSince(start) / duration;
		if (t >= 1 || Motion.reduced() || snapshot == null) {
			active = false;
			return;
		}
		float gone = Ease.out(t);
		Window window = com.swoopclient.mc.core.Mc.window(client);
		int sw = window.getWidth();
		int sh = window.getHeight();
		client.gameRenderer.setupHudMatrixMode();
		GlStateManager.disableDepthTest();
		GlStateManager.disableAlphaTest();
		GlStateManager.enableBlend();
		GlStateManager.blendFuncSeparate(GL11.GL_SRC_ALPHA, GL11.GL_ONE_MINUS_SRC_ALPHA, GL11.GL_ONE, GL11.GL_ZERO);
		GlStateManager.enableTexture();
		GlStateManager.color(1, 1, 1, 1 - gone);
		snapshot.beginRead();
		float dx = direction * SLIDE * gone;
		double u = snapshot.viewportWidth / (double) snapshot.textureWidth;
		double v = snapshot.viewportHeight / (double) snapshot.textureHeight;
		//? if <1.8 {
		/*GL11.glBegin(GL11.GL_QUADS);
		GL11.glTexCoord2d(0, 0);
		GL11.glVertex3d(dx, sh, 0);
		GL11.glTexCoord2d(u, 0);
		GL11.glVertex3d(dx + sw, sh, 0);
		GL11.glTexCoord2d(u, v);
		GL11.glVertex3d(dx + sw, 0, 0);
		GL11.glTexCoord2d(0, v);
		GL11.glVertex3d(dx, 0, 0);
		GL11.glEnd();
		*///?} else {
		Tessellator tess = Tessellator.getInstance();
		BufferBuilder b = tess.getBuffer();
		b.begin(GL11.GL_QUADS, VertexFormats.POSITION_TEXTURE);
		b.vertex(dx, sh, 0).texture(0, 0).next();
		b.vertex(dx + sw, sh, 0).texture(u, 0).next();
		b.vertex(dx + sw, 0, 0).texture(u, v).next();
		b.vertex(dx, 0, 0).texture(0, v).next();
		tess.draw();
		//?}
		snapshot.endRead();
		GlStateManager.color(1, 1, 1, 1);
		GlStateManager.enableAlphaTest();
		GlStateManager.enableDepthTest();
	}

	private static void remember(Screen s) {
		if (s == null) {
			return;
		}
		RECENT[recentNext] = System.identityHashCode(s);
		recentNext = (recentNext + 1) % RECENT.length;
	}

	private static boolean seen(Screen s) {
		int id = System.identityHashCode(s);
		for (int r : RECENT) {
			if (r == id) {
				return true;
			}
		}
		return false;
	}
}
