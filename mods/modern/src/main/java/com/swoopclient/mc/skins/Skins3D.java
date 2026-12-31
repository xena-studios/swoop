package com.swoopclient.mc.skins;

//? if >=1.15 {
import com.mojang.blaze3d.vertex.PoseStack;
import com.mojang.blaze3d.vertex.VertexConsumer;
//?}
import com.swoopclient.common.Category;
import com.swoopclient.common.Module;
import com.swoopclient.common.Modules;
import com.swoopclient.common.settings.BoolSetting;
import com.swoopclient.common.settings.NumberSetting;
import com.swoopclient.common.skins.SkinVoxels;
import com.swoopclient.mc.core.SwoopCore;
import com.swoopclient.mc.platform.Mc;
import net.minecraft.client.model.geom.ModelPart;
//? if >=1.19.3 {
import org.joml.Matrix3f;
import org.joml.Matrix4f;
//?}

import javax.imageio.ImageIO;
import java.awt.image.BufferedImage;
import java.io.File;
import java.io.InputStream;
import java.util.ArrayList;
import java.util.EnumMap;
import java.util.IdentityHashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * 3D skin layers (as on 1.8.9): the hat, jacket, sleeves and trousers drawn as small cubes
 * instead of flat sheets. Each skin's cubes are built once from its pixels (off the render
 * thread) and drawn in place of the outer layer's flat box, with the part's own pose, light
 * and overlay; players further than the set distance keep vanilla's flat layers, and a skin
 * still loading does too. Left to the 3D Skin Layers mod when it's installed.
 */
public final class Skins3D {
	public static Module module;
	public static BoolSetting hat;
	public static BoolSetting jacket;
	public static BoolSetting sleeves;
	public static BoolSetting pants;
	public static NumberSetting thickness;
	public static NumberSetting lodDistance;
	private static BoolSetting self;
	private static BoolSetting others;
	private static BoolSetting skulls;

	/** The outer-layer parts of every player model Swoop has seen, and which skin part each is. */
	private static final Map<ModelPart, SkinVoxels.Part[]> PARTS = new IdentityHashMap<ModelPart, SkinVoxels.Part[]>();
	private static final Map<String, Mesh> MESHES = new ConcurrentHashMap<String, Mesh>();
	private static final ExecutorService LOADER = Executors.newSingleThreadExecutor(r -> {
		Thread t = new Thread(r, "Swoop 3D skins");
		t.setDaemon(true);
		return t;
	});
	/** The skin of the player model being drawn now (set as it's posed), or null for flat layers. */
	private static Mesh current;
	private static boolean currentSlim;
	private static float builtThickness = -1;
	/** Counters for the cost check (dev walk): parts drawn in 3D, quads emitted, time spent. */
	public static long statParts;
	public static long statQuads;
	public static long statNanos;

	private Skins3D() {
	}

	/** Every version: PoseStack and VertexConsumer from 1.15, 1.14's GL models through {@code renderGl}. */
	public static final boolean SUPPORTED = true;

	public static void register(Modules modules) {
		module = com.swoopclient.mc.tweaks.Tweaks.onThisVersion(modules, SUPPORTED, new Module("skins3d", "3D Skin Layers", Category.VISUAL, true)
				.describe("Draws the outer skin layer (hat, jacket, sleeves) in 3D.")
				.notServerBlockable());
		hat = module.add(new BoolSetting("hat", "Hat", true));
		jacket = module.add(new BoolSetting("jacket", "Jacket", true));
		sleeves = module.add(new BoolSetting("sleeves", "Sleeves", true));
		pants = module.add(new BoolSetting("pants", "Trousers", true));
		thickness = module.add(new NumberSetting("thickness", "Thickness", 1.0, 0.5, 2.0, 0.25).suffix("px"));
		lodDistance = module.add(new NumberSetting("lod", "3D up to", 12, 4, 64, 1).suffix(" blocks")
				.describe("Players further away use the flat layer, which is cheaper to draw."));
		self = module.add(new BoolSetting("self", "My skin", true));
		others = module.add(new BoolSetting("others", "Other players", true));
		skulls = module.add(new BoolSetting("skulls", "Player heads", true)
				.describe("Placed, worn and held player heads get a 3D hat layer too."));
	}

