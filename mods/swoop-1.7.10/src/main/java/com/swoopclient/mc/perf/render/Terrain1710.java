package com.swoopclient.mc.perf.render;

import com.swoopclient.mc.perf.Perf;
import com.swoopclient.mc.perf.render.mixin.TessellatorAccessor;
import net.minecraft.client.MinecraftClient;
import org.lwjgl.opengl.GL11;

import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.util.List;

/**
 * The 1.7.10 side of perf.renderer (the 1.8.9 one is Terrain189): turns 1.7.10's chunk renderer
 * into the version-neutral calls on {@link RegionRenderer}. 1.7.10 builds each 16³ section on the
 * client thread, straight into a display list per pass (0: solid and cutout, 1: translucent),
 * through the shared Tessellator. For pass 0 the Tessellator's vertices go into the region
 * buffers instead, and the pass is drawn from there; the translucent pass keeps 1.7.10's path.
 */
public final class Terrain1710 {
	/** 1.7.10's translucent pass. */
	private static final int TRANSLUCENT = 1;

	static {
		RegionRenderer.configure(TRANSLUCENT);
	}

	/** The pass being compiled into the region buffers right now, or -1. */
	private static int capturing = -1;
	private static ByteBuffer copy = ByteBuffer.allocate(1 << 16).order(ByteOrder.nativeOrder());

	private Terrain1710() {
	}

	/** Start of the solid pass, every frame. */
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

	/** A section starts compiling {@code pass} (its display list is open). */
	public static void beginPass(int pass) {
		capturing = RegionRenderer.handles(pass) ? pass : -1;
	}

	/** Whether the Tessellator's draw for this pass goes to the region buffers. */
	public static boolean captures(int pass) {
		return capturing == pass;
	}

	/**
	 * In place of the Tessellator's draw at the end of a captured pass: stores its quads in the
	 * section's region and empties the Tessellator the way its draw would. Returns what the draw
	 * returns (the bytes it held).
	 */
	public static int capture(RegionSlots section, int x, int y, int z, net.minecraft.client.render.Tessellator tess) {
		TessellatorAccessor t = (TessellatorAccessor) tess;
		capturing = -1;
		int ints = t.swoopPerf$arrayIdx();
		int vertices = t.swoopPerf$count();
		if (t.swoopPerf$format() == GL11.GL_QUADS && t.swoopPerf$hasTexture() && t.swoopPerf$hasColor() && t.swoopPerf$hasLight()
				&& ints == vertices * (RegionRenderer.STRIDE / 4)) {
			if (copy.capacity() < ints * 4) {
				copy = ByteBuffer.allocate(Integer.highestOneBit(ints * 4) << 1).order(ByteOrder.nativeOrder());
			}
			copy.clear();
			copy.asIntBuffer().put(t.swoopPerf$array(), 0, ints);
			copy.position(0).limit(ints * 4);
			RegionRenderer.upload(section, 0, x, y, z, copy, vertices);
		} else {
			RegionRenderer.upload(section, 0, x, y, z, copy, 0); // not plain terrain quads: nothing stored
		}
		t.swoopPerf$setTessellating(false);
		t.swoopPerf$reset();
		return ints * 4;
	}

	/** The solid pass's visible sections, in 1.7.10's order, drawn from the region buffers. */
	public static void render(List<?> visible, double x, double y, double z) {
		RegionRenderer.render(visible, 0, x, y, z, Perf.rendererFaceCulling(), false);
	}

	/** The section moved or stopped drawing: its stored geometry is no longer valid. */
	public static void free(RegionSlots section) {
		RegionRenderer.free(section);
	}

	/** A rebuild finished and left the solid pass empty: free what it had. */
	public static void emptied(RegionSlots section) {
		RegionRenderer.rebuilt(section, 1);
	}
}
