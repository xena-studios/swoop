package com.swoopclient.mc.waypoints;

import com.mojang.blaze3d.platform.GlStateManager;
import com.swoopclient.common.Brand;
import com.swoopclient.common.hud.TextSlot;
import com.swoopclient.common.waypoints.Waypoint;
import com.swoopclient.common.waypoints.WaypointFade;
import net.minecraft.client.MinecraftClient;
import net.minecraft.client.font.TextRenderer;
import net.minecraft.client.render.BufferBuilder;
import net.minecraft.client.render.Tessellator;
import net.minecraft.client.render.VertexFormats;
import net.minecraft.client.render.entity.EntityRenderDispatcher;
import org.lwjgl.opengl.GL11;

import java.util.List;

/**
 * Draws waypoints into the world: a soft vertical beam and a label that faces the camera and
 * keeps the same size on screen at any distance. Called after the world is drawn and the depth
 * buffer is cleared, so waypoints show through terrain (they're the player's own markers, and
 * servers can turn the module off).
 */
public final class WaypointRenderer {
	private WaypointRenderer() {
	}

	private static final double BEAM_HALF_WIDTH = 0.22;
	private static final double BEAM_HEIGHT = 256;

	public static void render(MinecraftClient client, float tickDelta) {
		if (client.world == null || client.player == null || client.options.hudHidden) {
			return;
		}
		List<Waypoint> list = Waypoints.shown(client);
		if (list.isEmpty()) {
			return;
		}
		//? if <1.8 {
		/*EntityRenderDispatcher camera = EntityRenderDispatcher.INSTANCE;
		*///?} else {
		EntityRenderDispatcher camera = client.getEntityRenderManager();
		//?}
		double cx = camera.cameraX;
		double cy = camera.cameraY;
		double cz = camera.cameraZ;
		// Stay inside the far clip plane: anything further is drawn on the line to it, scaled.
		double maxDist = Math.max(32, client.options.viewDistance * 16 * 0.85);
		boolean frontView = client.options.perspective == 2;

		GlStateManager.disableFog(); // the game has it off here already, and leaves it off
		GlStateManager.disableLighting();
		GlStateManager.enableBlend();
		GlStateManager.blendFuncSeparate(GL11.GL_SRC_ALPHA, GL11.GL_ONE_MINUS_SRC_ALPHA, GL11.GL_ONE, GL11.GL_ZERO);
		GlStateManager.disableCull();
		GlStateManager.depthMask(false);
		GlStateManager.disableDepthTest();
		GlStateManager.disableAlphaTest();

		if (distances.length < list.size()) {
			int n = distances.length;
			distances = java.util.Arrays.copyOf(distances, list.size());
			for (int i = n; i < distances.length; i++) {
				distances[i] = new TextSlot();
			}
		}
		//? if <1.8 {
		/*double eyeY = cy; // 1.7's camera is at the eyes already
		*///?} else {
		double eyeY = cy + client.player.getEyeHeight();
		//?}
		if (Waypoints.beams()) {
			// Every beam in one draw, under the labels.
			GlStateManager.disableTexture();
			Tessellator tess = Tessellator.getInstance();
			BufferBuilder buf = tess.getBuffer();
			buf.begin(GL11.GL_QUADS, VertexFormats.POSITION_COLOR);
			for (int i = 0; i < list.size(); i++) {
				Waypoint w = list.get(i);
				double d = w.distanceTo(cx, eyeY, cz);
				double k = WaypointFade.clampFactor(d, maxDist);
				beam(buf, (w.x() + 0.5 - cx) * k, (w.y() - cy) * k, (w.z() + 0.5 - cz) * k, d, k, w.color(), WaypointFade.beamAlpha(d));
			}
			tess.draw();
			GlStateManager.enableTexture();
		}
		for (int i = 0; i < list.size(); i++) {
			Waypoint w = list.get(i);
			double d = w.distanceTo(cx, eyeY, cz);
			double k = WaypointFade.clampFactor(d, maxDist);
			double rx = (w.x() + 0.5 - cx) * k;
			double ry = (w.y() - cy) * k;
			double rz = (w.z() + 0.5 - cz) * k;
			label(client.textRenderer, camera, frontView, w, d, rx, ry + 1.6 * k, rz, k, distances[i]);
		}

		GlStateManager.enableAlphaTest();
		GlStateManager.enableDepthTest();
		GlStateManager.depthMask(true);
		GlStateManager.enableCull();
		GlStateManager.disableBlend();
		GlStateManager.enableTexture();
		GlStateManager.color(1, 1, 1, 1);
	}

