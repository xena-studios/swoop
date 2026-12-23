package com.swoopclient.mc.skins;

import com.mojang.blaze3d.platform.GlStateManager;
import com.swoopclient.common.Category;
import com.swoopclient.common.Module;
import com.swoopclient.common.Modules;
import com.swoopclient.common.settings.BoolSetting;
import com.swoopclient.common.settings.NumberSetting;
import com.swoopclient.common.skins.SkinVoxels;
import com.swoopclient.common.skins.SkinVoxels.Part;
import net.minecraft.client.MinecraftClient;
import net.minecraft.client.network.AbstractClientPlayerEntity;
import net.minecraft.client.render.BufferBuilder;
import net.minecraft.client.render.Tessellator;
import net.minecraft.client.render.VertexFormats;
import net.minecraft.client.render.model.ModelPart;
import net.minecraft.client.texture.Texture;
import net.minecraft.entity.Entity;
import net.minecraft.util.Identifier;
import org.lwjgl.BufferUtils;
import org.lwjgl.opengl.GL11;
import org.lwjgl.opengl.GL12;

import java.nio.IntBuffer;
import java.util.Iterator;
import java.util.LinkedHashMap;
import java.util.Map;

/**
 * 3D skin layers: the hat, jacket, sleeves and trousers drawn as small cubes instead of flat
 * sheets. Each skin's cubes are built once into GL display lists and reused every frame; far
 * players fall back to vanilla's flat layers.
 */
public final class Skins3D {
	private Skins3D() {
	}

	public static Module module;
	public static BoolSetting hat;
	public static BoolSetting jacket;
	public static BoolSetting sleeves;
	public static BoolSetting pants;
	public static NumberSetting thickness;
	public static NumberSetting lodDistance;
	public static BoolSetting self;
	public static BoolSetting others;
	public static BoolSetting skulls;

	/**
	 * The skin of the player head being drawn right now (set by the skull renderer around its
	 * draw, render thread only), or null when the head isn't a player's or is too far away.
	 */
	public static Identifier skullSkin;

	public static void register(Modules modules) {
		//? if <1.8 {
		/*// 1.7.10 skins are 64x32: the hat is the only outer layer, and player heads draw none.
		module = modules.register(new Module("skins3d", "3D Skin Layers", Category.VISUAL, true)
				.describe("Draws the hat layer of skins in 3D.")
				.notServerBlockable());
		hat = module.add(new BoolSetting("hat", "Hat", true));
		*///?} else {
		module = modules.register(new Module("skins3d", "3D Skin Layers", Category.VISUAL, true)
				.describe("Draws the outer skin layer (hat, jacket, sleeves) in 3D.")
				.notServerBlockable());
		hat = module.add(new BoolSetting("hat", "Hat", true));
		jacket = module.add(new BoolSetting("jacket", "Jacket", true));
		sleeves = module.add(new BoolSetting("sleeves", "Sleeves", true));
		pants = module.add(new BoolSetting("pants", "Trousers", true));
		//?}
		thickness = module.add(new NumberSetting("thickness", "Thickness", 1.0, 0.5, 2.0, 0.25).suffix("px"));
		lodDistance = module.add(new NumberSetting("lod", "3D up to", 12, 4, 64, 1).suffix(" blocks")
				.describe("Players further away use the flat layer, which is cheaper to draw."));
		self = module.add(new BoolSetting("self", "My skin", true));
		others = module.add(new BoolSetting("others", "Other players", true));
		//? if >=1.8 {
		skulls = module.add(new BoolSetting("skulls", "Player heads", true)
				.describe("Placed, worn and held player heads get a 3D hat layer too."));
		//?}
	}

	// ---- when to draw in 3D ----

	/** Whether a model is the player model (1.7.10 draws players with the plain biped model). */
	public static boolean playerModel(Object model) {
		//? if <1.8 {
		/*return true; // wants() checks that the entity is a player
		*///?} else {
		return model instanceof net.minecraft.client.render.entity.model.PlayerEntityModel;
		//?}
	}

