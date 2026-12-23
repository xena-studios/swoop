package com.swoopclient.mc.gui;

import com.swoopclient.common.Brand;
import org.lwjgl.opengl.Display;

import java.awt.image.BufferedImage;
import java.nio.ByteBuffer;

/**
 * The game window's title and icon. On macOS the Dock icon comes from the launcher
 * ({@code -Xdock:icon}); LWJGL 2 ignores window icons there.
 */
public final class WindowBranding {

	private WindowBranding() {
	}

	/** "PvP 1.8.9 · Swoop" when the launcher names the instance, else "Swoop · 1.8.9". */
	public static void setTitle() {
		String instance = System.getProperty("swoop.instanceName", "").trim();
		Display.setTitle(instance.isEmpty() ? Brand.windowTitle(com.swoopclient.mc.core.Platform.minecraftVersion()) : instance + " · " + Brand.NAME);
	}

	public static void setIcon() {
		if (System.getProperty("os.name", "").toLowerCase().contains("mac")) {
			return;
		}
		// The launcher draws each instance its own icon (swoop-core dock.rs); fall back to Swoop's.
		BufferedImage own = instanceIcon();
		BufferedImage small = own != null ? scaled(own, 16) : Textures.read("icons/icon_16x16.png");
		BufferedImage large = own != null ? scaled(own, 32) : Textures.read("icons/icon_32x32.png");
		if (small != null && large != null) {
			Display.setIcon(new ByteBuffer[] {rgba(small), rgba(large)});
		}
	}

	private static BufferedImage instanceIcon() {
		String path = System.getProperty("swoop.instanceIcon", "");
		if (path.isEmpty()) {
			return null;
		}
		try {
			return javax.imageio.ImageIO.read(new java.io.File(path));
		} catch (java.io.IOException | RuntimeException e) {
			return null;
		}
	}

	private static BufferedImage scaled(BufferedImage src, int size) {
		BufferedImage out = new BufferedImage(size, size, BufferedImage.TYPE_INT_ARGB);
		java.awt.Graphics2D g = out.createGraphics();
		g.setRenderingHint(java.awt.RenderingHints.KEY_INTERPOLATION, java.awt.RenderingHints.VALUE_INTERPOLATION_BILINEAR);
		g.drawImage(src, 0, 0, size, size, null);
		g.dispose();
		return out;
	}

	private static ByteBuffer rgba(BufferedImage image) {
		int[] argb = image.getRGB(0, 0, image.getWidth(), image.getHeight(), null, 0, image.getWidth());
		ByteBuffer buf = ByteBuffer.allocate(argb.length * 4);
		for (int p : argb) {
			buf.put((byte) (p >> 16)).put((byte) (p >> 8)).put((byte) p).put((byte) (p >>> 24));
		}
		buf.flip();
		return buf;
	}
}
