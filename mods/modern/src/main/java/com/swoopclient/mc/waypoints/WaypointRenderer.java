package com.swoopclient.mc.waypoints;

import com.swoopclient.common.Brand;
import com.swoopclient.common.hud.TextSlot;
import com.swoopclient.common.waypoints.Waypoint;
import com.swoopclient.common.waypoints.WaypointFade;
import com.swoopclient.mc.gui.Draw;
import com.swoopclient.mc.platform.Mc;
import net.minecraft.client.Minecraft;
//? if >=1.14 {
import net.minecraft.client.Camera;
//?}
import net.minecraft.world.phys.Vec3;

import java.util.List;

/**
 * Draws waypoints over the world, with the HUD: each one's place is projected from the camera
 * (position, rotation and the field of view the world was drawn with, zoom included) to the
 * screen, where a soft beam and a label are drawn. Working in screen space keeps this the same
 * on every version and renderer (vanilla, Sodium, Iris), and waypoints show through terrain as
 * on 1.8.9 (they're the player's own markers; servers can turn the module off).
 */
public final class WaypointRenderer {
	/** Distance text per waypoint drawn (by its place in the list), kept between frames. */
	private static TextSlot[] distances = new TextSlot[0];

	private WaypointRenderer() {
	}

	/** Called with the HUD (Gfx active), before the HUD elements so they stay on top. */
	public static void render() {
		Minecraft client = Mc.client();
		if (client.level == null || client.player == null || Mc.hudHidden()) {
			return;
		}
		List<Waypoint> list = Waypoints.shown(client);
		if (list.isEmpty()) {
			return;
		}
		//? if >=1.21 {
		Camera camera = Mc.camera();
		//? if >=1.21.6 {
		Vec3 cam = camera.position();
		//?} else {
		/*Vec3 cam = camera.getPosition();
		*///?}
		//? if >=1.21.11 {
		double yaw = Math.toRadians(camera.yRot());
		//?} else {
		/*double yaw = Math.toRadians(camera.getYRot());
		*///?}
		//? if >=1.21.11 {
		double pitch = Math.toRadians(camera.xRot());
		//?} else {
		/*double pitch = Math.toRadians(camera.getXRot());
		*///?}
		//? if >=26 {
		double fov = camera.getFov();
		//?} else if >=1.21.2 {
		/*double fov = ((com.swoopclient.mc.mixin.GameRendererInvoker) client.gameRenderer).swoop$fov(camera, client.getDeltaTracker().getGameTimeDeltaPartialTick(true), true);
		*///?} else {
		/*double fov = ((com.swoopclient.mc.mixin.GameRendererInvoker) client.gameRenderer).swoop$fov(camera, client.getTimer().getGameTimeDeltaPartialTick(true), true);
		*///?}
		//?} else if >=1.14 {
		/*Camera camera = client.gameRenderer.getMainCamera();
		Vec3 cam = camera.getPosition();
		double yaw = Math.toRadians(camera.getYRot());
		double pitch = Math.toRadians(camera.getXRot());
		double fov = ((com.swoopclient.mc.mixin.GameRendererInvoker) client.gameRenderer).swoop$fov(camera, client.getFrameTime(), true);
		*///?} else {
		/*// 1.13 has no camera object: the camera entity's eyes, between ticks (first person).
		net.minecraft.world.entity.Entity e = client.getCameraEntity();
		float pt = client.getFrameTime();
		Vec3 cam = new Vec3(e.xo + (e.x - e.xo) * pt, e.yo + (e.y - e.yo) * pt + e.getEyeHeight(), e.zo + (e.z - e.zo) * pt);
		double yaw = Math.toRadians(e.yRotO + (e.yRot - e.yRotO) * pt);
		double pitch = Math.toRadians(e.xRotO + (e.xRot - e.xRotO) * pt);
		double fov = ((com.swoopclient.mc.mixin.GameRendererInvoker) client.gameRenderer).swoop$fov(pt, true);
		*///?}
		int w = Mc.guiWidth();
		int h = Mc.guiHeight();
		double focal = (h / 2.0) / Math.tan(Math.toRadians(fov) / 2);
		// Camera axes (Minecraft: yaw 0 looks south, +Z; pitch > 0 looks down).
		double fx = -Math.sin(yaw) * Math.cos(pitch);
		double fy = -Math.sin(pitch);
		double fz = Math.cos(yaw) * Math.cos(pitch);
		double rx = -Math.cos(yaw);
		double rz = -Math.sin(yaw);
		// up = right x forward
		double ux = 0 * fz - rz * fy;
		double uy = rz * fx - rx * fz;
		double uz = rx * fy - 0 * fx;
		if (distances.length < list.size()) {
			int n = distances.length;
			distances = java.util.Arrays.copyOf(distances, list.size());
			for (int i = n; i < distances.length; i++) {
				distances[i] = new TextSlot();
			}
		}
		for (int i = 0; i < list.size(); i++) {
			Waypoint wp = list.get(i);
			double px = wp.x() + 0.5 - cam.x;
			double py = wp.y() + 0.5 - cam.y;
			double pz = wp.z() + 0.5 - cam.z;
			double d = Math.sqrt(px * px + py * py + pz * pz);
			double depth = px * fx + py * fy + pz * fz;
			if (depth < 0.5) {
				continue; // behind the camera
			}
			double sx = w / 2.0 + (px * rx + pz * rz) / depth * focal;
			double sy = h / 2.0 - (px * ux + py * uy + pz * uz) / depth * focal;
			if (Waypoints.beams()) {
				beam(sx, sy, depth, focal, h, wp.color(), WaypointFade.beamAlpha(d));
			}
			label(wp, d, sx, sy, distances[i]);
		}
	}