	/** A player model's outer parts (once per model). */
	public static void remember(ModelPart hatPart, ModelPart jacketPart, ModelPart leftSleeve, ModelPart rightSleeve,
			ModelPart leftPants, ModelPart rightPants, boolean slim) {
		if (PARTS.containsKey(jacketPart)) {
			return;
		}
		PARTS.put(hatPart, new SkinVoxels.Part[] {SkinVoxels.Part.HAT});
		PARTS.put(jacketPart, new SkinVoxels.Part[] {SkinVoxels.Part.JACKET});
		PARTS.put(leftSleeve, new SkinVoxels.Part[] {slim ? SkinVoxels.Part.LEFT_SLEEVE_SLIM : SkinVoxels.Part.LEFT_SLEEVE});
		PARTS.put(rightSleeve, new SkinVoxels.Part[] {slim ? SkinVoxels.Part.RIGHT_SLEEVE_SLIM : SkinVoxels.Part.RIGHT_SLEEVE});
		PARTS.put(leftPants, new SkinVoxels.Part[] {SkinVoxels.Part.LEFT_PANTS});
		PARTS.put(rightPants, new SkinVoxels.Part[] {SkinVoxels.Part.RIGHT_PANTS});
	}

	/** A player model is being posed for the player with this skin, this far from the camera. */
	public static void posing(String skinTexture, double distanceSq, boolean slim, boolean mine) {
		current = null;
		if (module == null || !module.isActive() || skinTexture == null || !(mine ? self : others).isOn()) {
			return;
		}
		double lod = lodDistance.get();
		if (distanceSq > lod * lod) {
			return;
		}
		current = mesh(skinTexture);
		currentSlim = slim;
	}

	/** The cubes for a skin, or null until they're built. */
	private static Mesh mesh(String skinTexture) {
		float t = thickness.getFloat();
		if (t != builtThickness) {
			builtThickness = t;
			MESHES.clear(); // rebuilt at the new thickness
		}
		Mesh m = MESHES.get(skinTexture);
		if (m == null) {
			m = new Mesh();
			MESHES.put(skinTexture, m);
			final Mesh mesh = m;
			LOADER.execute(() -> mesh.build(skinTexture, t));
		}
		return m.ready ? m : null;
	}

	// ---- player heads: placed, held or worn ----

	/** The skin each head's render type draws (the game keeps one type per skin). */
	private static final Map<Object, String> HEAD_TYPES = new IdentityHashMap<Object, String>();
	/** Heads waiting to be drawn, from 1.21.9: their state and skin. */
	private static final Map<Object, String> HEAD_STATES = new java.util.WeakHashMap<Object, String>();

	/** A head model's hat (once per model): the same cubes, in the same place, as a player's. */
	public static void rememberHead(ModelPart hatPart) {
		PARTS.put(hatPart, new SkinVoxels.Part[] {SkinVoxels.Part.HAT});
	}

	public static void headType(Object renderType, String skinTexture) {
		HEAD_TYPES.put(renderType, skinTexture);
	}

	/** The head drawn next has this render type and is this far from the camera. */
	public static void head(Object renderType, double distanceSq) {
		headTexture(HEAD_TYPES.get(renderType), distanceSq);
	}

	public static void headTexture(String skinTexture, double distanceSq) {
		current = skinTexture != null && headsIn3D(distanceSq) ? mesh(skinTexture) : null;
	}

	/** The head drawn is a mob's, or done: nothing else that wears a hat should pick its skin up. */
	public static void noHead() {
		current = null;
	}

	public static void headState(Object state, Object renderType, double distanceSq) {
		String skin = HEAD_TYPES.get(renderType);
		if (skin != null && headsIn3D(distanceSq)) {
			HEAD_STATES.put(state, skin);
		} else {
			HEAD_STATES.remove(state);
		}
	}

	/** The head waiting with this state is drawn now. */
	public static void head(Object state) {
		String skin = HEAD_STATES.get(state);
		current = skin == null ? null : mesh(skin);
	}