	/**
	 * A four-sided column, brightest at the waypoint and fading up and down. Widens with
	 * distance so it stays a few pixels wide; {@code k} is the clip-plane scale.
	 */
	private static void beam(BufferBuilder buf, double x, double y, double z, double d, double k, int rgb, float alpha) {
		if (alpha <= 0.01f) {
			return;
		}
		float r = (rgb >> 16 & 255) / 255f;
		float g = (rgb >> 8 & 255) / 255f;
		float b = (rgb & 255) / 255f;
		double h = BEAM_HEIGHT * k;
		double base = y - 64 * k; // reaches into the ground a bit so it reads as rooted

		double w = Math.max(BEAM_HALF_WIDTH, d * 0.0025) * k;
		side(buf, x - w, z - w, x + w, z - w, base, y, h, r, g, b, alpha);
		side(buf, x + w, z - w, x + w, z + w, base, y, h, r, g, b, alpha);
		side(buf, x + w, z + w, x - w, z + w, base, y, h, r, g, b, alpha);
		side(buf, x - w, z + w, x - w, z - w, base, y, h, r, g, b, alpha);
	}

	/** One side of the beam, from (x0, z0) to (x1, z1). */
	private static void side(BufferBuilder buf, double x0, double z0, double x1, double z1, double base, double y, double h,
			float r, float g, float b, float alpha) {
		// Lower half: fades in from the bottom to the waypoint.
		buf.vertex(x0, base, z0).color(r, g, b, 0f).next();
		buf.vertex(x1, base, z1).color(r, g, b, 0f).next();
		buf.vertex(x1, y, z1).color(r, g, b, alpha).next();
		buf.vertex(x0, y, z0).color(r, g, b, alpha).next();
		// Upper half: fades out towards the sky.
		buf.vertex(x0, y, z0).color(r, g, b, alpha).next();
		buf.vertex(x1, y, z1).color(r, g, b, alpha).next();
		buf.vertex(x1, y + h, z1).color(r, g, b, 0f).next();
		buf.vertex(x0, y + h, z0).color(r, g, b, 0f).next();
	}

	/** Distance text per waypoint drawn (by its place in the list), kept between frames. */
	private static TextSlot[] distances = new TextSlot[0];

	/** Name and distance on a dark plate with a coloured edge, facing the camera. */
	private static void label(TextRenderer text, EntityRenderDispatcher camera, boolean frontView, Waypoint w,
			double d, double x, double y, double z, double k, TextSlot distance) {
		String name = w.name();
		String dist = null;
		if (Waypoints.showDistance()) {
			// The label shows whole metres, or tenths of a km: rebuilt only when that changes.
			if (distance.changed(d < 1000 ? Math.round(d) : -1 - Math.round(d / 100))) {
				distance.set(WaypointFade.distanceLabel(d));
			}
			dist = distance.get();
		}
		float alpha = WaypointFade.labelAlpha(d);
		float scale = (float) (WaypointFade.labelScale(d) * k);

		GlStateManager.pushMatrix();
		GlStateManager.translate(x, y, z);
		GlStateManager.rotate(-camera.yaw, 0, 1, 0);
		GlStateManager.rotate((frontView ? -1 : 1) * camera.pitch, 1, 0, 0);
		GlStateManager.scale(-scale, -scale, scale);

		int nameW = text.getStringWidth(name);
		int distW = dist == null ? 0 : text.getStringWidth(dist);
		int gap = dist == null ? 0 : 6;
		int total = nameW + gap + distW;
		int left = -total / 2;
		int pad = 3;

		// Plate, then a 2px coloured strip on the left, like Swoop's chips.
		GlStateManager.disableTexture();
		Tessellator tess = Tessellator.getInstance();
		BufferBuilder buf = tess.getBuffer();
		buf.begin(GL11.GL_QUADS, VertexFormats.POSITION_COLOR);
		quad(buf, left - pad - 2, -pad, left + total + pad, 8 + pad - 1, Brand.withAlpha(Brand.BG, 0.72f * alpha));
		quad(buf, left - pad - 2, -pad, left - pad, 8 + pad - 1, (Math.round(alpha * 255) << 24) | w.color());
		tess.draw();
		GlStateManager.enableTexture();

		int a = Math.max(4, Math.round(alpha * 255)) << 24;
		text.draw(name, left, 0, a | (Brand.TEXT & 0xFFFFFF));
		if (dist != null) {
			text.draw(dist, left + nameW + gap, 0, a | (Brand.TEXT_MUTED & 0xFFFFFF));
		}
		GlStateManager.popMatrix();
	}

	private static void quad(BufferBuilder buf, double x1, double y1, double x2, double y2, int argb) {
		float a = (argb >>> 24) / 255f;
		float r = (argb >> 16 & 255) / 255f;
		float g = (argb >> 8 & 255) / 255f;
		float b = (argb & 255) / 255f;
		buf.vertex(x1, y2, 0).color(r, g, b, a).next();
		buf.vertex(x2, y2, 0).color(r, g, b, a).next();
		buf.vertex(x2, y1, 0).color(r, g, b, a).next();
		buf.vertex(x1, y1, 0).color(r, g, b, a).next();
	}
}
