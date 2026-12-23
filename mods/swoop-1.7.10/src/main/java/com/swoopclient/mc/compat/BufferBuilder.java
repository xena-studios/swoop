package com.swoopclient.mc.compat;

/**
 * 1.8's vertex builder over 1.7.10's Tessellator, for the 1.8.9 sources (swoopReplace in
 * build.gradle points their imports here). 1.8 takes a vertex's parts in a chain ending in
 * {@link #next()}; 1.7.10 takes the texture, colour and normal first and the position last, so
 * the parts are held until {@code next()}.
 */
public final class BufferBuilder {
	private final net.minecraft.client.render.Tessellator tess;
	private double x;
	private double y;
	private double z;
	private double u;
	private double v;
	private boolean texture;
	private int r;
	private int g;
	private int b;
	private int a;
	private boolean color;
	private float nx;
	private float ny;
	private float nz;
	private boolean normal;
	private int light;
	private boolean lit;

	BufferBuilder(net.minecraft.client.render.Tessellator tess) {
		this.tess = tess;
	}

	/** {@code format} is one of {@link VertexFormats}; 1.7.10 works out the format from what's given. */
	public void begin(int mode, Object format) {
		tess.begin(mode);
	}

	public BufferBuilder vertex(double x, double y, double z) {
		this.x = x;
		this.y = y;
		this.z = z;
		return this;
	}

	public BufferBuilder texture(double u, double v) {
		this.u = u;
		this.v = v;
		texture = true;
		return this;
	}

	public BufferBuilder color(float r, float g, float b, float a) {
		return color((int) (r * 255.0F), (int) (g * 255.0F), (int) (b * 255.0F), (int) (a * 255.0F));
	}

	public BufferBuilder color(int r, int g, int b, int a) {
		this.r = r;
		this.g = g;
		this.b = b;
		this.a = a;
		color = true;
		return this;
	}

	public BufferBuilder normal(float x, float y, float z) {
		nx = x;
		ny = y;
		nz = z;
		normal = true;
		return this;
	}

	public BufferBuilder light(int u, int v) {
		light = v << 16 | u;
		lit = true;
		return this;
	}

	public void next() {
		if (texture) {
			tess.texture(u, v);
		}
		if (color) {
			tess.color(r, g, b, a);
		}
		if (normal) {
			tess.normal(nx, ny, nz);
		}
		if (lit) {
			tess.setLight(light);
		}
		tess.vertex(x, y, z);
		texture = color = normal = lit = false;
	}
}