	private static boolean headsIn3D(double distanceSq) {
		return module != null && module.isActive() && skulls.isOn() && distanceSq <= lodDistance.get() * lodDistance.get();
	}

	//? if >=1.15 {
	/** How far from the camera things drawn with this pose are. */
	public static double distanceSq(PoseStack pose) {
		//? if >=1.19.3 {
		Matrix4f m = pose.last().pose();
		return m.m30() * m.m30() + m.m31() * m.m31() + m.m32() * m.m32();
		//?} else {
		/*POSITION.set(0, 0, 0, 1);
		POSITION.transform(pose.last().pose());
		return POSITION.x() * POSITION.x() + POSITION.y() * POSITION.y() + POSITION.z() * POSITION.z();
		*///?}
	}
	//?}

	/** From the part hook: draw this part in 3D instead. Returns true when drawn. */
	//? if >=1.15 {
	public static boolean render(ModelPart part, PoseStack pose, VertexConsumer buffer, int light, int overlay, int color) {
		Mesh m = current;
		if (m == null || !part.visible) {
			return false;
		}
		SkinVoxels.Part[] which = PARTS.get(part);
		if (which == null) {
			return false;
		}
		SkinVoxels.Part p = which[0];
		if (!enabled(p)) {
			return false;
		}
		float[] q = m.parts.get(p);
		if (q == null) {
			return false;
		}
		long t0 = System.nanoTime();
		pose.pushPose();
		part.translateAndRotate(pose);
		PoseStack.Pose last = pose.last();
		//? if >=1.19.3 {
		Matrix4f mat = last.pose();
		Matrix3f nm = last.normal();
		// The mesh is stored ready to draw (block units, texture fractions): only the pose is
		// applied per frame, inline, with no allocation.
		float m00 = mat.m00(), m01 = mat.m01(), m02 = mat.m02(), m10 = mat.m10(), m11 = mat.m11(), m12 = mat.m12();
		float m20 = mat.m20(), m21 = mat.m21(), m22 = mat.m22(), m30 = mat.m30(), m31 = mat.m31(), m32 = mat.m32();
		//?} else {
		/*// Mojang's own matrices before 1.19.3 keep their entries private: transform through them.
		com.mojang.math.Matrix4f mat = last.pose();
		com.mojang.math.Matrix3f nm = last.normal();
		*///?}
		//? if <1.21 {
		/*float cr = (color >> 16 & 255) / 255f, cg = (color >> 8 & 255) / 255f, cb = (color & 255) / 255f, ca = (color >>> 24) / 255f;
		*///?}
		// Each quad: 4 x (x, y, z, u, v) then the normal (nx, ny, nz): 23 floats.
		for (int i = 0; i < q.length; i += 23) {
			float ax = q[i + 20], ay = q[i + 21], az = q[i + 22];
			//? if >=1.19.3 {
			float nx = nm.m00() * ax + nm.m10() * ay + nm.m20() * az;
			float ny = nm.m01() * ax + nm.m11() * ay + nm.m21() * az;
			float nz = nm.m02() * ax + nm.m12() * ay + nm.m22() * az;
			//?} else {
			/*NORMAL.set(ax, ay, az);
			NORMAL.transform(nm);
			float nx = NORMAL.x(), ny = NORMAL.y(), nz = NORMAL.z();
			*///?}
			for (int k = 0; k < 4; k++) {
				int o = i + k * 5;
				float x = q[o], y = q[o + 1], z = q[o + 2];
				//? if >=1.19.3 {
				float vx = m00 * x + m10 * y + m20 * z + m30;
				float vy = m01 * x + m11 * y + m21 * z + m31;
				float vz = m02 * x + m12 * y + m22 * z + m32;
				//?} else {
				/*POSITION.set(x, y, z, 1);
				POSITION.transform(mat);
				float vx = POSITION.x(), vy = POSITION.y(), vz = POSITION.z();
				*///?}
				//? if >=1.21 {
				buffer.addVertex(vx, vy, vz, color, q[o + 3], q[o + 4], overlay, light, nx, ny, nz);
				//?} else {
				/*buffer.vertex(vx, vy, vz, cr, cg, cb, ca, q[o + 3], q[o + 4], overlay, light, nx, ny, nz);
				*///?}
			}
		}
		pose.popPose();
		statParts++;
		statQuads += q.length / 23;
		statNanos += System.nanoTime() - t0;
		return true;
	}

