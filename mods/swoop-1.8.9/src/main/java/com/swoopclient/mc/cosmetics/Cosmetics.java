package com.swoopclient.mc.cosmetics;

import com.swoopclient.common.Category;
import com.swoopclient.common.Module;
import com.swoopclient.common.Modules;
import com.swoopclient.common.cosmetics.CosmeticsFile;
import com.swoopclient.common.cosmetics.CosmeticsWatch;
import com.swoopclient.common.cosmetics.PlayerCosmetics;
import com.swoopclient.common.cosmetics.WingFlap;
import com.swoopclient.common.cosmetics.WingMesh;
import com.swoopclient.common.settings.BoolSetting;
import com.swoopclient.common.social.SwoopSocial;
import com.swoopclient.mc.core.SwoopCore;
import com.swoopclient.mc.core.Platform;
import com.swoopclient.mc.social.Social;
import net.minecraft.client.MinecraftClient;
import net.minecraft.client.gui.screen.Screen;
import net.minecraft.client.texture.NativeImageBackedTexture;
import net.minecraft.util.Identifier;

import javax.imageio.ImageIO;
import java.awt.image.BufferedImage;
import java.io.File;
import java.util.HashMap;
import java.util.Iterator;
import java.util.Map;
import java.util.UUID;
import java.util.WeakHashMap;

/**
 * Swoop cosmetics: the cape and wings the launcher says you have equipped
 * ({@code <game dir>/swoop/cosmetics.json}, docs/cosmetics.md), and other Swoop players' ones
 * from Swoop's public lookup ({@link Social}, docs/core-social.md hook 3). The cape replaces any
 * vanilla or OptiFine cape and keeps vanilla's model, physics and "Cape" skin-part toggle; wings
 * are drawn by {@link WingsFeatureRenderer}. Your file is read at start and looked at again once a
 * second (and when a screen opens), so changes from the launcher show up in game. Servers can
 * turn cosmetics off (module id {@code cosmetics}), for you and everyone else alike.
 */
public final class Cosmetics {
	public static Module module;
	public static BoolSetting show;
	public static BoolSetting wingsWhileFlying;

	private static CosmeticsWatch watch;
	private static Screen lastScreen;
	private static Identifier cape;
	private static Wings wings;

	/** Other players' textures by item id, loaded once per file. */
	private static final Map<String, Remote> REMOTE_CAPES = new HashMap<String, Remote>();
	private static final Map<String, Remote> REMOTE_WINGS = new HashMap<String, Remote>();
	/** Other players' wing beats: one per player drawn. */
	private static final Map<Object, WingFlap> FLAPS = new WeakHashMap<Object, WingFlap>();
	private static int remoteGeneration = -1;
	private static long remoteSweep;
	/** Remote textures nobody wore for this long are released. */
	private static final long REMOTE_IDLE_MS = 60000;

	private Cosmetics() {
	}

	/** One of another player's items, loaded from the lookup's texture file. */
	private static final class Remote {
		final File file;
		final Identifier cape;
		final Wings wings;
		long used;

		Remote(File file, Identifier cape, Wings wings) {
			this.file = file;
			this.cape = cape;
			this.wings = wings;
		}

		Identifier texture() {
			return cape != null ? cape : wings == null ? null : wings.texture;
		}
	}

	/** The equipped wings: their texture, the two meshes (model pixels) and their flap. */
	public static final class Wings {
		public final Identifier texture;
		public final float[] left;
		public final float[] right;
		public final WingFlap flap = new WingFlap();

		Wings(Identifier texture, float[] left) {
			this.texture = texture;
			this.left = left;
			this.right = WingMesh.mirror(left);
		}
	}

	public static void register(Modules modules) {
		module = modules.register(new Module("cosmetics", "Cosmetics", Category.VISUAL, true)
				.describe("Your cape and wings from the launcher, and other Swoop players' ones."));
		show = module.add(new BoolSetting("show", "Show my cosmetics", true));
		wingsWhileFlying = module.add(new BoolSetting("wingsflying", "Show wings while flying", true));
		Emoting.register();
	}

