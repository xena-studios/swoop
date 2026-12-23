package com.swoopclient.mc.menus;

import com.mojang.blaze3d.platform.GlStateManager;
import com.swoopclient.common.menus.MenuBackground;
import com.swoopclient.common.menus.MenuLayout;
import com.swoopclient.mc.SwoopMod;
import com.swoopclient.mc.gui.Backdrop;
import com.swoopclient.mc.gui.Draw;
import net.minecraft.client.MinecraftClient;
import net.minecraft.client.gl.Framebuffer;
import net.minecraft.client.gui.DrawableHelper;
import net.minecraft.client.gui.screen.Screen;
import net.minecraft.client.texture.NativeImageBackedTexture;
import net.minecraft.util.Identifier;
import org.lwjgl.BufferUtils;
import org.lwjgl.opengl.GL11;
import org.lwjgl.opengl.GL12;

import javax.imageio.ImageIO;
import java.awt.image.BufferedImage;
import java.io.File;
import java.nio.IntBuffer;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;

/**
 * What's drawn behind a menu: Swoop's backdrop, the world, a solid colour, or a picture from
 * {@code config/swoop/backgrounds}. "World" on the title screen is the last world you played:
 * a small capture taken when you pause, saved so it's there next session, and drawn scaled up
 * (which blurs it) under a dark scrim.
 */
public final class MenuBackgrounds {
	/** Captures are this many times smaller than the window; scaling back up is the blur. */
	private static final int SHRINK = 10;

	private static Identifier lastWorld;
	private static int lastWorldW;
	private static int lastWorldH;
	private static boolean lastWorldTried;
	private static final Map<String, Identifier> images = new HashMap<String, Identifier>();
	private static final Map<String, int[]> imageSizes = new HashMap<String, int[]>();

	private MenuBackgrounds() {
	}

	public static File folder() {
		return new File(com.swoopclient.mc.core.Platform.configDir(), "swoop/backgrounds");
	}

	private static File lastWorldFile() {
		return new File(com.swoopclient.mc.core.Platform.configDir(), "swoop/last-world.png");
	}

	/** Pictures the player put in the backgrounds folder, sorted. */
	public static List<String> pictures() {
		List<String> out = new ArrayList<String>();
		String[] names = folder().list();
		if (names != null) {
			Arrays.sort(names);
			for (String n : names) {
				String l = n.toLowerCase(Locale.ROOT);
				if (l.endsWith(".png") || l.endsWith(".jpg") || l.endsWith(".jpeg")) {
					out.add(n);
				}
			}
		}
		return out;
	}

	/** Draw the background of a menu. {@code inWorld} is true for the pause menu. */
	public static void draw(Screen screen, MenuLayout layout, int w, int h, int mouseX, int mouseY, boolean inWorld) {
		MenuBackground kind = layout.background;
		switch (kind) {
			case WORLD:
				if (inWorld) {
					// The live world, dimmed with Swoop's near-black instead of vanilla's gradient.
					Draw.rect(0, 0, w, h, 0xB0101010);
					return;
				}
				if (drawLastWorld(w, h)) {
					return;
				}
				break;
			case SOLID:
				Draw.rect(0, 0, w, h, layout.solidColour);
				return;
			case IMAGE:
				if (drawImage(layout.image, w, h)) {
					return;
				}
				break;
			default:
				break;
		}
		if (inWorld && kind != MenuBackground.SWOOP) {
			Draw.rect(0, 0, w, h, 0xB0101010);
			return;
		}
		Backdrop.render(w, h, mouseX, mouseY);
	}

	private static boolean drawLastWorld(int w, int h) {
		if (lastWorld == null && !lastWorldTried) {
			lastWorldTried = true;
			File f = lastWorldFile();
			if (f.isFile()) {
				try {
					BufferedImage img = ImageIO.read(f);
					if (img != null) {
						setLastWorld(img);
					}
				} catch (Exception e) {
					SwoopMod.LOGGER.debug("Could not read {}", f, e);
				}
			}
		}
		if (lastWorld == null) {
			return false;
		}
		cover(lastWorld, lastWorldW, lastWorldH, w, h, true);
		// A dark scrim, heavier at the bottom where the buttons usually are.
		Draw.rect(0, 0, w, h, 0x70101010);
		Draw.rect(0, h / 2, w, h - h / 2, 0x30101010);
		return true;
	}