	//?}

	//? if <1.15 {
	/*/^* 1.14: from the part hook, draw this part in 3D with GL (the renderer has bound the skin). ^/
	public static boolean renderGl(ModelPart part, float scale) {
		Mesh m = current;
		if (m == null || !part.visible) {
			return false;
		}
		SkinVoxels.Part[] which = PARTS.get(part);
		if (which == null || !enabled(which[0])) {
			return false;
		}
		float[] q = m.parts.get(which[0]);
		if (q == null) {
			return false;
		}
		long t0 = System.nanoTime();
		com.mojang.blaze3d.platform.GlStateManager.pushMatrix();
		part.translateTo(scale);
		com.mojang.blaze3d.vertex.Tesselator tesselator = com.mojang.blaze3d.vertex.Tesselator.getInstance();
		com.mojang.blaze3d.vertex.BufferBuilder b = tesselator.getBuilder();
		b.begin(7, com.mojang.blaze3d.vertex.DefaultVertexFormat.POSITION_TEX_NORMAL); // GL_QUADS
		for (int i = 0; i < q.length; i += 23) {
			for (int k = 0; k < 4; k++) {
				int o = i + k * 5;
				b.vertex(q[o], q[o + 1], q[o + 2]).uv(q[o + 3], q[o + 4]).normal(q[i + 20], q[i + 21], q[i + 22]).endVertex();
			}
		}
		tesselator.end();
		com.mojang.blaze3d.platform.GlStateManager.popMatrix();
		statParts++;
		statQuads += q.length / 23;
		statNanos += System.nanoTime() - t0;
		return true;
	}
	*///?}

	//? if <1.19.3 {
	/*private static final com.mojang.math.Vector3f NORMAL = new com.mojang.math.Vector3f();
	private static final com.mojang.math.Vector4f POSITION = new com.mojang.math.Vector4f();
	*///?}

	private static boolean enabled(SkinVoxels.Part p) {
		switch (p) {
			case HAT:
				return hat.isOn();
			case JACKET:
				return jacket.isOn();
			case LEFT_PANTS:
			case RIGHT_PANTS:
				return pants.isOn();
			default:
				return sleeves.isOn();
		}
	}

	/** For the dev walk: how many skins are loaded and ready. */
	public static String debugState() {
		int ready = 0;
		for (Mesh m : MESHES.values()) {
			if (m.ready) {
				ready++;
			}
		}
		return MESHES.size() + " skins, " + ready + " ready, " + PARTS.size() + " parts known: " + MESHES.keySet();
	}

	/** One skin's cubes, per part, built off the render thread. */
	private static final class Mesh {
		final Map<SkinVoxels.Part, float[]> parts = new EnumMap<SkinVoxels.Part, float[]>(SkinVoxels.Part.class);
		volatile boolean ready;

