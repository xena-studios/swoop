package com.swoopclient.mc.perf.render;

//? if >=1.8 {
import com.mojang.blaze3d.platform.GlStateManager;
//?}
import com.swoopclient.common.render.QuadFacing;
import org.lwjgl.BufferUtils;
import org.lwjgl.opengl.ContextCapabilities;
import org.lwjgl.opengl.GL11;
import org.lwjgl.opengl.GL13;
import org.lwjgl.opengl.GL14;
import org.lwjgl.opengl.GL15;
import org.lwjgl.opengl.GLContext;

import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.nio.IntBuffer;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentLinkedQueue;

/**
 * perf.renderer: draws terrain by region instead of by section.
 *
 * <p>Vanilla 1.8.9 compiles every 16³ section × render layer into its own display list (or VBO)
 * and draws each with its own matrix push, translate and draw call: thousands of calls a frame,
 * which is where most of the frame goes (docs/perf.md). Here each built section's solid and
 * cutout geometry goes into a shared vertex buffer for its region (8×4×8 sections), with positions
 * rewritten to be region-relative, and every region is drawn with one translate, one set of
 * vertex pointers and one {@code glMultiDrawArrays} per buffer page and layer.
 *
 * <p>Inside each section's slice, quads are grouped by the way they face. A group facing away
 * from the camera can't be seen (terrain is drawn with back faces culled), so it's left out of the
 * draw: the same pixels, less work for the driver.
 *
 * <p>Translucent geometry (water, stained glass, ice) keeps vanilla's path: it's sorted per
 * section back to front and re-uploaded as the camera moves, and draw order between sections
 * matters there.
 *
 * <p>Everything here runs on the client thread (uploads arrive there through vanilla's upload
 * queue). Toggling the module reloads the renderer so every section rebuilds through the
 * matching path.
 *
 * <p><b>Version-neutral core.</b> This class, {@link Region}, {@link Page} and {@link Slot} use
 * only LWJGL 2, {@code GlStateManager} and plain arrays and buffers: no 1.8.9 types. Everything
 * that knows 1.8.9's classes is in {@link Terrain189} and the mixins, so a Legacy Fabric 1.12.2
 * port needs a new adapter and new mixins, not a new renderer (docs/perf.md).
 */
public final class RegionRenderer {
	/** Region size in sections. */
	static final int RX = 8, RY = 4, RZ = 8;
	//? if <1.8 {
	/*// 1.7.10's Tessellator vertex: position 3×float, uv 2×float, colour 4×byte, normal, light 2×short.
	static final int STRIDE = 32;
	private static final long COLOR = 20L, UV = 12L, LIGHT = 28L;
	*///?} else {
	// Vertex size of VertexFormats.BLOCK: position 3×float, colour 4×byte, uv 2×float, light 2×short.
	static final int STRIDE = 28;
	private static final long COLOR = 12L, UV = 16L, LIGHT = 24L;
	//?}
	/** Face groups: -y, +y, -z, +z, -x, +x, then quads that don't face along an axis. */
	static final int GROUPS = QuadFacing.GROUPS;
	/** How far (in blocks) past a face's plane the camera may be and still count as in front. */
	static final float EPS = 0.01f;
	/** The 1.000001 scale vanilla applies to every section (BuiltChunk's model matrix). */
	private static final double SECTION_SCALE = 1.000001;
	/** Texture units for the block texture and the lightmap (GL_TEXTURE0, GL_TEXTURE1 in every 1.x). */
	private static final int TEXTURE_UNIT = GL13.GL_TEXTURE0, LIGHTMAP_UNIT = GL13.GL_TEXTURE1;

	private static boolean active;
	private static Boolean supported;
	/** Bumped whenever all regions are thrown away; slots from older generations are ignored. */
	private static int generation = 1;
	private static final Map<Long, Region> regions = new HashMap<Long, Region>();
	/** Sections whose rebuild left layers empty: (slots, bit mask of empty layers), freed on the client thread. */
	private static final ConcurrentLinkedQueue<Object[]> emptied = new ConcurrentLinkedQueue<Object[]>();
	/** The layer index that keeps the game's own path (translucent: sorted per section). */
	private static int translucentLayer = 3;

	private static ByteBuffer scratch = BufferUtils.createByteBuffer(1 << 20);
	private static final int[] counts = new int[GROUPS];
	private static final int[] cursor = new int[GROUPS];