	/** Whether this player's outer layer should be drawn as cubes right now. */
	public static boolean wants(Entity entity) {
		if (module == null || !module.isActive() || !(entity instanceof AbstractClientPlayerEntity)) {
			return false;
		}
		MinecraftClient client = MinecraftClient.getInstance();
		boolean isSelf = entity == client.player;
		if (isSelf ? !self.isOn() : !others.isOn()) {
			return false;
		}
		Entity camera = com.swoopclient.mc.core.Mc.cameraEntity(client);
		if (camera == null || camera == entity) {
			return true;
		}
		double lod = lodDistance.get();
		return entity.squaredDistanceTo(camera) <= lod * lod;
	}

	/**
	 * Whether a player head at this offset from the camera (block entity coordinates; 0 for heads
	 * worn or held) should get a 3D hat.
	 */
	public static boolean wantsSkull(double dx, double dy, double dz) {
		if (module == null || !module.isActive() || !skulls.isOn() || !hat.isOn()) {
			return false;
		}
		double lod = lodDistance.get();
		return dx * dx + dy * dy + dz * dz <= lod * lod;
	}

	public static boolean partEnabled(Part part) {
		switch (part) {
			case HAT:
				return hat.isOn();
			case JACKET:
				return jacket.isOn();
			case RIGHT_PANTS:
			case LEFT_PANTS:
				return pants.isOn();
			default:
				return sleeves.isOn();
		}
	}

	// ---- meshes ----

	/** Display lists for one skin, one per part (0 = nothing to draw). */
	private static final class Meshes {
		final int[] lists = new int[Part.values().length];
		final boolean blank;
		final long builtAt = System.currentTimeMillis();

		Meshes(boolean blank) {
			this.blank = blank;
		}

		void delete() {
			for (int list : lists) {
				if (list != 0) {
					GL11.glDeleteLists(list, 1);
				}
			}
		}
	}

	private static final int MAX_SKINS = 64;
	private static final Map<String, Meshes> CACHE = new LinkedHashMap<String, Meshes>(16, 0.75f, true);
	private static float builtThickness = -1;
	private static int voxelsBuilt;
	private static int quadsBuilt;

	/** Total voxels across cached skins (for tests and the debug screen). */
	public static int voxelsBuilt() {
		return voxelsBuilt;
	}

	public static int quadsBuilt() {
		return quadsBuilt;
	}

	public static int cachedSkins() {
		return CACHE.size();
	}

	/**
	 * Draws one outer part as cubes, with the part's own transform (as ModelPart.render does).
	 * Returns false when the skin isn't ready, so the caller draws the vanilla layer instead.
	 */
	public static boolean render(ModelPart part, Part which, Identifier skin, float scale) {
		if (skin == null) {
			return false;
		}
		if (part.hide || !part.visible) {
			return true; // hidden by the player's skin settings: draw nothing, like vanilla
		}
		if (!partEnabled(which)) {
			return false;
		}
		int list = list(skin, which, scale);
		if (list < 0) {
			return false;
		}
		GlStateManager.translate(part.offsetX, part.offsetY, part.offsetZ);
		GlStateManager.pushMatrix();
		GlStateManager.translate(part.pivotX * scale, part.pivotY * scale, part.pivotZ * scale);
		if (part.posZ != 0.0F) {
			GlStateManager.rotate(part.posZ * 57.295776F, 0.0F, 0.0F, 1.0F);
		}
		if (part.posY != 0.0F) {
			GlStateManager.rotate(part.posY * 57.295776F, 0.0F, 1.0F, 0.0F);
		}
		if (part.posX != 0.0F) {
			GlStateManager.rotate(part.posX * 57.295776F, 1.0F, 0.0F, 0.0F);
		}
		if (list != 0) {
			GlStateManager.callList(list);
		}
		GlStateManager.popMatrix();
		GlStateManager.translate(-part.offsetX, -part.offsetY, -part.offsetZ);
		return true;
	}

	/** -1: not ready (use vanilla); 0: nothing opaque in this part; else a display list. */
	private static int list(Identifier skin, Part which, float scale) {
		float t = thickness.getFloat();
		if (t != builtThickness) {
			clear();
			builtThickness = t;
		}
		String key = skin + "@" + scale;
		Meshes m = CACHE.get(key);
		if (m != null && m.blank && System.currentTimeMillis() - m.builtAt > 2000) {
			CACHE.remove(key); // the texture was still loading: try again
			m.delete();
			m = null;
		}
		if (m == null) {
			m = build(skin, scale, t);
			if (m == null) {
				return -1;
			}
			CACHE.put(key, m);
			trim();
		}
		return m.blank ? -1 : m.lists[which.ordinal()];
	}

