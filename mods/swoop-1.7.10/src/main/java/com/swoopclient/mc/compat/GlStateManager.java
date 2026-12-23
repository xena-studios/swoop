package com.swoopclient.mc.compat;

import org.lwjgl.opengl.GL11;
import org.lwjgl.opengl.GL12;
import org.lwjgl.opengl.GL14;

/**
 * 1.7.10 has no GlStateManager (1.8 added it); the 1.8.9 sources call it everywhere they draw.
 * On 1.7.10 those calls are pointed here (swoopReplace in build.gradle) and go straight to
 * OpenGL, which is what 1.7.10's own code does.
 */
public final class GlStateManager {
	private GlStateManager() {
	}

	public static void pushMatrix() { GL11.glPushMatrix(); }
	public static void popMatrix() { GL11.glPopMatrix(); }
	public static void matrixMode(int mode) { GL11.glMatrixMode(mode); }
	public static void loadIdentity() { GL11.glLoadIdentity(); }
	public static void ortho(double l, double r, double b, double t, double n, double f) { GL11.glOrtho(l, r, b, t, n, f); }
	public static void translate(float x, float y, float z) { GL11.glTranslatef(x, y, z); }
	public static void translate(double x, double y, double z) { GL11.glTranslated(x, y, z); }
	public static void scale(float x, float y, float z) { GL11.glScalef(x, y, z); }
	public static void scale(double x, double y, double z) { GL11.glScaled(x, y, z); }
	public static void rotate(float angle, float x, float y, float z) { GL11.glRotatef(angle, x, y, z); }

	public static void color(float r, float g, float b, float a) { GL11.glColor4f(r, g, b, a); }
	public static void color(float r, float g, float b) { GL11.glColor4f(r, g, b, 1.0F); }
	public static void clearColor(float r, float g, float b, float a) { GL11.glClearColor(r, g, b, a); }
	public static void colorMask(boolean r, boolean g, boolean b, boolean a) { GL11.glColorMask(r, g, b, a); }
	public static void depthMask(boolean on) { GL11.glDepthMask(on); }

	public static void enableBlend() { GL11.glEnable(GL11.GL_BLEND); }
	public static void disableBlend() { GL11.glDisable(GL11.GL_BLEND); }
	public static void blendFunc(int src, int dst) { GL11.glBlendFunc(src, dst); }
	public static void blendFuncSeparate(int src, int dst, int srcAlpha, int dstAlpha) { GL14.glBlendFuncSeparate(src, dst, srcAlpha, dstAlpha); }
	public static void enableAlphaTest() { GL11.glEnable(GL11.GL_ALPHA_TEST); }
	public static void disableAlphaTest() { GL11.glDisable(GL11.GL_ALPHA_TEST); }
	public static void alphaFunc(int func, float ref) { GL11.glAlphaFunc(func, ref); }
	public static void enableTexture() { GL11.glEnable(GL11.GL_TEXTURE_2D); }
	public static void disableTexture() { GL11.glDisable(GL11.GL_TEXTURE_2D); }
	public static void bindTexture(int id) { GL11.glBindTexture(GL11.GL_TEXTURE_2D, id); }
	public static void enableDepthTest() { GL11.glEnable(GL11.GL_DEPTH_TEST); }
	public static void disableDepthTest() { GL11.glDisable(GL11.GL_DEPTH_TEST); }
	public static void enableCull() { GL11.glEnable(GL11.GL_CULL_FACE); }
	public static void disableCull() { GL11.glDisable(GL11.GL_CULL_FACE); }
	public static void enableLighting() { GL11.glEnable(GL11.GL_LIGHTING); }
	public static void disableLighting() { GL11.glDisable(GL11.GL_LIGHTING); }
	public static void enableRescaleNormal() { GL11.glEnable(GL12.GL_RESCALE_NORMAL); }
	public static void disableRescaleNormal() { GL11.glDisable(GL12.GL_RESCALE_NORMAL); }
	public static void enableFog() { GL11.glEnable(GL11.GL_FOG); }
	public static void disableFog() { GL11.glDisable(GL11.GL_FOG); }
	public static void fogMode(int mode) { GL11.glFogi(GL11.GL_FOG_MODE, mode); }
	public static void fogStart(float v) { GL11.glFogf(GL11.GL_FOG_START, v); }
	public static void fogEnd(float v) { GL11.glFogf(GL11.GL_FOG_END, v); }
	public static void fogDensity(float v) { GL11.glFogf(GL11.GL_FOG_DENSITY, v); }
	public static void callList(int list) { GL11.glCallList(list); }
}
