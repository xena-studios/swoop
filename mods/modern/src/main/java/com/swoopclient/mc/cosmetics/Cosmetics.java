package com.swoopclient.mc.cosmetics;

import com.swoopclient.common.Category;
import com.swoopclient.common.Module;
import com.swoopclient.common.Modules;
import com.swoopclient.common.cosmetics.CosmeticsFile;
import com.swoopclient.common.cosmetics.CosmeticsWatch;
import com.swoopclient.common.cosmetics.WingFlap;
import com.swoopclient.common.cosmetics.WingMesh;
import com.swoopclient.common.settings.BoolSetting;
import com.swoopclient.mc.core.SwoopCore;
import com.swoopclient.mc.core.BuildFlags;
import com.swoopclient.mc.platform.DynamicTextures;
import com.swoopclient.mc.platform.Mc;
import net.minecraft.client.Minecraft;

import javax.imageio.ImageIO;
import java.awt.image.BufferedImage;
import java.io.File;
import java.util.HashMap;
import java.util.HashSet;
import java.util.Iterator;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

/**
 * Swoop cosmetics: the cape and wings the launcher says you have equipped
 * ({@code <game dir>/swoop/cosmetics.json}, docs/cosmetics.md), and other players' from Swoop's
 * public lookup ({@link com.swoopclient.common.social.SwoopSocial}, docs/core-social.md hook 3).
 * The cape goes in place of the player's own (the game's cape layer draws it: same model, physics
 * and "Cape" skin-part toggle; see {@code LocalSkinMixin}); wings are their own layer
 * ({@link WingsLayer}). Your file is read at start and looked at again once a second (and when a
 * screen opens); other players' textures are loaded once per file and freed when the lookup's data
 * moves on and nobody in view wears them. Servers can turn cosmetics off (module id
 * {@code cosmetics}), for everyone's. Registered only on the nodes whose renderer hooks are in the
 * mixin list ({@code BuildFlags.COSMETICS}, set in swoop.gradle.kts).
 */
public final class Cosmetics {
	public static Module module;
	public static BoolSetting show;
	public static BoolSetting wingsWhileFlying;

	private static CosmeticsWatch watch;
	private static Object lastScreen;
	private static String cape;
	private static Wings wings;

	/** Other players in view: cape texture by UUID, wings by entity id (each with its own flap). */
	private static Map<UUID, String> otherCapes = new HashMap<UUID, String>();
	private static Map<Integer, Wings> otherWings = new HashMap<Integer, Wings>();
	/** Other players' textures loaded so far: file -> texture id; and each wings texture's mesh. */
	private static final Map<String, String> LOADED = new HashMap<String, String>();
	private static final Map<String, float[]> MESHES = new HashMap<String, float[]>();
	/** Files that couldn't be used (wrong size, unreadable): not tried again. */
	private static final Set<String> BAD = new HashSet<String>();
	private static long nextOthers;
	private static int lastGeneration = -1;

	private Cosmetics() {
	}

	/** The equipped wings: their texture ({@code swoop:dynamic/...}), the two meshes (model pixels) and their flap. */
	public static final class Wings {
		public final String texture;
		public final float[] left;
		public final float[] right;
		public final WingFlap flap = new WingFlap();

		Wings(String texture, float[] left) {
			this.texture = texture;
			this.left = left;
			this.right = WingMesh.mirror(left);
		}

		/** Whether these are the local player's wings (their flap follows your own sprinting and flying). */
		public boolean own() {
			return this == Cosmetics.wings;
		}
	}

	public static void register(Modules modules) {
		if (!BuildFlags.COSMETICS) {
			return;
		}
		module = modules.register(new Module("cosmetics", "Cosmetics", Category.VISUAL, true)
				.describe("Your cape and wings from the launcher, and other Swoop players' cosmetics."));
		show = module.add(new BoolSetting("show", "Show my cosmetics", true));
		wingsWhileFlying = module.add(new BoolSetting("wingsflying", "Show wings while flying", true));
		SwoopCore.onTick(Cosmetics::tick);
		Emoting.register();
	}

	/** Every client tick: picks up the launcher's changes (once a second, or when a screen opens). */
	static void tick(Minecraft client) {
		if (watch == null) {
			watch = new CosmeticsWatch(client.gameDirectory);
		}
		Object screen = Mc.screen();
		boolean opened = screen != null && screen != lastScreen;
		lastScreen = screen;
		long now = System.currentTimeMillis();
		if (watch.poll(now, opened)) {
			reload(watch.current());
		}
		others(client, now);
	}

	/** Whether cosmetics are drawn: the module (and the server's policy) and "Show my cosmetics". */
	public static boolean on() {
		return module != null && module.isActive() && show.isOn();
	}

	/** The Swoop cape's texture ({@code swoop:dynamic/...}) for this player, or null. */
	public static String capeFor(Object player) {
		if (player == null || !on()) {
			return null;
		}
		if (player == Mc.client().player) {
			return cape;
		}
		return player instanceof net.minecraft.world.entity.Entity ? otherCapes.get(((net.minecraft.world.entity.Entity) player).getUUID()) : null;
	}

	/** The wings for the entity with this id (your own player, or another player in view), or null. */
	public static Wings wingsFor(int entityId) {
		if (!on()) {
			return null;
		}
		if (Mc.client().player != null && Mc.client().player.getId() == entityId) {
			return wings;
		}
		return otherWings.get(entityId);
	}