	/** A soft vertical column through the waypoint, brightest at it, a few pixels wide. */
	private static void beam(double sx, double sy, double depth, double focal, int h, int rgb, float alpha) {
		if (alpha <= 0.01f) {
			return;
		}
		int width = Math.max(2, (int) Math.round(0.44 * focal / depth));
		int x = (int) Math.round(sx) - width / 2;
		int bottom = (int) Math.min(h, sy + 64 * focal / depth);
		int top = 0;
		int mid = (int) Math.round(sy);
		int a = Math.round(alpha * 255) << 24;
		int solid = a | (rgb & 0xFFFFFF);
		int clear = rgb & 0xFFFFFF;
		if (mid > top) {
			com.swoopclient.mc.platform.Gfx.gradient(x, top, x + width, mid, Draw.fade(clear), Draw.fade(solid));
		}
		if (bottom > mid) {
			com.swoopclient.mc.platform.Gfx.gradient(x, mid, x + width, bottom, Draw.fade(solid), Draw.fade(clear));
		}
	}

	/** Name and distance on a dark plate with a coloured edge, Swoop's chip look. */
	private static void label(Waypoint wp, double d, double sx, double sy, TextSlot distance) {
		String name = wp.name();
		String dist = null;
		if (Waypoints.showDistance()) {
			// The label shows whole metres, or tenths of a km: rebuilt only when that changes.
			if (distance.changed(d < 1000 ? Math.round(d) : -1 - Math.round(d / 100))) {
				distance.set(WaypointFade.distanceLabel(d));
			}
			dist = distance.get();
		}
		float alpha = WaypointFade.labelAlpha(d);
		int nameW = Draw.width(name);
		int distW = dist == null ? 0 : Draw.width(dist);
		int gap = dist == null ? 0 : 6;
		int total = nameW + gap + distW;
		int pad = 3;
		int x = (int) Math.round(sx) - total / 2;
		int y = (int) Math.round(sy) - 18;
		Draw.pushAlpha(alpha);
		Draw.rect(x - pad - 2, y - pad, total + pad * 2 + 2, 8 + pad * 2 - 1, Brand.withAlpha(Brand.BG, 0.72f));
		Draw.rect(x - pad - 2, y - pad, 2, 8 + pad * 2 - 1, 0xFF000000 | wp.color());
		Draw.text(name, x, y, Brand.TEXT, false);
		if (dist != null) {
			Draw.text(dist, x + nameW + gap, y, Brand.TEXT_MUTED, false);
		}
		Draw.popAlpha();
	}
}
