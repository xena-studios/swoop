package com.swoopclient.mc.compat;

/** 1.8.2's Tessellator shape over 1.8's (see {@link BufferBuilder}). */
public final class Tessellator {
	private static final Tessellator INSTANCE = new Tessellator();
	private final BufferBuilder buffer = new BufferBuilder(net.minecraft.client.render.Tessellator.getInstance().getBuffer());

	private Tessellator() {
	}

	public static Tessellator getInstance() {
		return INSTANCE;
	}

	public BufferBuilder getBuffer() {
		return buffer;
	}

	public void draw() {
		net.minecraft.client.render.Tessellator.getInstance().method_9927();
	}
}