	/** Every client tick: picks up the launcher's changes (once a second, or when a screen opens). */
	public static void tick(MinecraftClient client) {
		if (module == null) {
			return;
		}
		if (watch == null) {
			watch = new CosmeticsWatch(Platform.gameDir());
		}
		boolean screenOpened = client.currentScreen != null && client.currentScreen != lastScreen;
		lastScreen = client.currentScreen;
		if (watch.poll(System.currentTimeMillis(), screenOpened)) {
			reload(client, watch.current());
		}
		tickRemote(client);
	}

	/** Whether cosmetics are drawn: the module (and the server's policy) and "Show my cosmetics". */
	public static boolean on() {
		return module != null && module.isActive() && show.isOn();
	}

	private static boolean isLocal(Object player) {
		return player != null && player == MinecraftClient.getInstance().player;
	}

	/** The Swoop cape for this player, or null (then the game's own cape, if any, is used). */
	public static Identifier capeFor(Object player) {
		if (!on()) {
			return null;
		}
		if (isLocal(player)) {
			return cape;
		}
		Remote r = remote(player, CosmeticsFile.CAPE);
		return r == null ? null : r.cape;
	}

	/** The wings for this player, or null. */
	public static Wings wingsFor(Object player) {
		if (!on()) {
			return null;
		}
		if (isLocal(player)) {
			return wings;
		}
		Remote r = remote(player, CosmeticsFile.WINGS);
		return r == null ? null : r.wings;
	}

	/** This player's wing beat (yours lives with your wings; others' each have their own). */
	public static WingFlap flapFor(Object player, Wings w) {
		if (isLocal(player)) {
			return w.flap;
		}
		WingFlap f = FLAPS.get(player);
		if (f == null) {
			f = new WingFlap();
			FLAPS.put(player, f);
		}
		return f;
	}

	// ------------------------------------------------------------ other players (render thread)

	/** Another player's item in {@code slot}, loaded, or null (none, unknown yet, or downloading). */
	private static Remote remote(Object player, String slot) {
		SwoopSocial s = Social.get();
		UUID uuid = Social.uuid(player);
		if (s == null || uuid == null) {
			return null;
		}
		PlayerCosmetics pc = s.cosmetics(uuid);
		String item = pc == null ? null : pc.equipped(slot);
		if (item == null) {
			return null;
		}
		Map<String, Remote> loaded = CosmeticsFile.CAPE.equals(slot) ? REMOTE_CAPES : REMOTE_WINGS;
		Remote r = loaded.get(item);
		if (r == null) {
			File f = s.texture(item);
			if (f == null) {
				return null; // still downloading
			}
			r = load(slot, item, f);
			loaded.put(item, r);
		}
		r.used = System.currentTimeMillis();
		return r.texture() == null ? null : r;
	}

	private static Remote load(String slot, String item, File f) {
		MinecraftClient client = MinecraftClient.getInstance();
		BufferedImage img = read(f);
		if (img == null || !CosmeticsFile.textureFits(slot, img.getWidth(), img.getHeight())) {
			SwoopCore.LOGGER.warn("Swoop cosmetics: skipped {} ({}), not a 2:1 texture", item, f.getName());
			return new Remote(f, null, null); // kept, so it isn't read again every frame
		}
		Identifier id = client.getTextureManager().registerDynamicTexture("swoop_remote", new NativeImageBackedTexture(img));
		if (CosmeticsFile.CAPE.equals(slot)) {
			return new Remote(f, id, null);
		}
		int w = img.getWidth();
		int h = img.getHeight();
		float[] left = WingMesh.build(w, h, img.getRGB(0, 0, w, h, null, 0, w), WingMesh.SIZE, WingMesh.THICKNESS);
		return new Remote(f, null, new Wings(id, left));
	}

