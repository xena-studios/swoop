package com.swoopclient.mc.perf.render;

import com.swoopclient.common.render.QuadFacing;
import com.swoopclient.common.render.RunAllocator;
import org.lwjgl.BufferUtils;
import org.lwjgl.opengl.GL15;

import java.nio.ByteBuffer;
import java.nio.IntBuffer;

/**
 * One fixed-size vertex buffer inside a region, shared by many section slices. Free space is a
 * {@link RunAllocator} (first fit, neighbours merged on free); a page never grows, a region just
 * adds another, so nothing ever has to be read back from the GPU.
 */
final class Page {
	/** 64k vertices (1.75 MB): about a dense region's worth of one layer. */
	static final int DEFAULT_VERTICES = 1 << 16;

	/** Buffers created and not yet deleted, for leak checks. */
	static int liveBuffers;

	final int capacity;
	private int vbo;
	private final RunAllocator space;
	int live;

	// Draw queue for the current frame.
	private IntBuffer first = BufferUtils.createIntBuffer(64);
	private IntBuffer counts = BufferUtils.createIntBuffer(64);
	private int queued;
	private int runStart = -1, runLength;

	Page(int capacity) {
		this.capacity = capacity;
		vbo = GL15.glGenBuffers();
		liveBuffers++;
		GL15.glBindBuffer(GL15.GL_ARRAY_BUFFER, vbo);
		GL15.glBufferData(GL15.GL_ARRAY_BUFFER, (long) capacity * RegionRenderer.STRIDE, GL15.GL_STATIC_DRAW);
		GL15.glBindBuffer(GL15.GL_ARRAY_BUFFER, 0);
		space = new RunAllocator(capacity);
	}

	/** First vertex of a free run of {@code n} vertices, or -1 when none fits. */
	int allocate(int n) {
		return space.allocate(n);
	}

	void free(Slot slot) {
		space.free(slot.offset, slot.total());
		slot.page = null;
		live--;
		slot.region.prune(this);
	}

	void write(int vertexOffset, ByteBuffer data) {
		GL15.glBindBuffer(GL15.GL_ARRAY_BUFFER, vbo);
		GL15.glBufferSubData(GL15.GL_ARRAY_BUFFER, (long) vertexOffset * RegionRenderer.STRIDE, data);
		GL15.glBindBuffer(GL15.GL_ARRAY_BUFFER, 0);
	}

	void reset() {
		queued = 0;
		runStart = -1;
		runLength = 0;
		first.clear();
		counts.clear();
	}

	/** Queues a range, joining it to the previous one when they touch. */
	void queue(int start, int n) {
		if (n == 0) {
			return;
		}
		if (runStart >= 0 && runStart + runLength == start) {
			runLength += n;
			return;
		}
		flushRun();
		runStart = start;
		runLength = n;
	}

	/** Queues the slot's face groups that can face the camera. */
	void queueVisible(Slot s, float cx, float cy, float cz) {
		int at = s.offset;
		for (int g = 0; g < RegionRenderer.GROUPS; g++) {
			int n = s.count[g];
			if (n > 0 && (g == 6 || QuadFacing.visible(g, s.plane[g], cx, cy, cz, RegionRenderer.EPS))) {
				queue(at, n);
			}
			at += n;
		}
	}

	private void flushRun() {
		if (runStart < 0) {
			return;
		}
		if (queued == first.capacity()) {
			first = grow(first);
			counts = grow(counts);
		}
		first.put(queued, runStart);
		counts.put(queued, runLength);
		queued++;
		runStart = -1;
		runLength = 0;
	}

	private static IntBuffer grow(IntBuffer b) {
		IntBuffer n = BufferUtils.createIntBuffer(b.capacity() * 2);
		b.position(0).limit(b.capacity());
		n.put(b);
		n.clear();
		return n;
	}

	void draw() {
		flushRun();
		if (queued == 0) {
			return;
		}
		GL15.glBindBuffer(GL15.GL_ARRAY_BUFFER, vbo);
		RegionRenderer.setPointers();
		first.position(0).limit(queued);
		counts.position(0).limit(queued);
		RegionRenderer.multiDraw(first, counts);
		first.clear();
		counts.clear();
		queued = 0;
	}

	void delete() {
		if (vbo != 0) {
			GL15.glDeleteBuffers(vbo);
			vbo = 0;
			liveBuffers--;
		}
	}
}