	/** Per frame and layer: regions in the order the visible list first reaches them. */
	private static final List<Region> drawOrder = new ArrayList<Region>();
	private static int frameStamp;

	private RegionRenderer() {
	}

	// ---- state ----------------------------------------------------------------------------

	/** Whether the region path is drawing terrain right now. */
	public static boolean active() {
		return active;
	}

	/** Set once by the version adapter: which layer index is the translucent one. */
	public static void configure(int translucentLayerIndex) {
		translucentLayer = translucentLayerIndex;
	}

	/** Whether this layer index goes through the region path (everything but translucent). */
	public static boolean handles(int layer) {
		return active && layer != translucentLayer;
	}

	/** The GL features the region path needs: buffer objects (1.5) and multi-draw (1.4). */
	public static boolean supported() {
		if (supported == null) {
			ContextCapabilities caps = GLContext.getCapabilities();
			supported = caps.OpenGL15 && caps.OpenGL14;
		}
		return supported;
	}

	/**
	 * Start of terrain setup, every frame: switches paths when {@code want} changes (then
	 * {@code reload} must rebuild every section through the new path) and frees emptied layers.
	 */
	public static void frame(boolean want, Runnable reload) {
		cullChecked = false;
		want = want && supported();
		if (want != active) {
			active = want;
			org.apache.logging.log4j.LogManager.getLogger("Swoop").info("perf.renderer: region terrain drawing " + (active ? "on" : "off"));
			destroyAll();
			reload.run();
		}
		Object[] e;
		while ((e = emptied.poll()) != null) {
			Slot[] slots = (Slot[]) e[0];
			int mask = (Integer) e[1];
			for (int i = 0; i < slots.length; i++) {
				if ((mask & (1 << i)) != 0) {
					release(slots, i);
				}
			}
		}
	}

	/** Throws every region away (renderer reload, world change, module toggle). */
	public static void destroyAll() {
		for (Region r : regions.values()) {
			r.delete();
		}
		regions.clear();
		generation++;
	}

	// ---- uploads --------------------------------------------------------------------------

	/**
	 * A built section layer arrives on the client thread: store it in its region. {@code data}
	 * holds {@code vertices} quad vertices in the 28-byte block format, section-local positions;
	 * ({@code x, y, z}) is the section's block position.
	 */
	public static void upload(RegionSlots section, int layer, int x, int y, int z, ByteBuffer data, int vertices) {
		Slot[] slots = section.swoop$regionSlots();
		release(slots, layer);
		if (vertices == 0) {
			return;
		}
		Region region = region(x, y, z);
		Slot slot = new Slot(region, layer, generation);
		ByteBuffer packed = repack(data, vertices, x, y, z, region, slot);
		Page page = region.allocate(layer, vertices, slot);
		page.write(slot.offset, packed);
		slots[layer] = slot;
	}

	/**
	 * Copies the section's vertices into {@link #scratch}, grouped by facing, with positions moved
	 * into region space (vanilla's per-section scale and translation baked in).
	 */
	private static ByteBuffer repack(ByteBuffer src, int vertices, int x, int y, int z, Region region, Slot slot) {
		int bytes = vertices * STRIDE;
		if (scratch.capacity() < bytes) {
			scratch = BufferUtils.createByteBuffer(Integer.highestOneBit(bytes) << 1);
		}
		src = src.duplicate().order(ByteOrder.nativeOrder());
		int quads = vertices / 4;
		byte[] groupOf = new byte[quads];
		java.util.Arrays.fill(counts, 0);
		float[] plane = slot.plane;
		for (int g = 0; g < 6; g++) {
			plane[g] = (g & 1) == 0 ? -Float.MAX_VALUE : Float.MAX_VALUE;
		}
		double dx = x - region.x, dy = y - region.y, dz = z - region.z;
		float[] v = new float[12];
		for (int q = 0; q < quads; q++) {
			int base = q * 4 * STRIDE;
			for (int k = 0; k < 4; k++) {
				int o = base + k * STRIDE;
				v[k * 3] = place(src.getFloat(o), dx);
				v[k * 3 + 1] = place(src.getFloat(o + 4), dy);
				v[k * 3 + 2] = place(src.getFloat(o + 8), dz);
			}
			int g = QuadFacing.of(v);
			groupOf[q] = (byte) g;
			counts[g] += 4;
			if (g < 6) {
				float c = v[QuadFacing.axis(g)];
				// Negative-facing groups are seen from below their highest plane, positive ones
				// from above their lowest.
				if (QuadFacing.keepsMax(g)) {
					plane[g] = Math.max(plane[g], c);
				} else {
					plane[g] = Math.min(plane[g], c);
				}
			}
		}
		int start = 0;
		for (int g = 0; g < GROUPS; g++) {
			cursor[g] = start;
			slot.count[g] = counts[g];
			start += counts[g];
		}
		scratch.clear();
		ByteBuffer out = scratch.duplicate().order(ByteOrder.nativeOrder());
		for (int q = 0; q < quads; q++) {
			int g = groupOf[q];
			int dst = cursor[g] * STRIDE;
			cursor[g] += 4;
			int base = q * 4 * STRIDE;
			for (int k = 0; k < 4; k++) {
				int o = base + k * STRIDE;
				int d = dst + k * STRIDE;
				out.putFloat(d, place(src.getFloat(o), dx));
				out.putFloat(d + 4, place(src.getFloat(o + 4), dy));
				out.putFloat(d + 8, place(src.getFloat(o + 8), dz));
				for (int b = 12; b < STRIDE; b += 4) {
					out.putInt(d + b, src.getInt(o + b));
				}
			}
		}
		out.position(0).limit(bytes);
		return out;
	}

