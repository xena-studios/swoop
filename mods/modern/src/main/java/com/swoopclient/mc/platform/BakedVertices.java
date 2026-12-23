package com.swoopclient.mc.platform;

//? if >=26.4 {
import com.mojang.blaze3d.vertex.BufferBuilder;
import com.mojang.blaze3d.vertex.ByteBufferBuilder;
import com.mojang.blaze3d.vertex.MeshData;
import com.mojang.blaze3d.vertex.VertexConsumer;
import com.mojang.blaze3d.vertex.VertexFormat;
import com.mojang.renderpearl.api.pipeline.PrimitiveTopology;
import org.lwjgl.system.MemoryUtil;

import java.lang.invoke.MethodHandle;
import java.lang.invoke.MethodHandles;
import java.lang.invoke.MethodType;
import java.nio.ByteOrder;
import java.nio.IntBuffer;
import java.util.function.Consumer;
//?}

/**
 * Quads exactly as the game wrote them into its vertex buffer, kept to be copied into the next
 * frames' buffers in one go instead of being written again value by value.
 */
final class BakedVertices {
	//? if >=26.4 {
	/** BufferBuilder's own way of starting a vertex, and the fields that go with it. */
	private static final MethodHandle BEGIN;
	private static final MethodHandle BUFFER;
	private static final MethodHandle COUNT;
	private static final MethodHandle SET_COUNT;
	private static final MethodHandle FORMAT;
	static {
		MethodHandle[] h = new MethodHandle[5];
		try {
			MethodHandles.Lookup l = MethodHandles.privateLookupIn(BufferBuilder.class, MethodHandles.lookup());
			h[0] = l.findVirtual(BufferBuilder.class, "beginVertex", MethodType.methodType(long.class));
			h[1] = l.findGetter(BufferBuilder.class, "buffer", ByteBufferBuilder.class);
			h[2] = l.findGetter(BufferBuilder.class, "vertices", int.class);
			h[3] = l.findSetter(BufferBuilder.class, "vertices", int.class);
			h[4] = l.findGetter(BufferBuilder.class, "format", VertexFormat.class);
		} catch (ReflectiveOperationException | RuntimeException e) {
			h = new MethodHandle[5]; // renamed: everything is written the plain way
		}
		BEGIN = h[0];
		BUFFER = h[1];
		COUNT = h[2];
		SET_COUNT = h[3];
		FORMAT = h[4];
	}

	private final VertexFormat format;
	private final int[] data;
	private final int vertices;

	private BakedVertices(VertexFormat format, int[] data) {
		this.format = format;
		this.data = data;
		this.vertices = data.length * 4 / format.getVertexSize();
	}

	static boolean usable(VertexConsumer out) {
		return BEGIN != null && out.getClass() == BufferBuilder.class;
	}

	/** What {@code draw} writes into a buffer like {@code out}, or null when there's nothing to keep. */
	static BakedVertices of(VertexConsumer out, Consumer<VertexConsumer> draw) {
		try (ByteBufferBuilder memory = new ByteBufferBuilder(4096)) {
			VertexFormat format = (VertexFormat) FORMAT.invokeExact((BufferBuilder) out);
			BufferBuilder builder = new BufferBuilder(memory, PrimitiveTopology.QUADS, format);
			draw.accept(builder);
			try (MeshData mesh = builder.build()) {
				if (mesh == null || format.getVertexSize() % 4 != 0) {
					return null;
				}
				IntBuffer ints = mesh.vertexBuffer().order(ByteOrder.nativeOrder()).asIntBuffer();
				int[] data = new int[ints.remaining()];
				ints.get(data);
				return new BakedVertices(format, data);
			}
		} catch (RuntimeException | Error e) {
			throw e;
		} catch (Throwable t) {
			throw new IllegalStateException(t);
		}
	}

	/** False (nothing written) when {@code out} is another kind of buffer than the one this was made for. */
	boolean copyTo(VertexConsumer out) {
		if (out.getClass() != BufferBuilder.class) {
			return false;
		}
		BufferBuilder to = (BufferBuilder) out;
		try {
			if ((VertexFormat) FORMAT.invokeExact(to) != format) {
				return false;
			}
			int size = format.getVertexSize();
			long at = (long) BEGIN.invokeExact(to); // finishes the vertex before, checks the buffer is open
			if (vertices > 1) {
				// Right after the first one; growing the buffer may have moved both.
				at = ((ByteBufferBuilder) BUFFER.invokeExact(to)).reserve((vertices - 1) * size) - size;
				SET_COUNT.invokeExact(to, (int) COUNT.invokeExact(to) + vertices - 1);
			}
			MemoryUtil.memIntBuffer(at, data.length).put(data);
			return true;
		} catch (RuntimeException | Error e) {
			throw e;
		} catch (Throwable t) {
			throw new IllegalStateException(t);
		}
	}
	//?} else {
	/*private BakedVertices() {
	}
	*///?}
}