		void build(String texture, float t) {
			try {
				BufferedImage img = read(texture);
				if (img == null) {
					return;
				}
				int w = img.getWidth();
				int h = img.getHeight();
				int[] argb = img.getRGB(0, 0, w, h, null, 0, w);
				if (h * 2 == w) {
					clearSolidHat(argb, w, h);
				}
				SkinVoxels.Skin skin = new SkinVoxels.Skin(w, h, argb);
				if (skin.isBlank()) {
					return;
				}
				int before = 0;
				int after = 0;
				for (SkinVoxels.Part p : SkinVoxels.Part.values()) {
					final List<float[]> quads = new ArrayList<float[]>();
					SkinVoxels.build(skin, p, t, (corners, uvs, nx, ny, nz) -> {
						float[] qd = new float[23];
						for (int k = 0; k < 4; k++) {
							qd[k * 5] = corners[k * 3];
							qd[k * 5 + 1] = corners[k * 3 + 1];
							qd[k * 5 + 2] = corners[k * 3 + 2];
							qd[k * 5 + 3] = uvs[k * 2];
							qd[k * 5 + 4] = uvs[k * 2 + 1];
						}
						qd[20] = nx;
						qd[21] = ny;
						qd[22] = nz;
						quads.add(qd);
					});
					before += quads.size();
					List<float[]> merged = MeshMerge.merge(quads);
					after += merged.size();
					// Stored ready to draw: model pixels to blocks, texels to texture fractions.
					float[] arr = new float[merged.size() * 23];
					for (int i = 0; i < merged.size(); i++) {
						float[] qd = merged.get(i);
						for (int k = 0; k < 4; k++) {
							int o = i * 23 + k * 5;
							arr[o] = qd[k * 5] / 16f;
							arr[o + 1] = qd[k * 5 + 1] / 16f;
							arr[o + 2] = qd[k * 5 + 2] / 16f;
							arr[o + 3] = qd[k * 5 + 3] / 64f;
							arr[o + 4] = qd[k * 5 + 4] / 64f; // the game makes old 64x32 skins 64x64 too
						}
						arr[i * 23 + 20] = qd[20];
						arr[i * 23 + 21] = qd[21];
						arr[i * 23 + 22] = qd[22];
					}
					parts.put(p, arr);
				}
				SwoopCore.LOG.debug("Swoop: 3D layers for {}: {} quads, {} after merging", texture, before, after);
				ready = true;
			} catch (Throwable e) {
				SwoopCore.LOG.debug("Swoop: no 3D layers for {}", texture, e);
			}
		}
	}

	/** Old 64x32 skins could fill the hat's space with a solid colour, meaning no hat: the game clears those. */
	private static void clearSolidHat(int[] argb, int w, int h) {
		for (int y = 0; y < h; y++) {
			for (int x = w / 2; x < w; x++) {
				if (argb[y * w + x] >>> 24 < 128) {
					return;
				}
			}
		}
		for (int y = 0; y < h; y++) {
			java.util.Arrays.fill(argb, y * w + w / 2, (y + 1) * w, 0);
		}
	}

	/** A skin's pixels: a downloaded skin from the skin cache, a built-in one from the resources. */
	private static BufferedImage read(String texture) throws Exception {
		BufferedImage local = com.swoopclient.mc.cosmetics.LocalSkin.image(texture);
		if (local != null) {
			return local;
		}
		int colon = texture.indexOf(':');
		String ns = colon < 0 ? "minecraft" : texture.substring(0, colon);
		String path = colon < 0 ? texture : texture.substring(colon + 1);
		if ("minecraft".equals(ns) && path.startsWith("skins/")) {
			String hash = path.substring("skins/".length());
			File dir = SkinFiles.directory();
			if (dir == null) {
				return null;
			}
			File f = new File(new File(dir, hash.length() > 2 ? hash.substring(0, 2) : "xx"), hash);
			return f.isFile() ? ImageIO.read(f) : null;
		}
		//? if >=1.21 {
		//? if >=1.21.11 {
		net.minecraft.resources.Identifier id = net.minecraft.resources.Identifier.fromNamespaceAndPath(ns, path);
		//?} else {
		/*net.minecraft.resources.ResourceLocation id = net.minecraft.resources.ResourceLocation.fromNamespaceAndPath(ns, path);
		*///?}
		//?} else {
		/*net.minecraft.resources.ResourceLocation id = new net.minecraft.resources.ResourceLocation(ns, path);
		*///?}
		//? if >=1.19 {
		java.util.Optional<net.minecraft.server.packs.resources.Resource> r = Mc.client().getResourceManager().getResource(id);
		if (!r.isPresent()) {
			return null;
		}
		try (InputStream in = r.get().open()) {
			return ImageIO.read(in);
		}
		//?} else {
		/*//? if >=1.14 {
		if (!Mc.client().getResourceManager().hasResource(id)) {
			return null;
		}
		//?}
		try (net.minecraft.server.packs.resources.Resource r = Mc.client().getResourceManager().getResource(id); InputStream in = r.getInputStream()) {
			return ImageIO.read(in);
		}
		*///?}
	}
}