	private static boolean drawImage(String name, int w, int h) {
		if (name == null || name.isEmpty()) {
			return false;
		}
		Identifier id = images.get(name);
		if (id == null) {
			if (images.containsKey(name)) {
				return false; // tried and failed
			}
			images.put(name, null);
			try {
				BufferedImage img = ImageIO.read(new File(folder(), name));
				if (img == null) {
					return false;
				}
				id = MinecraftClient.getInstance().getTextureManager().registerDynamicTexture(
						"swoop_bg_" + name.toLowerCase(Locale.ROOT).replaceAll("[^a-z0-9]", "_"), new NativeImageBackedTexture(img));
				images.put(name, id);
				imageSizes.put(name, new int[] {img.getWidth(), img.getHeight()});
			} catch (Exception e) {
				SwoopMod.LOGGER.warn("Could not load menu background {}", name, e);
				return false;
			}
		}
		int[] size = imageSizes.get(name);
		cover(id, size[0], size[1], w, h, true);
		Draw.rect(0, 0, w, h, 0x55101010);
		return true;
	}

	/** Draw a texture scaled to cover the screen, cropped in the middle. */
	private static void cover(Identifier id, int tw, int th, int w, int h, boolean smooth) {
		MinecraftClient.getInstance().getTextureManager().bindTexture(id);
		int filter = smooth ? GL11.GL_LINEAR : GL11.GL_NEAREST;
		GL11.glTexParameteri(GL11.GL_TEXTURE_2D, GL11.GL_TEXTURE_MIN_FILTER, filter);
		GL11.glTexParameteri(GL11.GL_TEXTURE_2D, GL11.GL_TEXTURE_MAG_FILTER, filter);
		float scale = Math.max(w / (float) tw, h / (float) th);
		float dw = tw * scale;
		float dh = th * scale;
		GlStateManager.enableBlend();
		GlStateManager.color(1, 1, 1, Draw.alpha());
		GlStateManager.pushMatrix();
		GlStateManager.translate((w - dw) / 2, (h - dh) / 2, 0);
		DrawableHelper.drawTexture(0, 0, 0, 0, tw, th, Math.round(dw), Math.round(dh), tw, th);
		GlStateManager.popMatrix();
		GlStateManager.color(1, 1, 1, 1);
	}

	private static void setLastWorld(BufferedImage img) {
		MinecraftClient c = MinecraftClient.getInstance();
		if (lastWorld != null) {
			c.getTextureManager().close(lastWorld);
		}
		lastWorld = c.getTextureManager().registerDynamicTexture("swoop_last_world", new NativeImageBackedTexture(img));
		lastWorldW = img.getWidth();
		lastWorldH = img.getHeight();
	}

	/**
	 * Called as the pause menu opens, while the window still shows the world: keep a small copy
	 * of it for the title screen's "World" background. Never stops the menu from opening.
	 */
	public static void captureWorld(MinecraftClient client) {
		try {
			Framebuffer fb = client.getFramebuffer();
			int fw = fb == null ? client.width : fb.textureWidth;
			int fh = fb == null ? client.height : fb.textureHeight;
			if (fw < SHRINK || fh < SHRINK) {
				return;
			}
			IntBuffer pixels = BufferUtils.createIntBuffer(fw * fh);
			if (fb != null) {
				fb.bind(true);
			}
			GL11.glPixelStorei(GL11.GL_PACK_ALIGNMENT, 1);
			GL11.glReadPixels(0, 0, fw, fh, GL12.GL_BGRA, GL12.GL_UNSIGNED_INT_8_8_8_8_REV, pixels);
			int sw = fw / SHRINK;
			int sh = fh / SHRINK;
			final BufferedImage small = new BufferedImage(sw, sh, BufferedImage.TYPE_INT_RGB);
			// Average each SHRINK x SHRINK block (box filter), flipping GL's bottom-up rows.
			for (int y = 0; y < sh; y++) {
				for (int x = 0; x < sw; x++) {
					int r = 0;
					int g = 0;
					int b = 0;
					int n = 0;
					for (int dy = 0; dy < SHRINK; dy += 2) {
						int row = fh - 1 - (y * SHRINK + dy);
						for (int dx = 0; dx < SHRINK; dx += 2) {
							int p = pixels.get(row * fw + x * SHRINK + dx);
							r += p >> 16 & 255;
							g += p >> 8 & 255;
							b += p & 255;
							n++;
						}
					}
					small.setRGB(x, y, (r / n) << 16 | (g / n) << 8 | (b / n));
				}
			}
			setLastWorld(small);
			lastWorldTried = true;
			Thread save = new Thread(new Runnable() {
				@Override
				public void run() {
					try {
						File f = lastWorldFile();
						f.getParentFile().mkdirs();
						ImageIO.write(small, "png", f);
					} catch (Exception e) {
						SwoopMod.LOGGER.debug("Could not save the last-world background", e);
					}
				}
			}, "Swoop last-world save");
			save.setDaemon(true);
			save.start();
		} catch (Throwable t) {
			SwoopMod.LOGGER.debug("Could not capture the world for the menu background", t);
		}
	}
}