	private static Meshes build(Identifier id, float scale, float t) {
		Texture texture = MinecraftClient.getInstance().getTextureManager().getTexture(id);
		if (texture == null) {
			return null;
		}
		SkinVoxels.Skin skin = readPixels(texture.getGlId());
		if (skin == null) {
			return null;
		}
		if (skin.isBlank()) {
			return new Meshes(true);
		}
		Meshes m = new Meshes(false);
		for (Part part : Part.values()) {
			m.lists[part.ordinal()] = compile(skin, part, scale, t);
		}
		return m;
	}

	/** Reads the texture back from the GPU once per skin (skins aren't kept in memory by vanilla). */
	private static SkinVoxels.Skin readPixels(int glId) {
		int previous = GL11.glGetInteger(GL11.GL_TEXTURE_BINDING_2D);
		GlStateManager.bindTexture(glId);
		int w = GL11.glGetTexLevelParameteri(GL11.GL_TEXTURE_2D, 0, GL11.GL_TEXTURE_WIDTH);
		int h = GL11.glGetTexLevelParameteri(GL11.GL_TEXTURE_2D, 0, GL11.GL_TEXTURE_HEIGHT);
		SkinVoxels.Skin skin = null;
		if (w >= 64 && h >= 32 && w <= 1024 && h <= 1024 && w % 64 == 0) {
			IntBuffer buf = BufferUtils.createIntBuffer(w * h);
			GL11.glGetTexImage(GL11.GL_TEXTURE_2D, 0, GL12.GL_BGRA, GL12.GL_UNSIGNED_INT_8_8_8_8_REV, buf);
			int[] argb = new int[w * h];
			buf.get(argb);
			skin = new SkinVoxels.Skin(w, h, argb);
		}
		GlStateManager.bindTexture(previous);
		return skin;
	}

	private static int compile(SkinVoxels.Skin skin, Part part, final float scale, float t) {
		final Tessellator tess = Tessellator.getInstance();
		final BufferBuilder buf = tess.getBuffer();
		final int[] quads = {0};
		// A legacy 64x32 skin is half as tall in texture space (1.7.10 keeps skins that way).
		final double vSize = skin.isTall() ? 64.0 : 32.0;
		int list = GL11.glGenLists(1);
		GL11.glNewList(list, GL11.GL_COMPILE);
		buf.begin(GL11.GL_QUADS, VertexFormats.POSITION_TEXTURE_NORMAL);
		int voxels = SkinVoxels.build(skin, part, t, new SkinVoxels.Sink() {
			@Override
			public void quad(float[] c, float[] uv, float nx, float ny, float nz) {
				for (int i = 0; i < 4; i++) {
					buf.vertex(c[i * 3] * scale, c[i * 3 + 1] * scale, c[i * 3 + 2] * scale)
							.texture(uv[i * 2] / 64.0, uv[i * 2 + 1] / vSize).normal(nx, ny, nz).next();
				}
				quads[0]++;
			}
		});
		tess.draw();
		GL11.glEndList();
		voxelsBuilt += voxels;
		quadsBuilt += quads[0];
		if (quads[0] == 0) {
			GL11.glDeleteLists(list, 1);
			return 0;
		}
		return list;
	}

	private static void trim() {
		Iterator<Map.Entry<String, Meshes>> it = CACHE.entrySet().iterator();
		while (CACHE.size() > MAX_SKINS && it.hasNext()) {
			it.next().getValue().delete();
			it.remove();
		}
	}

	/** Drops every mesh (settings changed, or the world was left). Render thread only. */
	public static void clear() {
		for (Meshes m : CACHE.values()) {
			m.delete();
		}
		CACHE.clear();
		voxelsBuilt = 0;
		quadsBuilt = 0;
	}

	/** The part an outer-layer ModelPart stands for, given the model's arm style. */
	public static Part sleeve(boolean right, boolean slim) {
		if (right) {
			return slim ? Part.RIGHT_SLEEVE_SLIM : Part.RIGHT_SLEEVE;
		}
		return slim ? Part.LEFT_SLEEVE_SLIM : Part.LEFT_SLEEVE;
	}
}