	/** Section-local coordinate to region space, as vanilla's section matrix would place it. */
	private static float place(float local, double sectionOffset) {
		return (float) ((local + 8.0) * SECTION_SCALE - 8.0 + sectionOffset);
	}


	// ---- freeing --------------------------------------------------------------------------

	/** The section moved or was deleted: its stored geometry is no longer valid. */
	public static void free(RegionSlots section) {
		Slot[] slots = section.swoop$regionSlots();
		for (int i = 0; i < slots.length; i++) {
			release(slots, i);
		}
	}

	/**
	 * A rebuild finished (any thread): the layers in {@code emptyMask} (bit per layer index) came
	 * out empty, so their old geometry is freed on the client thread.
	 */
	public static void rebuilt(RegionSlots section, int emptyMask) {
		if (active && emptyMask != 0) {
			emptied.add(new Object[] {section.swoop$regionSlots(), emptyMask});
		}
	}

	private static void release(Slot[] slots, int layer) {
		Slot s = slots[layer];
		if (s == null) {
			return;
		}
		slots[layer] = null;
		if (s.generation == generation && s.page != null) {
			s.page.free(s);
			Region r = s.region;
			if (r.isEmpty()) {
				r.delete();
				regions.remove(r.key);
			}
		}
	}

	private static Region region(int x, int y, int z) {
		int rx = Math.floorDiv(x, RX * 16) * RX * 16;
		int ry = Math.floorDiv(y, RY * 16) * RY * 16;
		int rz = Math.floorDiv(z, RZ * 16) * RZ * 16;
		long key = ((long) (rx >> 4) & 0x3FFFFF) << 42 | ((long) (ry >> 4) & 0xFFFFF) << 22 | ((long) (rz >> 4) & 0x3FFFFF);
		Region r = regions.get(key);
		if (r == null) {
			r = new Region(key, rx, ry, rz);
			regions.put(key, r);
		}
		return r;
	}

	// ---- drawing --------------------------------------------------------------------------

	/**
	 * Draws one layer for the visible sections vanilla collected (in its order: nearest first for
	 * solid and cutout layers). Called from the chunk render manager in place of its own loop.
	 */
	public static void render(List<?> visible, int li, double viewX, double viewY, double viewZ, boolean faceCulling,
			boolean arraysEnabled) {
		frameStamp++;
		drawOrder.clear();
		boolean cullFaces = faceCulling && backFacesCulled();
		for (int i = 0, n = visible.size(); i < n; i++) {
			Slot s = ((RegionSlots) visible.get(i)).swoop$regionSlots()[li];
			if (s == null || s.generation != generation || s.page == null) {
				continue;
			}
			Region r = s.region;
			if (r.stamp != frameStamp) {
				r.stamp = frameStamp;
				r.beginFrame();
				drawOrder.add(r);
			}
			if (cullFaces) {
				float cx = (float) (viewX - r.x), cy = (float) (viewY - r.y), cz = (float) (viewZ - r.z);
				s.page.queueVisible(s, cx, cy, cz);
			} else {
				s.page.queue(s.offset, s.total());
			}
		}
		if (drawOrder.isEmpty()) {
			return;
		}
		// The game may already have the vertex arrays enabled (1.8.9 does with its VBO option on).
		boolean states = !arraysEnabled;
		if (states) {
			enableArrays();
		}
		for (int i = 0, n = drawOrder.size(); i < n; i++) {
			Region r = drawOrder.get(i);
			//? if <1.8 {
			/*// 1.7.10 has no GlStateManager (and Swoop's stand-in is in Swoop Core, which this jar can't use).
			GL11.glPushMatrix();
			GL11.glTranslatef((float) (r.x - viewX), (float) (r.y - viewY), (float) (r.z - viewZ));
			r.draw(li);
			GL11.glPopMatrix();
			*///?} else {
			GlStateManager.pushMatrix();
			GlStateManager.translate((float) (r.x - viewX), (float) (r.y - viewY), (float) (r.z - viewZ));
			r.draw(li);
			GlStateManager.popMatrix();
			//?}
		}
		GL15.glBindBuffer(GL15.GL_ARRAY_BUFFER, 0);
		if (states) {
			disableArrays();
		}
	}

