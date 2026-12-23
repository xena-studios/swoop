package com.swoopclient.mc.menus;

import com.swoopclient.common.menus.MenuBackground;
import com.swoopclient.common.menus.MenuLayout;
import com.swoopclient.mc.core.SwoopCore;
import com.swoopclient.mc.core.loader.LoaderImpl;
import com.swoopclient.mc.gui.Backdrop;
import com.swoopclient.mc.gui.Draw;
import com.swoopclient.mc.platform.Gfx;

import javax.imageio.ImageIO;
import java.awt.image.BufferedImage;
import java.io.File;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;

/**
 * What's drawn behind a menu: Swoop's backdrop, the world, a solid colour, or a picture from
 * {@code config/swoop/backgrounds}. "World" on the title screen is the last world you played: a
 * small capture taken when you pause, saved so it's there next session, drawn scaled up (which
 * blurs it) under a dark scrim. In the pause menu it's the live world behind vanilla's blur.
 */
public final class MenuBackgrounds {
	/** Captures are this many times smaller than the window; scaling back up is the blur. */
	private static final int SHRINK = 8;

	private static String lastWorld;
	private static int lastWorldW;
	private static int lastWorldH;
	private static boolean lastWorldTried;
	private static final Map<String, int[]> images = new HashMap<String, int[]>();
	private static final Map<String, String> imagePaths = new HashMap<String, String>();

	private MenuBackgrounds() {
	}

	public static File folder() {
		return new File(LoaderImpl.configDir().toFile(), "swoop/backgrounds");
	}

	private static File lastWorldFile() {
		return new File(LoaderImpl.configDir().toFile(), "swoop/last-world.png");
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

	/**
	 * Draw the background of a menu. {@code inWorld} is true for the pause menu, where "World"
	 * means vanilla's own blurred world (the caller draws it) and this draws nothing.
	 * @return false when the caller should draw vanilla's background instead
	 */
	public static boolean draw(MenuLayout layout, int w, int h, int mouseX, int mouseY, boolean inWorld) {
		MenuBackground kind = layout.background;
		switch (kind) {
			case WORLD:
				if (inWorld) {
					return false;
				}
				if (drawLastWorld(w, h)) {
					return true;
				}
				break;
			case SOLID:
				Draw.rect(0, 0, w, h, layout.solidColour);
				return true;
			case IMAGE:
				if (drawImage(layout.image, w, h)) {
					return true;
				}
				break;
			default:
				break;
		}
		Backdrop.render(w, h, mouseX, mouseY);
		if (inWorld) {
			Draw.rect(0, 0, w, h, 0x30000000);
		}
		return true;
	}

	private static boolean drawLastWorld(int w, int h) {
		if (lastWorld == null && !lastWorldTried) {
			lastWorldTried = true;
			File f = lastWorldFile();
			if (f.isFile()) {
				try {
					BufferedImage img = ImageIO.read(f);
					if (img != null) {
						setLastWorld(pixels(img), img.getWidth(), img.getHeight());
					}
				} catch (Exception e) {
					Pictures.warn("could not read " + f, e);
				}
			}
		}
		if (lastWorld == null) {
			return false;
		}
		cover(lastWorld, lastWorldW, lastWorldH, w, h);
		// A dark scrim, heavier at the bottom where the buttons usually are.
		Draw.rect(0, 0, w, h, 0x70101010);
		Draw.rect(0, h / 2, w, h - h / 2, 0x30101010);
		return true;
	}

	private static boolean drawImage(String name, int w, int h) {
		if (name == null || name.isEmpty()) {
			return false;
		}
		if (!images.containsKey(name)) {
			images.put(name, null); // tried
			try {
				BufferedImage img = ImageIO.read(new File(folder(), name));
				if (img != null) {
					String key = "bg_" + name.toLowerCase(Locale.ROOT).replaceAll("[^a-z0-9]", "_");
					imagePaths.put(name, Pictures.upload(key, pixels(img), img.getWidth(), img.getHeight()));
					images.put(name, new int[] {img.getWidth(), img.getHeight()});
				}
			} catch (Throwable e) {
				SwoopCore.LOG.warn("Could not load menu background {}", name, e);
			}
		}
		int[] size = images.get(name);
		if (size == null) {
			return false;
		}
		cover(imagePaths.get(name), size[0], size[1], w, h);
		Draw.rect(0, 0, w, h, 0x55101010);
		return true;
	}

	/** Draw a texture scaled to cover the screen, cropped in the middle. */
	private static void cover(String path, int tw, int th, int w, int h) {
		float scale = Math.max(w / (float) tw, h / (float) th);
		int dw = Math.round(tw * scale);
		int dh = Math.round(th * scale);
		Gfx.texture(path, (w - dw) / 2, (h - dh) / 2, dw, dh, tw, th, Draw.fade(0xFFFFFFFF));
	}

	private static int[] pixels(BufferedImage img) {
		return img.getRGB(0, 0, img.getWidth(), img.getHeight(), null, 0, img.getWidth());
	}

	private static void setLastWorld(int[] argb, int w, int h) {
		lastWorld = Pictures.upload("last_world", argb, w, h);
		lastWorldW = w;
		lastWorldH = h;
	}

	/**
	 * Called as the pause menu opens, while the window still shows the world: keep a small copy
	 * of it for the title screen's "World" background. Never stops the menu from opening.
	 */
	public static void captureWorld() {
		try {
			Pictures.captureFrame(SHRINK, data -> {
				final int sw = data[0];
				final int sh = data[1];
				final int[] px = Arrays.copyOfRange(data, 2, data.length);
				setLastWorld(px, sw, sh);
				lastWorldTried = true;
				Thread save = new Thread(() -> {
					try {
						BufferedImage small = new BufferedImage(sw, sh, BufferedImage.TYPE_INT_RGB);
						small.setRGB(0, 0, sw, sh, px, 0, sw);
						File f = lastWorldFile();
						f.getParentFile().mkdirs();
						ImageIO.write(small, "png", f);
					} catch (Exception e) {
						Pictures.warn("could not save the last-world background", e);
					}
				}, "Swoop last-world save");
				save.setDaemon(true);
				save.start();
			});
		} catch (Throwable t) {
			Pictures.warn("could not capture the world for the menu background", t);
		}
	}

	static boolean hasLastWorld() {
		return lastWorld != null || lastWorldFile().isFile();
	}

}