	/**
	 * When the lookup's data or a texture changed, drops what no longer matches its file; every
	 * half minute, releases what nobody wore for a minute. Leaving the world releases everything.
	 */
	private static void tickRemote(MinecraftClient client) {
		SwoopSocial s = Social.get();
		if (s == null || (REMOTE_CAPES.isEmpty() && REMOTE_WINGS.isEmpty())) {
			remoteGeneration = s == null ? -1 : s.generation();
			return;
		}
		long now = System.currentTimeMillis();
		boolean changed = s.generation() != remoteGeneration;
		boolean sweep = now - remoteSweep > 30000;
		if (!changed && !sweep && client.world != null) {
			return;
		}
		remoteGeneration = s.generation();
		if (sweep) {
			remoteSweep = now;
		}
		sweep(client, s, REMOTE_CAPES, changed, now);
		sweep(client, s, REMOTE_WINGS, changed, now);
	}

	private static void sweep(MinecraftClient client, SwoopSocial s, Map<String, Remote> loaded, boolean changed, long now) {
		for (Iterator<Map.Entry<String, Remote>> it = loaded.entrySet().iterator(); it.hasNext();) {
			Map.Entry<String, Remote> e = it.next();
			Remote r = e.getValue();
			boolean stale = changed && !r.file.equals(s.texture(e.getKey()));
			if (client.world == null || stale || now - r.used > REMOTE_IDLE_MS) {
				free(client, r.texture());
				it.remove();
			}
		}
	}

	/** Loads what's equipped now (render thread). */
	static void reload(MinecraftClient client, CosmeticsFile file) {
		File dir = watch.dir();
		BufferedImage capeImg = image(file, dir, CosmeticsFile.CAPE);
		BufferedImage wingsImg = image(file, dir, CosmeticsFile.WINGS);
		free(client, cape);
		free(client, wings == null ? null : wings.texture);
		cape = capeImg == null ? null
				: client.getTextureManager().registerDynamicTexture("swoop_cape", new NativeImageBackedTexture(capeImg));
		wings = null;
		if (wingsImg != null) {
			int w = wingsImg.getWidth();
			int h = wingsImg.getHeight();
			float[] left = WingMesh.build(w, h, wingsImg.getRGB(0, 0, w, h, null, 0, w), WingMesh.SIZE, WingMesh.THICKNESS);
			wings = new Wings(client.getTextureManager().registerDynamicTexture("swoop_wings", new NativeImageBackedTexture(wingsImg)), left);
		}
		SwoopCore.LOGGER.info("Swoop cosmetics: cape {}, wings {}", cape == null ? "none" : file.equipped(CosmeticsFile.CAPE),
				wings == null ? "none" : file.equipped(CosmeticsFile.WINGS));
	}

	/** The texture of what's in this slot, if it's there and the right shape. */
	private static BufferedImage image(CosmeticsFile file, File dir, String slot) {
		File f = file.textureFile(dir, slot);
		if (f == null) {
			return null;
		}
		BufferedImage img = read(f);
		if (img == null) {
			SwoopCore.LOGGER.warn("Swoop cosmetics: couldn't read the {} texture {}", slot, f);
			return null;
		}
		if (!CosmeticsFile.textureFits(slot, img.getWidth(), img.getHeight())) {
			SwoopCore.LOGGER.warn("Swoop cosmetics: the {} texture {} is {}x{}, not 64x32", slot, f, img.getWidth(), img.getHeight());
			return null;
		}
		return img;
	}

	private static BufferedImage read(File f) {
		try {
			return f.isFile() ? ImageIO.read(f) : null;
		} catch (Exception e) {
			return null;
		}
	}

	private static void free(MinecraftClient client, Identifier id) {
		if (id != null) {
			client.getTextureManager().close(id);
		}
	}
}
