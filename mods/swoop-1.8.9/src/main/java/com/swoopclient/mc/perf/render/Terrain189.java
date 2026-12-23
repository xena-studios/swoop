package com.swoopclient.mc.perf.render;

import com.mojang.blaze3d.platform.GLX;
import com.swoopclient.mc.perf.Perf;
import net.minecraft.client.MinecraftClient;
import net.minecraft.client.render.RenderLayer;
import net.minecraft.client.world.BuiltChunk;
import net.minecraft.client.world.ChunkAssemblyHelper;
import net.minecraft.util.math.BlockPos;
import org.lwjgl.opengl.GL11;

import java.util.List;

/**
 * The game side of perf.renderer: turns the game's types (BuiltChunk, BufferBuilder, RenderLayer,
 * ChunkAssemblyHelper) into the version-neutral calls on {@link RegionRenderer}. The mixins in
 * {@code render.mixin} call only this class. Written for 1.8.9; 1.9 to 1.12.2 keep the same
 * classes and vertex format, and differ only in two hooks (version comments in render.mixin).
 */
public final class Terrain189 {
	static {
		RegionRenderer.configure(RenderLayer.TRANSLUCENT.ordinal());
	}

	private Terrain189() {
	}

	/** Start of WorldRenderer.setupTerrain, every frame. */
	public static void frame() {
		RegionRenderer.frame(Perf.on(Perf.renderer), new Runnable() {
			@Override
			public void run() {
				MinecraftClient client = MinecraftClient.getInstance();
				if (client.worldRenderer != null) {
					client.worldRenderer.reload();
				}
			}
		});
	}

	public static boolean handles(RenderLayer layer) {
		return RegionRenderer.handles(layer.ordinal());
	}

	/**
	 * A section layer's upload, on the client thread. Returns false (leave it to vanilla) for
	 * anything that isn't quads in the block vertex format.
	 */
	// The game's own vertex builder, named in full: 1.8 and 1.8.1 swap the import for a stand-in.
	public static boolean upload(BuiltChunk chunk, RenderLayer layer, net.minecraft.client.render.BufferBuilder bb) {
		if (bb.getDrawMode() != GL11.GL_QUADS || bb.getFormat().getVertexSize() != RegionRenderer.STRIDE) {
			return false;
		}
		BlockPos pos = chunk.getPos();
		RegionRenderer.upload((RegionSlots) chunk, layer.ordinal(), pos.getX(), pos.getY(), pos.getZ(),
				bb.getByteBuffer(), bb.getVertexCount());
		return true;
	}

	public static void render(List<BuiltChunk> visible, RenderLayer layer, double x, double y, double z) {
		// 1.8.9 enables the vertex arrays itself only with its own "Use VBOs" option on.
		RegionRenderer.render(visible, layer.ordinal(), x, y, z, Perf.rendererFaceCulling(), GLX.supportsVbo());
	}

	public static void free(BuiltChunk chunk) {
		RegionRenderer.free((RegionSlots) chunk);
	}

	/** A rebuild's results were installed (any thread): free layers that came out empty. */
	public static void rebuilt(BuiltChunk chunk, ChunkAssemblyHelper data) {
		int mask = 0;
		for (RenderLayer layer : RenderLayer.values()) {
			if (data.method_10149(layer)) {
				mask |= 1 << layer.ordinal();
			}
		}
		RegionRenderer.rebuilt((RegionSlots) chunk, mask);
	}
}