	private static boolean cullChecked;
	private static boolean culled;

	/**
	 * Face groups can only be skipped while GL throws back faces away (counter-clockwise front).
	 * The game always does for terrain, so this only guards against other mods: asked once per
	 * world pass, not for each layer.
	 */
	private static boolean backFacesCulled() {
		if (!cullChecked) {
			cullChecked = true;
			culled = GL11.glIsEnabled(GL11.GL_CULL_FACE)
					&& GL11.glGetInteger(GL11.GL_CULL_FACE_MODE) == GL11.GL_BACK
					&& GL11.glGetInteger(GL11.GL_FRONT_FACE) == GL11.GL_CCW;
		}
		return culled;
	}

	static void setPointers() {
		GL11.glVertexPointer(3, GL11.GL_FLOAT, STRIDE, 0L);
		GL11.glColorPointer(4, GL11.GL_UNSIGNED_BYTE, STRIDE, COLOR);
		GL11.glTexCoordPointer(2, GL11.GL_FLOAT, STRIDE, UV);
		GL13.glClientActiveTexture(LIGHTMAP_UNIT);
		GL11.glTexCoordPointer(2, GL11.GL_SHORT, STRIDE, LIGHT);
		GL13.glClientActiveTexture(TEXTURE_UNIT);
	}

	static void multiDraw(IntBuffer first, IntBuffer count) {
		GL14.glMultiDrawArrays(GL11.GL_QUADS, first, count);
	}

	private static void enableArrays() {
		GL11.glEnableClientState(GL11.GL_VERTEX_ARRAY);
		GL13.glClientActiveTexture(TEXTURE_UNIT);
		GL11.glEnableClientState(GL11.GL_TEXTURE_COORD_ARRAY);
		GL13.glClientActiveTexture(LIGHTMAP_UNIT);
		GL11.glEnableClientState(GL11.GL_TEXTURE_COORD_ARRAY);
		GL13.glClientActiveTexture(TEXTURE_UNIT);
		GL11.glEnableClientState(GL11.GL_COLOR_ARRAY);
	}

	private static void disableArrays() {
		GL11.glDisableClientState(GL11.GL_VERTEX_ARRAY);
		GL13.glClientActiveTexture(TEXTURE_UNIT);
		GL11.glDisableClientState(GL11.GL_TEXTURE_COORD_ARRAY);
		GL13.glClientActiveTexture(LIGHTMAP_UNIT);
		GL11.glDisableClientState(GL11.GL_TEXTURE_COORD_ARRAY);
		GL13.glClientActiveTexture(TEXTURE_UNIT);
		GL11.glDisableClientState(GL11.GL_COLOR_ARRAY);
	}

	// ---- stats (Better F3, docs) ------------------------------------------------------------

	/** Buffers created and not deleted: 0 once the path is off (leak check). */
	public static int liveBuffers() {
		return Page.liveBuffers;
	}

	/** "R regions, P buffers (L live), M MB": for logs and the debug screen. */
	public static String stats() {
		int pages = 0;
		long bytes = 0;
		for (Region r : regions.values()) {
			pages += r.pageCount();
			bytes += r.bytes();
		}
		return regions.size() + " regions, " + pages + " buffers (" + Page.liveBuffers + " live), " + (bytes >> 20) + " MB";
	}
}