	/**
	 * Once a second, or as soon as the lookup has something new: what the other players in view
	 * wear, with their textures loaded (client thread). Players the lookup hasn't answered for yet,
	 * or whose texture is still downloading, are skipped until it has.
	 */
	static void others(Minecraft client, long now) {
		com.swoopclient.common.social.SwoopSocial social = com.swoopclient.mc.social.Social.get();
		if (social == null || client.level == null || !on()) {
			if (!otherCapes.isEmpty() || !otherWings.isEmpty()) {
				otherCapes = new HashMap<UUID, String>();
				otherWings = new HashMap<Integer, Wings>();
			}
			return;
		}
		int generation = social.generation();
		if (now < nextOthers && generation == lastGeneration) {
			return;
		}
		boolean moved = generation != lastGeneration;
		nextOthers = now + 1000;
		lastGeneration = generation;
		Map<UUID, String> capes = new HashMap<UUID, String>();
		Map<Integer, Wings> wingsById = new HashMap<Integer, Wings>();
		Set<String> used = new HashSet<String>();
		for (net.minecraft.world.entity.Entity e : Mc.players()) {
			if (!(e instanceof net.minecraft.world.entity.player.Player) || e == client.player) {
				continue;
			}
			com.swoopclient.common.cosmetics.PlayerCosmetics worn = social.cosmetics(e.getUUID());
			if (worn == null) {
				continue;
			}
			String capeTexture = load(social, worn.equipped(CosmeticsFile.CAPE), CosmeticsFile.CAPE);
			if (capeTexture != null) {
				capes.put(e.getUUID(), capeTexture);
				used.add(capeTexture);
			}
			String wingsTexture = load(social, worn.equipped(CosmeticsFile.WINGS), CosmeticsFile.WINGS);
			if (wingsTexture != null) {
				Wings w = otherWings.get(e.getId());
				if (w == null || !w.texture.equals(wingsTexture)) {
					w = new Wings(wingsTexture, MESHES.get(wingsTexture));
				}
				wingsById.put(e.getId(), w);
				used.add(wingsTexture);
			}
		}
		otherCapes = capes;
		otherWings = wingsById;
		if (moved) {
			for (Iterator<Map.Entry<String, String>> it = LOADED.entrySet().iterator(); it.hasNext();) {
				Map.Entry<String, String> l = it.next();
				if (!used.contains(l.getValue())) {
					DynamicTextures.release(l.getValue().substring(l.getValue().lastIndexOf('/') + 1));
					MESHES.remove(l.getValue());
					it.remove();
				}
			}
		}
	}

	/** The texture of another player's item, loaded once per file; null until it's on disk (or if it can't be used). */
	private static String load(com.swoopclient.common.social.SwoopSocial social, String item, String slot) {
		if (item == null) {
			return null;
		}
		File f = social.texture(item);
		if (f == null) {
			return null;
		}
		String key = slot + ":" + f.getPath();
		String loaded = LOADED.get(key);
		if (loaded != null || BAD.contains(key)) {
			return loaded;
		}
		BufferedImage img = read(f, slot);
		if (img == null) {
			BAD.add(key);
			return null;
		}
		String name = f.getName();
		String id = upload("swoop_" + slot + "_" + name.substring(0, Math.min(16, name.length() - 4)), img);
		if (CosmeticsFile.WINGS.equals(slot)) {
			int w = img.getWidth();
			int h = img.getHeight();
			MESHES.put(id, WingMesh.build(w, h, img.getRGB(0, 0, w, h, null, 0, w), WingMesh.SIZE, WingMesh.THICKNESS));
		}
		LOADED.put(key, id);
		return id;
	}

	/** Loads what's equipped now (render thread). */
	static void reload(CosmeticsFile file) {
		File dir = watch.dir();
		BufferedImage capeImg = image(file, dir, CosmeticsFile.CAPE);
		BufferedImage wingsImg = image(file, dir, CosmeticsFile.WINGS);
		cape = capeImg == null ? null : upload("swoop_cape", capeImg);
		wings = null;
		if (wingsImg != null) {
			int w = wingsImg.getWidth();
			int h = wingsImg.getHeight();
			float[] left = WingMesh.build(w, h, wingsImg.getRGB(0, 0, w, h, null, 0, w), WingMesh.SIZE, WingMesh.THICKNESS);
			wings = new Wings(upload("swoop_wings", wingsImg), left);
		}
		SwoopCore.LOG.info("Swoop cosmetics: cape {}, wings {}", cape == null ? "none" : file.equipped(CosmeticsFile.CAPE),
				wings == null ? "none" : file.equipped(CosmeticsFile.WINGS));
	}

	/** Replaces the texture of this name; returns its full id ({@code swoop:dynamic/<name>}). */
	private static String upload(String name, BufferedImage img) {
		int w = img.getWidth();
		int h = img.getHeight();
		return Mc.id(DynamicTextures.upload(name, img.getRGB(0, 0, w, h, null, 0, w), w, h, false)).toString();
	}

	/** The texture of what's in this slot, if it's there and the right shape. */
	private static BufferedImage image(CosmeticsFile file, File dir, String slot) {
		File f = file.textureFile(dir, slot);
		if (f == null) {
			return null;
		}
		return read(f, slot);
	}

	/** A cosmetic's texture file, if it can be read and is the right shape for the slot. */
	private static BufferedImage read(File f, String slot) {
		BufferedImage img = null;
		try {
			img = f.isFile() ? ImageIO.read(f) : null;
		} catch (Exception e) {
			// reported below
		}
		if (img == null) {
			SwoopCore.LOG.warn("Swoop cosmetics: couldn't read the {} texture {}", slot, f);
			return null;
		}
		if (!CosmeticsFile.textureFits(slot, img.getWidth(), img.getHeight())) {
			SwoopCore.LOG.warn("Swoop cosmetics: the {} texture {} is {}x{}, not 64x32", slot, f, img.getWidth(), img.getHeight());
			return null;
		}
		return img;
	}
}
