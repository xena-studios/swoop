package com.swoopclient.mc.compat;

/**
 * 1.8.2's vertex builder over 1.8's, for the 1.8.9 sources (swoopReplace in build.gradle points
 * their imports here; the 1.7.10 build has the same stand-ins over 1.7.10's Tessellator). 1.8.2
 * takes a vertex's parts in a chain ending in {@link #next()}; 1.8 and 1.8.1 take the texture,
 * colour, normal and light first and the position last, and work the vertex format out from what
 * was given, so the parts are held until {@code next()}.
 */
public final class BufferBuilder {
	private final net.minecraft.client.render.BufferBuilder buffer;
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

	BufferBuilder(net.minecraft.client.render.BufferBuilder buffer) {
		this.buffer = buffer;
	}

	/** {@code format} is one of {@link VertexFormats}; 1.8 works the format out from what's given. */
	public void begin(int mode, Object format) {
		buffer.method_9737(mode); // startDrawing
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
			buffer.method_21799(u, v); // setTextureUV
		}
		if (color) {
			buffer.method_21805(r, g, b, a); // setColorRGBA
		}
		if (normal) {
			buffer.method_21808(nx, ny, nz); // setNormal
		}
		if (lit) {
			buffer.method_21804(light); // setBrightness
		}
		buffer.method_9742(x, y, z); // addVertex
		texture = color = normal = lit = false;
	}
}
