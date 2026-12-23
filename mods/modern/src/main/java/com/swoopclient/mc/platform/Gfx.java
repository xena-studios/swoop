package com.swoopclient.mc.platform;

import net.minecraft.client.gui.Font;
//? if >=26 {
import net.minecraft.client.gui.GuiGraphicsExtractor;
//?}
//? if >=1.21.2 {
//? if >=1.21.11 {
import net.minecraft.resources.Identifier;
//?} else {
/*import net.minecraft.resources.ResourceLocation;
*///?}
//?}
//? if >=26.4 {
import com.mojang.blaze3d.vertex.VertexConsumer;
import net.minecraft.client.gui.GuiPipeline;
import net.minecraft.client.gui.navigation.ScreenRectangle;
import net.minecraft.client.gui.render.TextureSetup;
import net.minecraft.client.renderer.state.gui.GuiElementRenderState;
import net.minecraft.client.renderer.state.gui.GuiRenderState;
import net.minecraft.client.renderer.state.gui.GuiTextRenderState;
import net.minecraft.locale.Language;
import net.minecraft.network.chat.FormattedText;
import net.minecraft.util.FormattedCharSequence;
import net.minecraft.util.Mth;
import org.joml.Matrix3x2f;
import org.joml.Matrix3x2fc;
import org.joml.Vector2f;

import java.lang.invoke.MethodHandle;
import java.lang.invoke.MethodHandles;
import java.lang.invoke.MethodType;
//?} else if >=1.21.6 {
/*import net.minecraft.client.renderer.RenderPipelines;
*///?} else if <1.16 {
/*import net.minecraft.client.gui.GuiComponent;
import net.minecraft.resources.ResourceLocation;
*///?} else if <1.20 {
/*import com.mojang.blaze3d.systems.RenderSystem;
import com.mojang.blaze3d.vertex.PoseStack;
import net.minecraft.client.gui.GuiComponent;
import net.minecraft.resources.ResourceLocation;
*///?} else {
/*import com.mojang.blaze3d.systems.RenderSystem;
import net.minecraft.resources.ResourceLocation;
*///?}
//? if <26 && >=1.20 {
/*import net.minecraft.client.gui.GuiGraphics;
*///?}

/**
 * Swoop's 2D drawing surface for the current frame: the game's GUI graphics object, wrapped
 * so screens and HUD code draw the same way on every version. Set with {@link #begin} by the
 * hook that's drawing (a screen, the HUD), cleared with {@link #end}.
 */
public final class Gfx {
	//? if >=26 {
	private static GuiGraphicsExtractor g;
	//?} else if <1.16 {
	/*/^* Before 1.16 GUI code draws through the GL matrix stack: there's no graphics object, only this marker. ^/
	public static final Object GL = new Object();
	private static Object g;
	*///?} else if <1.20 {
	/*private static PoseStack g;
	*///?} else {
	/*private static GuiGraphics g;
	*///?}

	private Gfx() {
	}

	//? if >=26 {
	public static void begin(GuiGraphicsExtractor graphics) {
		release();
		g = graphics;
	}
	//?} else if <1.16 {
	/*public static void begin(Object graphics) {
		release();
		g = graphics;
	}
	*///?} else if <1.20 {
	/*public static void begin(PoseStack graphics) {
		release();
		g = graphics;
	}
	*///?} else {
	/*public static void begin(GuiGraphics graphics) {
		release();
		g = graphics;
	}
	*///?}

	public static void end() {
		release();
		g = null;
	}

	/** The graphics in use, to put back with {@link #restore} after drawing inside another hook. */
	public static Object save() {
		return g;
	}

	public static void restore(Object saved) {
		release();
		//? if >=26 {
		g = (GuiGraphicsExtractor) saved;
		//?} else if <1.16 {
		/*g = saved;
		*///?} else if <1.20 {
		/*g = (PoseStack) saved;
		*///?} else {
		/*g = (GuiGraphics) saved;
		*///?}
	}

	/** Draw what follows above everything drawn so far this frame (26.x strata; no-op before). */
	public static void above() {
		flush();
		//? if >=1.21.6 {
		g.nextStratum();
		//?}
	}

	/** 26.x: blur everything drawn before this point of the frame (vanilla's menu blur; once per frame). */
	public static void blurBelow() {
		flush();
		//? if >=1.21.6 {
		g.blurBeforeThisStratum();
		//?} else if >=1.21.2 {
		/*// Vanilla's own menu blur: blurs the main target, so draw what's queued first.
		g.flush();
		Mc.client().gameRenderer.processBlurEffect();
		*///?}
	}

	public static boolean active() {
		return g != null;
	}

	public static void push() {
		//? if >=1.21.6 {
		g.pose().pushMatrix();
		//?} else if <1.16 {
		/*Old.pushMatrix();
		*///?} else if <1.20 {
		/*g.pushPose();
		*///?} else {
		/*g.pose().pushPose();
		*///?}
	}

	public static void pop() {
		//? if >=1.21.6 {
		g.pose().popMatrix();
		//?} else if <1.16 {
		/*Old.popMatrix();
		*///?} else if <1.20 {
		/*g.popPose();
		*///?} else {
		/*g.pose().popPose();
		*///?}
	}

	public static void translate(float x, float y) {
		//? if >=1.21.6 {
		g.pose().translate(x, y);
		//?} else if <1.16 {
		/*Old.translate(x, y);
		*///?} else if <1.20 {
		/*g.translate(x, y, 0);
		*///?} else {
		/*g.pose().translate(x, y, 0);
		*///?}
	}

	public static void scale(float sx, float sy) {
		//? if >=1.21.6 {
		g.pose().scale(sx, sy);
		//?} else if <1.16 {
		/*Old.scale(sx, sy);
		*///?} else if <1.20 {
		/*g.scale(sx, sy, 1);
		*///?} else {
		/*g.pose().scale(sx, sy, 1);
		*///?}
	}

	/** Turn what follows by {@code radians}, clockwise on screen. Does nothing before 1.16. */
	public static void rotate(float radians) {
		//? if >=1.21.6 {
		g.pose().rotate(radians);
		//?} else if <1.16 {
		/*// no turn: the bird flies in level
		*///?} else if <1.19.3 {
		/*g.mulPose(com.mojang.math.Vector3f.ZP.rotation(radians));
		*///?} else if <1.20 {
		/*g.mulPose(com.mojang.math.Axis.ZP.rotation(radians));
		*///?} else {
		/*g.pose().mulPose(com.mojang.math.Axis.ZP.rotation(radians));
		*///?}
	}

	/**
	 * Where (0, 0) of what's drawn next lands, in GUI pixels: the translation of the transform in
	 * use. A toast reads it to know where the game put it, so it can be clicked. Before 1.20 the
	 * game moves toasts with the GL matrix (1.16 and before) or the model-view stack (1.17 to
	 * 1.19), so those count too.
	 */
	public static float[] origin() {
		//? if >=1.21.6 {
		return new float[] {g.pose().m20(), g.pose().m21()};
		//?} else if >=1.20 {
		/*org.joml.Matrix4f m = g.pose().last().pose();
		return new float[] {m.m30(), m.m31()};
		*///?} else if >=1.19.3 {
		/*org.joml.Matrix4f m = g.last().pose();
		org.joml.Matrix4f v = RenderSystem.getModelViewStack().last().pose();
		return new float[] {m.m30() + v.m30(), m.m31() + v.m31()};
		*///?} else if >=1.17 {
		/*float[] m = translation(g.last().pose());
		float[] v = translation(RenderSystem.getModelViewStack().last().pose());
		return new float[] {m[0] + v[0], m[1] + v[1]};
		*///?} else if >=1.16 {
		/*float[] m = translation(g.last().pose());
		float[] v = glTranslation();
		return new float[] {m[0] + v[0], m[1] + v[1]};
		*///?} else {
		/*return glTranslation();
		*///?}
	}

	//? if >=1.16 && <1.19.3 {
	/*private static float[] translation(com.mojang.math.Matrix4f m) {
		java.nio.FloatBuffer b = java.nio.FloatBuffer.allocate(16);
		m.store(b); // column by column: the translation is 12 and 13
		return new float[] {b.get(12), b.get(13)};
	}
	*///?}

	//? if <1.17 {
	/*private static final java.nio.FloatBuffer GL_MATRIX = org.lwjgl.BufferUtils.createFloatBuffer(16);

	private static float[] glTranslation() {
		GL_MATRIX.clear();
		org.lwjgl.opengl.GL11.glGetFloatv(org.lwjgl.opengl.GL11.GL_MODELVIEW_MATRIX, GL_MATRIX);
		return new float[] {GL_MATRIX.get(12), GL_MATRIX.get(13)};
	}
	*///?}

	/** A filled rectangle from (x1, y1) to (x2, y2), ARGB. */
	public static void fill(int x1, int y1, int x2, int y2, int argb) {
		//? if >=26.4 {
		if (batching && batchFill(x1, y1, x2, y2, argb)) {
			return;
		}
		//?}
		//? if <1.16 {
		/*GuiComponent.fill(x1, y1, x2, y2, argb);
		*///?} else if <1.20 {
		/*GuiComponent.fill(g, x1, y1, x2, y2, argb);
		*///?} else {
		g.fill(x1, y1, x2, y2, argb);
		//?}
	}

	/** A vertical gradient, ARGB top to bottom. */
	public static void gradient(int x1, int y1, int x2, int y2, int top, int bottom) {
		flush();
		//? if <1.16 {
		/*Old.INSTANCE.gradient(x1, y1, x2, y2, top, bottom);
		*///?} else if <1.20 {
		/*Old.INSTANCE.gradient(g, x1, y1, x2, y2, top, bottom);
		*///?} else {
		g.fillGradient(x1, y1, x2, y2, top, bottom);
		//?}
	}

	public static void text(Font font, String s, int x, int y, int argb, boolean shadow) {
		//? if >=26.4 {
		if (memo != null && memoText(font, s, x, y, argb, shadow)) {
			return;
		}
		flush();
		g.text(font, s, x, y, argb, shadow);
		//?} else if >=26 {
		/*g.text(font, s, x, y, argb, shadow);
		*///?} else if <1.16 {
		/*if (shadow) {
			font.drawShadow(s, x, y, argb);
		} else {
			font.draw(s, x, y, argb);
		}
		*///?} else if <1.20 {
		/*if (shadow) {
			font.drawShadow(g, s, x, y, argb);
		} else {
			font.draw(g, s, x, y, argb);
		}
		*///?} else {
		/*g.drawString(font, s, x, y, argb, shadow);
		*///?}
	}

	/** Text at a fractional position (translates for the remainder). */
	public static void text(Font font, String s, float x, float y, int argb, boolean shadow) {
		int ix = (int) Math.floor(x);
		int iy = (int) Math.floor(y);
		float fx = x - ix;
		float fy = y - iy;
		if (fx == 0 && fy == 0) {
			text(font, s, ix, iy, argb, shadow);
			return;
		}
		push();
		translate(fx, fy);
		text(font, s, ix, iy, argb, shadow);
		pop();
	}

	/** Clip drawing to a rectangle in GUI pixels, until {@link #noScissor}. */
	public static void scissor(int x1, int y1, int x2, int y2) {
		flush();
		//? if <1.20 {
		/*Old.scissor(x1, y1, x2, y2);
		*///?} else {
		g.enableScissor(x1, y1, x2, y2);
		//?}
	}

	public static void noScissor() {
		flush();
		//? if <1.20 {
		/*Old.noScissor();
		*///?} else {
		g.disableScissor();
		//?}
	}

	/**
	 * A region of a Swoop texture (assets/swoop/textures/...) drawn at w×h, tinted ARGB.
	 * {@code u, v, rw, rh} pick the region in a {@code tw×th} texture.
	 */
	public static void texture(String path, int x, int y, int w, int h, float u, float v, int rw, int rh, int tw, int th, int tint) {
		//? if >=26.4 {
		if (batching && batchTexture(path, x, y, w, h, u, v, rw, rh, tw, th, tint)) {
			return;
		}
		//?}
		flush();
		//? if >=26.4 {
		Identifier id = Mc.id(path);
		g.blit(GuiPipeline.TEXTURED, id, x, y, u, v, w, h, rw, rh, tw, th, tint);
		//?} else if >=1.21.6 {
		/*g.blit(RenderPipelines.GUI_TEXTURED, Mc.id(path), x, y, u, v, w, h, rw, rh, tw, th, tint);
		*///?} else if >=1.21.2 {
		/*g.blit(net.minecraft.client.renderer.RenderType::guiTextured, Mc.id(path), x, y, u, v, w, h, rw, rh, tw, th, tint);
		*///?} else if <1.16 {
		/*ResourceLocation id = Mc.id(path);
		Old.bind(id);
		Old.enableBlend();
		Old.color((tint >> 16 & 255) / 255f, (tint >> 8 & 255) / 255f, (tint & 255) / 255f, (tint >>> 24) / 255f);
		//? if >=1.14 {
		GuiComponent.blit(x, y, w, h, u, v, rw, rh, tw, th);
		//?} else {
		/^GuiComponent.blit(x, y, (float) u, (float) v, rw, rh, w, h, tw, th); // 1.13: u, v before the sizes
		^///?}
		Old.color(1, 1, 1, 1);
		*///?} else if <1.20 {
		/*ResourceLocation id = Mc.id(path);
		Old.bind(id);
		RenderSystem.enableBlend();
		Old.color((tint >> 16 & 255) / 255f, (tint >> 8 & 255) / 255f, (tint & 255) / 255f, (tint >>> 24) / 255f);
		GuiComponent.blit(g, x, y, w, h, u, v, rw, rh, tw, th);
		Old.color(1, 1, 1, 1);
		*///?} else {
		/*ResourceLocation id = Mc.id(path);
		RenderSystem.enableBlend();
		RenderSystem.setShaderColor((tint >> 16 & 255) / 255f, (tint >> 8 & 255) / 255f, (tint & 255) / 255f, (tint >>> 24) / 255f);
		g.blit(id, x, y, w, h, u, v, rw, rh, tw, th);
		RenderSystem.setShaderColor(1, 1, 1, 1);
		*///?}
	}

	/**
	 * A vanilla button face from the active resource pack (Classic theme), {@code state}
	 * 0 disabled, 1 normal, 2 hovered. Stretches like vanilla's own buttons.
	 */
	public static void vanillaButton(int x, int y, int w, int h, int state) {
		flush();
		//? if >=1.20.2 {
		String sprite = state == 0 ? "widget/button_disabled" : state == 2 ? "widget/button_highlighted" : "widget/button";
		//?}
		//? if >=26.4 {
		g.blitSprite(GuiPipeline.TEXTURED, Identifier.withDefaultNamespace(sprite), x, y, w, h);
		//?} else if >=1.21.6 {
		/*//? if >=1.21.11 {
		g.blitSprite(RenderPipelines.GUI_TEXTURED, Identifier.withDefaultNamespace(sprite), x, y, w, h);
		//?} else {
		/^g.blitSprite(RenderPipelines.GUI_TEXTURED, ResourceLocation.withDefaultNamespace(sprite), x, y, w, h);
		^///?}
		*///?} else if >=1.21.2 {
		/*g.blitSprite(net.minecraft.client.renderer.RenderType::guiTextured, ResourceLocation.withDefaultNamespace(sprite), x, y, w, h);
		*///?} else if >=1.20.2 {
		/*RenderSystem.enableBlend();
		g.blitSprite(net.minecraft.resources.ResourceLocation.tryParse(sprite), x, y, w, h);
		*///?} else if <1.16 {
		/*Old.bind(new net.minecraft.resources.ResourceLocation("textures/gui/widgets.png"));
		Old.enableBlend();
		Old.color(1, 1, 1, 1);
		int v0 = 46 + state * 20;
		int hw = w / 2;
		int hh = h / 2;
		GuiComponent.blit(x, y, 0, v0, hw, hh, 256, 256);
		GuiComponent.blit(x + hw, y, 200 - (w - hw), v0, w - hw, hh, 256, 256);
		GuiComponent.blit(x, y + hh, 0, v0 + 20 - (h - hh), hw, h - hh, 256, 256);
		GuiComponent.blit(x + hw, y + hh, 200 - (w - hw), v0 + 20 - (h - hh), w - hw, h - hh, 256, 256);
		*///?} else if <1.20 {
		/*Old.bind(net.minecraft.client.gui.components.AbstractWidget.WIDGETS_LOCATION);
		RenderSystem.enableBlend();
		Old.color(1, 1, 1, 1);
		// Vanilla's two halves (left 0..w/2 and right 200-w/2..200), top and bottom halves likewise.
		int v0 = 46 + state * 20;
		int hw = w / 2;
		int hh = h / 2;
		GuiComponent.blit(g, x, y, 0, v0, hw, hh, 256, 256);
		GuiComponent.blit(g, x + hw, y, 200 - (w - hw), v0, w - hw, hh, 256, 256);
		GuiComponent.blit(g, x, y + hh, 0, v0 + 20 - (h - hh), hw, h - hh, 256, 256);
		GuiComponent.blit(g, x + hw, y + hh, 200 - (w - hw), v0 + 20 - (h - hh), w - hw, h - hh, 256, 256);
		*///?} else {
		/*RenderSystem.enableBlend();
		g.blitNineSliced(net.minecraft.client.gui.components.AbstractWidget.WIDGETS_LOCATION, x, y, w, h, 20, 4, 200, 20, 0, 46 + state * 20);
		*///?}
	}

	/** An item as in the inventory, at 16×16. */
	public static void item(net.minecraft.world.item.ItemStack stack, int x, int y) {
		flush();
		//? if >=26 {
		g.item(stack, x, y);
		//?} else if <1.16 {
		/*Mc.client().getItemRenderer().renderAndDecorateItem(stack, x, y);
		*///?} else if <1.20 {
		/*Old.item(g, stack, x, y);
		*///?} else {
		/*g.renderItem(stack, x, y);
		*///?}
	}

	/** A status effect's icon at size×size. */
	public static void effectIcon(net.minecraft.world.effect.MobEffectInstance e, int x, int y, int size) {
		flush();
		//? if >=26.4 {
		g.blitSprite(GuiPipeline.TEXTURED, net.minecraft.client.gui.Hud.getMobEffectSprite(e.getEffect()), x, y, size, size);
		//?} else if >=1.21.6 {
		/*//? if >=26.2 {
		g.blitSprite(RenderPipelines.GUI_TEXTURED, net.minecraft.client.gui.Hud.getMobEffectSprite(e.getEffect()), x, y, size, size);
		//?} else {
		/^g.blitSprite(RenderPipelines.GUI_TEXTURED, net.minecraft.client.gui.Gui.getMobEffectSprite(e.getEffect()), x, y, size, size);
		^///?}
		*///?} else if >=1.21.2 {
		/*g.blitSprite(net.minecraft.client.renderer.RenderType::guiTextured, Mc.client().getMobEffectTextures().get(e.getEffect()), x, y, size, size);
		*///?} else if <1.14 {
		/*// 1.13: the icons sit in the inventory texture, 18 px apart.
		int icon = e.getEffect().getIconLevel();
		Old.bind(new net.minecraft.resources.ResourceLocation("textures/gui/container/inventory.png"));
		Old.enableBlend();
		Old.color(1, 1, 1, 1);
		GuiComponent.blit(x, y, icon % 8 * 18, 198 + icon / 8 * 18, 18, 18, size, size, 256, 256);
		*///?} else if <1.16 {
		/*net.minecraft.client.renderer.texture.TextureAtlasSprite sprite = Mc.client().getMobEffectTextures().get(e.getEffect());
		//? if >=1.15 {
		Old.bind(sprite.atlas().location());
		//?} else {
		/^Old.bind(net.minecraft.client.renderer.texture.TextureAtlas.LOCATION_MOB_EFFECTS);
		^///?}
		Old.enableBlend();
		Old.color(1, 1, 1, 1);
		GuiComponent.blit(x, y, 0, size, size, sprite);
		*///?} else if <1.20 {
		/*net.minecraft.client.renderer.texture.TextureAtlasSprite sprite = Mc.client().getMobEffectTextures().get(e.getEffect());
		//? if >=1.19.3 {
		Old.bind(sprite.atlasLocation());
		//?} else {
		/^Old.bind(sprite.atlas().location());
		^///?}
		RenderSystem.enableBlend();
		Old.color(1, 1, 1, 1);
		GuiComponent.blit(g, x, y, 0, size, size, sprite);
		*///?} else {
		/*net.minecraft.client.renderer.texture.TextureAtlasSprite sprite = Mc.client().getMobEffectTextures().get(e.getEffect());
		RenderSystem.enableBlend();
		g.blit(x, y, 0, size, size, sprite);
		*///?}
	}

	/** A whole texture drawn at w×h. */
	public static void texture(String path, int x, int y, int w, int h, int tw, int th, int tint) {
		texture(path, x, y, w, h, 0, 0, tw, th, tw, th, tint);
	}

	// ---------------------------------------------------------------- retained drawing

	/**
	 * What Swoop draws every frame (the HUD, waypoint labels, notices) is mostly the same from
	 * one frame to the next. Between {@link #retain} and {@link #release}, 26.x keeps it:
	 * <ul>
	 * <li>Text: the n-th string drawn in the region reuses the game's render state for it from
	 * the last frame (its bidi-ordered characters and laid-out glyphs) when the string, place,
	 * colour, transform and clip are the same. The game would otherwise rebuild all of it for
	 * every string every frame.</li>
	 * <li>Rectangles: consecutive fills go to the game as one element (the same vertices, in the
	 * same order, through the same pipeline) instead of one element, matrix copy and set of
	 * bounds each. Any other draw ends the run first, so layering is unchanged.</li>
	 * <li>Textures: consecutive pieces of one texture (the letters of Swoop's own typeface, a
	 * rounded box's corners and edges) become one element the same way.</li>
	 * </ul>
	 * The picture is identical. Nothing is kept across a resource reload or a font change.
	 * Before 26.4 drawing is immediate and this does nothing.
	 */
	public static final class Memo {
		//? if >=26.4 {
		private TextSlot[] slots = new TextSlot[16];
		private int next;
		private int gen = -1;
		//?}
	}

	private static Memo memo;
	private static boolean batching;
	/** Dev checks only (mc.dev.HudPixelCheck): draw retained regions the plain way, to compare. */
	public static boolean devPlain;
	/** Dev checks only: change retained text by one colour level, to prove the check sees it. */
	public static boolean devNudge;

	/**
	 * Whether pieces of one texture drawn in a row are joined into one element right now, so a
	 * shape is better drawn from its texture alone than with a plain fill in between.
	 */
	public static boolean joinsTextures() {
		return batching;
	}

	/** Start a retained region drawn with {@code m} (one per region: the HUD, a notice). */
	public static void retain(Memo m) {
		release();
		//? if >=26.4 {
		if (g == null || GUI_STATE == null || devPlain) {
			return;
		}
		int gen = fontGeneration();
		if (Mc.loading()) {
			return; // resources are being reloaded: draw the plain way
		}
		if (m.gen != gen) {
			java.util.Arrays.fill(m.slots, null);
			m.gen = gen;
		}
		m.next = 0;
		memo = m;
		batching = true;
		//?}
	}

	/** End the retained region (also ended by {@link #begin}, {@link #end} and {@link #restore}). */
	public static void release() {
		flush();
		memo = null;
		batching = false;
	}

	private static int fontGen;
	private static Object lastFont;
	private static boolean lastUnicode;
	private static boolean lastJapanese;

	/**
	 * Changes whenever cached text layout could be stale: a resource reload (new glyph
	 * textures) or another font choice. Widths and retained text are dropped when it changes.
	 */
	public static int fontGeneration() {
		net.minecraft.client.Minecraft c = Mc.client();
		if (Mc.loading()) {
			return ++fontGen;
		}
		Font f = c.font;
		boolean unicode = Opts.forceUnicodeFont();
		//? if >=1.21.2 {
		boolean japanese = c.options.japaneseGlyphVariants().get();
		//?} else {
		/*boolean japanese = false;
		*///?}
		if (f != lastFont || unicode != lastUnicode || japanese != lastJapanese) {
			lastFont = f;
			lastUnicode = unicode;
			lastJapanese = japanese;
			fontGen++;
		}
		return fontGen;
	}

	//? if >=26.4 {
	/** {@code GuiGraphicsExtractor}'s render state and clip, for adding retained elements. */
	private static final MethodHandle GUI_STATE;
	private static final MethodHandle SCISSOR;
	static {
		MethodHandle state = null;
		MethodHandle scissor = null;
		try {
			java.lang.reflect.Field f = GuiGraphicsExtractor.class.getDeclaredField("guiRenderState");
			f.setAccessible(true);
			java.lang.reflect.Field st = GuiGraphicsExtractor.class.getDeclaredField("scissorStack");
			st.setAccessible(true);
			java.lang.reflect.Method peek = st.getType().getDeclaredMethod("peek");
			peek.setAccessible(true);
			MethodHandles.Lookup l = MethodHandles.lookup();
			state = l.unreflectGetter(f).asType(MethodType.methodType(GuiRenderState.class, GuiGraphicsExtractor.class));
			scissor = MethodHandles.filterReturnValue(l.unreflectGetter(st), l.unreflect(peek))
					.asType(MethodType.methodType(ScreenRectangle.class, GuiGraphicsExtractor.class));
		} catch (ReflectiveOperationException | RuntimeException e) {
			state = null; // a renamed field: draw the plain way
			scissor = null;
		}
		GUI_STATE = state;
		SCISSOR = scissor;
	}

	private static GuiRenderState guiState() {
		try {
			return (GuiRenderState) GUI_STATE.invokeExact(g);
		} catch (Throwable t) {
			throw new IllegalStateException(t);
		}
	}

	private static ScreenRectangle clip() {
		try {
			return (ScreenRectangle) SCISSOR.invokeExact(g);
		} catch (Throwable t) {
			throw new IllegalStateException(t);
		}
	}

	private static final class TextSlot {
		/** For {@link #debugWidth}; -1 until measured. */
		int width = -1;
		String str;
		FormattedCharSequence seq;
		GuiTextRenderState state;
		Font font;
		int x;
		int y;
		int color;
		boolean shadow;
		ScreenRectangle scissor;
		final Matrix3x2f pose = new Matrix3x2f();
		/** The state's glyphs as one element, or null to hand the state to the game as is. */
		TextRun run;
	}

	/**
	 * A laid-out string's glyphs as one GUI element, kept with its text state. The game turns
	 * each text into one element per glyph every frame (each with a new matrix and texture
	 * setup); this draws the same glyphs with the same calls, matrix and texture, in the same
	 * order, from one element that lasts as long as the text does. It is placed by the text's
	 * own bounds, so it lands in the same layer the text would; inside a layer nothing overlaps,
	 * so the picture is the same. Only for text whose glyphs share one texture and pipeline
	 * (the usual case), else the text goes to the game as is.
	 */
	private static final class TextRun implements GuiElementRenderState {
		final net.minecraft.client.gui.font.TextRenderable[] glyphs;
		final org.joml.Matrix4f pose;
		final GuiPipeline pipeline;
		final com.mojang.renderpearl.api.textures.GpuTextureView view;
		TextureSetup texture;
		final ScreenRectangle scissor;
		final ScreenRectangle bounds;
		private int drawn;
		private BakedVertices baked;

		TextRun(net.minecraft.client.gui.font.TextRenderable[] glyphs, org.joml.Matrix4f pose, ScreenRectangle scissor, ScreenRectangle bounds) {
			this.glyphs = glyphs;
			this.pose = pose;
			this.pipeline = glyphs[0].guiPipeline();
			this.view = glyphs[0].textureView();
			this.scissor = scissor;
			this.bounds = bounds;
		}

		/** The glyph texture as GlyphRenderState sets it up (refreshed if the lightmap changes). */
		TextureSetup texture() {
			TextureSetup t = texture;
			if (t == null || t.texure2() != Mc.client().gameRenderer.lightmap()) {
				t = TextureSetup.singleTextureWithLightmap(view, com.mojang.blaze3d.systems.RenderSystem.getSamplerCache()
						.getClampToEdge(com.mojang.renderpearl.api.textures.FilterMode.NEAREST));
				texture = t;
			}
			return t;
		}

		@Override
		public void buildVertices(VertexConsumer out) {
			// Text that stays is worth keeping finished; text that changes every frame isn't.
			if (drawn < 2 && ++drawn == 2 && BakedVertices.usable(out)) {
				baked = BakedVertices.of(out, this::render);
			}
			if (baked == null || !baked.copyTo(out)) {
				render(out);
			}
		}

		private void render(VertexConsumer out) {
			for (net.minecraft.client.gui.font.TextRenderable g : glyphs) {
				g.render(pose, out, 15728880, true);
			}
		}

		@Override
		public GuiPipeline pipeline() {
			return pipeline;
		}

		@Override
		public TextureSetup textureSetup() {
			return texture;
		}

		@Override
		public ScreenRectangle scissorArea() {
			return scissor;
		}

		@Override
		public ScreenRectangle bounds() {
			return bounds;
		}

		/** Runs with the same pose and clip as one element per texture, where nothing overlaps. */
		static java.util.List<TextRun> join(java.util.List<TextRun> runs) {
			java.util.List<TextRun> out = new java.util.ArrayList<>(1);
			boolean[] taken = new boolean[runs.size()];
			for (int i = 0; i < taken.length; i++) {
				if (taken[i]) {
					continue;
				}
				TextRun first = runs.get(i);
				java.util.List<net.minecraft.client.gui.font.TextRenderable> all = new java.util.ArrayList<>();
				int left = Integer.MAX_VALUE;
				int top = Integer.MAX_VALUE;
				int right = Integer.MIN_VALUE;
				int bottom = Integer.MIN_VALUE;
				for (int j = i; j < taken.length; j++) {
					TextRun r = runs.get(j);
					if (taken[j] || r.view != first.view || r.pipeline != first.pipeline) {
						continue;
					}
					taken[j] = true;
					java.util.Collections.addAll(all, r.glyphs);
					left = Math.min(left, r.bounds.left());
					top = Math.min(top, r.bounds.top());
					right = Math.max(right, r.bounds.right());
					bottom = Math.max(bottom, r.bounds.bottom());
				}
				out.add(new TextRun(all.toArray(new net.minecraft.client.gui.font.TextRenderable[0]), first.pose, first.scissor,
						new ScreenRectangle(left, top, right - left, bottom - top)));
			}
			return out;
		}

		/** The run for {@code state}, or null when it can't be one element. */
		static TextRun of(GuiTextRenderState state, ScreenRectangle scissor) {
			ScreenRectangle bounds = state.bounds();
			if (bounds == null) {
				return null;
			}
			final java.util.List<net.minecraft.client.gui.font.TextRenderable> list = new java.util.ArrayList<>();
			// What GuiRenderer.prepareText turns into glyph elements, in its order.
			state.ensurePrepared().visit(new Font.GlyphVisitor() {
				@Override
				public void acceptRenderable(net.minecraft.client.gui.font.TextRenderable r) {
					list.add(r);
				}
			});
			if (list.isEmpty()) {
				return null;
			}
			GuiPipeline pipeline = list.get(0).guiPipeline();
			Object view = list.get(0).textureView();
			for (int i = 1; i < list.size(); i++) {
				if (list.get(i).guiPipeline() != pipeline || list.get(i).textureView() != view) {
					return null;
				}
			}
			// As GlyphRenderState.buildVertices: new Matrix4f().mul(pose), once instead of per glyph.
			return new TextRun(list.toArray(new net.minecraft.client.gui.font.TextRenderable[0]), new org.joml.Matrix4f().mul(state.pose), scissor, bounds);
		}
	}

	/** The retained version of {@code GuiGraphicsExtractor.text(font, String, ...)}. */
	private static boolean memoText(Font font, String s, int x, int y, int argb, boolean shadow) {
		if (s == null) {
			return true;
		}
		Memo m = memo;
		if (m.next == m.slots.length) {
			m.slots = java.util.Arrays.copyOf(m.slots, m.slots.length * 2);
		}
		TextSlot slot = m.slots[m.next];
		if (slot == null) {
			slot = new TextSlot();
			m.slots[m.next] = slot;
		}
		m.next++;
		flush();
		if (((argb >>> 24) & 0xFF) == 0) {
			return true; // as vanilla: fully transparent text adds nothing
		}
		if (devNudge) {
			argb ^= 1;
		}
		if (slot.str != s && !s.equals(slot.str)) {
			slot.str = s;
			slot.seq = Language.getInstance().getVisualOrder(FormattedText.of(s));
			slot.state = null;
		}
		drawSlot(slot, font, x, y, argb, shadow);
		return true;
	}

	/** Hands a slot's text to the game. */
	private static void drawSlot(TextSlot slot, Font font, int x, int y, int argb, boolean shadow) {
		layOut(slot, font, x, y, argb, shadow);
		if (slot.run != null) {
			addRun(slot.run);
		} else {
			guiState().addText(slot.state);
		}
	}

	private static void addRun(TextRun run) {
		run.texture();
		guiState().addGuiElement(run);
	}

	/** Lays a slot's text out again, only when something about it changed. */
	private static void layOut(TextSlot slot, Font font, int x, int y, int argb, boolean shadow) {
		Matrix3x2fc pose = g.pose();
		ScreenRectangle scissor = clip();
		if (slot.state == null || slot.font != font || slot.x != x || slot.y != y || slot.color != argb
				|| slot.shadow != shadow || !sameRect(slot.scissor, scissor) || !samePose(slot.pose, pose)) {
			slot.font = font;
			slot.x = x;
			slot.y = y;
			slot.color = argb;
			slot.shadow = shadow;
			slot.scissor = scissor;
			slot.pose.set(pose);
			slot.state = new GuiTextRenderState(font, slot.seq, new Matrix3x2f(pose), x, y, argb, 0, shadow, false, scissor);
			slot.run = TextRun.of(slot.state, scissor);
		}
	}

	/**
	 * One group of the game's F3 screen as it was drawn: its rectangles as one element and its
	 * text as another, to hand over again as long as the group says the same. Rectangles under
	 * text and nothing else overlapping, as in vanilla's DebugGroupContents, so two layers do.
	 */
	public static final class DebugGroupPicture {
		private final Matrix3x2f pose = new Matrix3x2f();
		private final int gen = fontGeneration();
		private final QuadBatch fills = new QuadBatch();
		private java.util.List<TextRun> text = new java.util.ArrayList<>();

		/** Whether it can be drawn as it is: same place, same glyphs. */
		public boolean fits(GuiGraphicsExtractor graphics) {
			return gen == fontGeneration() && samePose(pose, graphics.pose()) && !clipped(graphics);
		}

		public void draw(GuiGraphicsExtractor graphics) {
			GuiGraphicsExtractor outer = g;
			g = graphics;
			try {
				if (fills.count > 0) {
					guiState().addGuiElement(fills);
				}
				for (int i = 0; i < text.size(); i++) {
					addRun(text.get(i));
				}
			} finally {
				g = outer;
			}
		}
	}

	private static DebugGroupPicture picture;

	private static boolean clipped(GuiGraphicsExtractor graphics) {
		GuiGraphicsExtractor outer = g;
		g = graphics;
		try {
			return clip() != null;
		} finally {
			g = outer;
		}
	}

	/** Collects what {@link #debugFill} and {@link #debugText} are given until {@link #endDebugGroup}. */
	public static void beginDebugGroup(GuiGraphicsExtractor graphics) {
		picture = null;
		if (GUI_STATE == null || devPlain || Mc.loading() || clipped(graphics)) {
			return;
		}
		picture = new DebugGroupPicture();
		picture.pose.set(graphics.pose());
		resetBatch(picture.fills, null);
	}

	/** A rectangle of the group being collected; false when it has to be drawn the game's way. */
	public static boolean debugFill(GuiGraphicsExtractor graphics, int x0, int y0, int x1, int y1, int argb) {
		if (picture == null) {
			return false;
		}
		GuiGraphicsExtractor outer = g;
		g = graphics;
		try {
			addFill(picture.fills, x0, y0, x1, y1, argb);
		} finally {
			g = outer;
		}
		return true;
	}

	/** Draws what was collected, and returns it for the next frames (null when it can't be kept). */
	public static DebugGroupPicture endDebugGroup(GuiGraphicsExtractor graphics) {
		DebugGroupPicture p = picture;
		if (p == null) {
			return null;
		}
		picture = null;
		p.text = TextRun.join(p.text);
		QuadBatch b = p.fills;
		if (b.count > 0) {
			b.bounds = new ScreenRectangle(b.minX, b.minY, b.maxX - b.minX, b.maxY - b.minY);
		}
		p.draw(graphics);
		return p;
	}

	/** Lines of the game's F3 screen by their text (a String or a Component), see {@link #debugText}. */
	private static final java.util.HashMap<Object, TextSlot> DEBUG_TEXT = new java.util.HashMap<>();
	private static int debugGen = -1;

	/**
	 * A line of the game's own F3 screen: most say the same as in the last frame, so their layout
	 * is kept until the text, place or colour changes. False (nothing drawn) when it has to be
	 * drawn the game's way.
	 */
	public static boolean debugText(GuiGraphicsExtractor graphics, Font font, Object line, int x, int y, int argb, boolean shadow) {
		if (GUI_STATE == null || devPlain || line == null || (argb >>> 24) == 0 || Mc.loading()) {
			return false;
		}
		GuiGraphicsExtractor outer = g;
		g = graphics;
		try {
			TextSlot slot = debugSlot(line);
			if (picture != null) {
				layOut(slot, font, x, y, argb, shadow);
				if (slot.run != null) {
					picture.text.add(slot.run);
					return true;
				}
				// Glyphs from several textures: what's collected goes first, the rest as it comes.
				endDebugGroup(graphics);
			}
			drawSlot(slot, font, x, y, argb, shadow);
		} finally {
			g = outer;
		}
		return true;
	}

	/** How wide a line of the game's F3 screen is, measured once like {@link #debugText}. */
	public static int debugWidth(Font font, Object line) {
		if (devPlain || Mc.loading()) {
			return line instanceof String ? font.width((String) line) : font.width((FormattedText) line);
		}
		TextSlot slot = debugSlot(line);
		if (slot.width < 0) {
			slot.width = line instanceof String ? font.width((String) line) : font.width((FormattedText) line);
		}
		return slot.width;
	}

	private static TextSlot debugSlot(Object line) {
		int gen = fontGeneration();
		// Numbers that keep changing leave their old lines behind: start over now and then.
		if (gen != debugGen || DEBUG_TEXT.size() > 1024) {
			DEBUG_TEXT.clear();
			debugGen = gen;
		}
		TextSlot slot = DEBUG_TEXT.get(line);
		if (slot == null) {
			slot = new TextSlot();
			slot.seq = line instanceof net.minecraft.network.chat.Component
					? ((net.minecraft.network.chat.Component) line).getVisualOrderText()
					: Language.getInstance().getVisualOrder(FormattedText.of((String) line));
			DEBUG_TEXT.put(line, slot);
		}
		return slot;
	}

	private static boolean samePose(Matrix3x2fc a, Matrix3x2fc b) {
		return a.m00() == b.m00() && a.m01() == b.m01() && a.m10() == b.m10()
				&& a.m11() == b.m11() && a.m20() == b.m20() && a.m21() == b.m21();
	}

	private static boolean sameRect(ScreenRectangle a, ScreenRectangle b) {
		return a == b || a != null && a.equals(b);
	}

	/**
	 * A run of solid rectangles, or of pieces of one texture, as one GUI element: each quad's
	 * vertices are exactly what vanilla's fill or blit would emit (corners transformed by the
	 * pose at the time of the call, in vanilla's order), its bounds the union of theirs.
	 */
	private static final class QuadBatch implements GuiElementRenderState {
		float[] xy = new float[8 * 16];
		int[] colors = new int[16];
		/** Per quad u0, u1, v0, v1; only used with a texture. */
		float[] uv;
		/** The texture's path and setup, or null for solid rectangles. */
		String path;
		TextureSetup texture;
		int count;
		int minX;
		int minY;
		int maxX;
		int maxY;
		ScreenRectangle bounds;
		/** Handed to the game and not drawn yet (pool entries are reused once drawn). */
		boolean pending;
		long handedAt;

		@Override
		public void buildVertices(VertexConsumer out) {
			pending = false;
			if (path != null) {
				for (int i = 0; i < count; i++) {
					int o = i * 8;
					int t = i * 4;
					int c = colors[i];
					out.addVertex(xy[o], xy[o + 1], 0.0F).setUv(uv[t], uv[t + 2]).setColor(c);
					out.addVertex(xy[o + 2], xy[o + 3], 0.0F).setUv(uv[t], uv[t + 3]).setColor(c);
					out.addVertex(xy[o + 4], xy[o + 5], 0.0F).setUv(uv[t + 1], uv[t + 3]).setColor(c);
					out.addVertex(xy[o + 6], xy[o + 7], 0.0F).setUv(uv[t + 1], uv[t + 2]).setColor(c);
				}
				return;
			}
			for (int i = 0; i < count; i++) {
				int o = i * 8;
				int c = colors[i];
				out.addVertex(xy[o], xy[o + 1], 0.0F).setColor(c);
				out.addVertex(xy[o + 2], xy[o + 3], 0.0F).setColor(c);
				out.addVertex(xy[o + 4], xy[o + 5], 0.0F).setColor(c);
				out.addVertex(xy[o + 6], xy[o + 7], 0.0F).setColor(c);
			}
		}

		@Override
		public GuiPipeline pipeline() {
			return path != null ? GuiPipeline.TEXTURED : GuiPipeline.DEFAULT;
		}

		@Override
		public TextureSetup textureSetup() {
			return path != null ? texture : TextureSetup.noTexture();
		}

		@Override
		public ScreenRectangle scissorArea() {
			return null;
		}

		@Override
		public ScreenRectangle bounds() {
			return bounds;
		}
	}

	private static final QuadBatch[] POOL = new QuadBatch[64];
	private static int poolNext;
	private static QuadBatch open;
	private static final Vector2f CORNER = new Vector2f();

	/** Adds a fill to the open run; false when it must be drawn the plain way (clipped). */
	private static boolean batchFill(int x0, int y0, int x1, int y1, int col) {
		if (clip() != null) {
			flush();
			return false;
		}
		QuadBatch b = open;
		if (b == null || b.path != null) {
			b = openBatch(null);
		}
		addFill(b, x0, y0, x1, y1, col);
		return true;
	}

	private static void addFill(QuadBatch b, int x0, int y0, int x1, int y1, int col) {
		// As GuiGraphicsExtractor.fill: the larger coordinate first.
		addQuad(b, Math.max(x0, x1), Math.max(y0, y1), Math.min(x0, x1), Math.min(y0, y1), col);
	}

	/**
	 * Adds a piece of a texture to the open run; false when it must be drawn the plain way
	 * (clipped). Texture coordinates are computed as GuiGraphicsExtractor.blit does.
	 */
	private static boolean batchTexture(String path, int x, int y, int w, int h, float u, float v, int rw, int rh, int tw, int th, int tint) {
		if (clip() != null) {
			return false;
		}
		QuadBatch b = open;
		if (b == null || !path.equals(b.path)) {
			b = openBatch(path);
			net.minecraft.client.renderer.texture.TextureHandle t = Mc.client().getTextureManager().getTexture(BATCH_IDS.computeIfAbsent(path, Mc::id));
			b.texture = TextureSetup.singleTexture(t.textureView(), t.sampler());
			if (b.uv == null) {
				b.uv = new float[b.colors.length * 4];
			}
		}
		int i = b.count;
		addQuad(b, x, y, x + w, y + h, tint);
		if (b.uv.length < b.colors.length * 4) {
			b.uv = java.util.Arrays.copyOf(b.uv, b.colors.length * 4);
		}
		b.uv[i * 4] = u / tw;
		b.uv[i * 4 + 1] = (u + rw) / tw;
		b.uv[i * 4 + 2] = v / th;
		b.uv[i * 4 + 3] = (v + rh) / th;
		return true;
	}

	/** Building an id checks every character of it: once per texture is enough. */
	private static final java.util.HashMap<String, Identifier> BATCH_IDS = new java.util.HashMap<>();

	/** Hands over the open run and starts one for {@code path} (null: solid rectangles). */
	private static QuadBatch openBatch(String path) {
		flush();
		QuadBatch b = acquire();
		resetBatch(b, path);
		open = b;
		return b;
	}

	private static void resetBatch(QuadBatch b, String path) {
		b.path = path;
		b.texture = null;
		b.count = 0;
		b.minX = Integer.MAX_VALUE;
		b.minY = Integer.MAX_VALUE;
		b.maxX = Integer.MIN_VALUE;
		b.maxY = Integer.MIN_VALUE;
	}

	private static void addQuad(QuadBatch b, int x0, int y0, int x1, int y1, int col) {
		if (b.count == b.colors.length) {
			b.colors = java.util.Arrays.copyOf(b.colors, b.count * 2);
			b.xy = java.util.Arrays.copyOf(b.xy, b.count * 16);
		}
		Matrix3x2fc pose = g.pose();
		int o = b.count * 8;
		float[] xy = b.xy;
		// ColoredRectangleRenderState's and BlitRenderState's vertex order: (x0,y0) (x0,y1) (x1,y1) (x1,y0).
		pose.transformPosition(x0, y0, CORNER);
		xy[o] = CORNER.x;
		xy[o + 1] = CORNER.y;
		pose.transformPosition(x0, y1, CORNER);
		xy[o + 2] = CORNER.x;
		xy[o + 3] = CORNER.y;
		pose.transformPosition(x1, y1, CORNER);
		xy[o + 4] = CORNER.x;
		xy[o + 5] = CORNER.y;
		pose.transformPosition(x1, y0, CORNER);
		xy[o + 6] = CORNER.x;
		xy[o + 7] = CORNER.y;
		b.colors[b.count++] = col;
		// Vanilla's bounds for this quad (ScreenRectangle.transformMaxBounds), merged into the run's.
		float minX = Math.min(Math.min(xy[o], xy[o + 2]), Math.min(xy[o + 4], xy[o + 6]));
		float maxX = Math.max(Math.max(xy[o], xy[o + 2]), Math.max(xy[o + 4], xy[o + 6]));
		float minY = Math.min(Math.min(xy[o + 1], xy[o + 3]), Math.min(xy[o + 5], xy[o + 7]));
		float maxY = Math.max(Math.max(xy[o + 1], xy[o + 3]), Math.max(xy[o + 5], xy[o + 7]));
		int left = Mth.floor(minX);
		int top = Mth.floor(minY);
		b.minX = Math.min(b.minX, left);
		b.minY = Math.min(b.minY, top);
		b.maxX = Math.max(b.maxX, left + Mth.ceil(maxX - minX));
		b.maxY = Math.max(b.maxY, top + Mth.ceil(maxY - minY));
	}

	private static QuadBatch acquire() {
		long now = System.nanoTime();
		for (int tries = 0; tries < POOL.length; tries++) {
			int i = poolNext;
			poolNext = (poolNext + 1) % POOL.length;
			QuadBatch b = POOL[i];
			if (b == null) {
				b = new QuadBatch();
				POOL[i] = b;
			}
			// Drawn already, or handed over long ago and never drawn (a skipped frame).
			if (!b.pending || now - b.handedAt > 250_000_000L) {
				return b;
			}
		}
		return new QuadBatch();
	}
	//?}

	/** Hands the open run of rectangles to the game (before anything else is drawn). */
	private static void flush() {
		//? if >=26.4 {
		QuadBatch b = open;
		if (b == null) {
			return;
		}
		open = null;
		if (b.count == 0) {
			return;
		}
		int w = b.maxX - b.minX;
		int h = b.maxY - b.minY;
		ScreenRectangle r = b.bounds;
		if (r == null || r.left() != b.minX || r.top() != b.minY || r.width() != w || r.height() != h) {
			b.bounds = new ScreenRectangle(b.minX, b.minY, w, h);
		}
		b.pending = true;
		b.handedAt = System.nanoTime();
		guiState().addGuiElement(b);
		//?}
	}

	//? if <1.16 {
	/*/^* Before 1.16 (no PoseStack in GUI code): GL matrix, texture and colour calls, GuiComponent's gradient, a scissor stack. ^/
	private static final class Old extends GuiComponent {
		static final Old INSTANCE = new Old();
		private static final java.util.ArrayDeque<int[]> CLIPS = new java.util.ArrayDeque<>();

		void gradient(int x1, int y1, int x2, int y2, int top, int bottom) {
			fillGradient(x1, y1, x2, y2, top, bottom);
		}

		static void bind(ResourceLocation id) {
			Mc.client().getTextureManager().bind(id);
		}

		//? if >=1.15 {
		static void color(float r, float g, float b, float a) {
			com.mojang.blaze3d.systems.RenderSystem.color4f(r, g, b, a);
		}

		static void enableBlend() {
			com.mojang.blaze3d.systems.RenderSystem.enableBlend();
		}

		static void pushMatrix() {
			com.mojang.blaze3d.systems.RenderSystem.pushMatrix();
		}

		static void popMatrix() {
			com.mojang.blaze3d.systems.RenderSystem.popMatrix();
		}

		static void translate(float x, float y) {
			com.mojang.blaze3d.systems.RenderSystem.translatef(x, y, 0);
		}

		static void scale(float x, float y) {
			com.mojang.blaze3d.systems.RenderSystem.scalef(x, y, 1);
		}
		//?} else {
		/^static void color(float r, float g, float b, float a) {
			com.mojang.blaze3d.platform.GlStateManager.color4f(r, g, b, a);
		}

		static void enableBlend() {
			com.mojang.blaze3d.platform.GlStateManager.enableBlend();
		}

		static void pushMatrix() {
			com.mojang.blaze3d.platform.GlStateManager.pushMatrix();
		}

		static void popMatrix() {
			com.mojang.blaze3d.platform.GlStateManager.popMatrix();
		}

		static void translate(float x, float y) {
			com.mojang.blaze3d.platform.GlStateManager.translatef(x, y, 0);
		}

		static void scale(float x, float y) {
			com.mojang.blaze3d.platform.GlStateManager.scalef(x, y, 1);
		}
		^///?}

		static void scissor(int x1, int y1, int x2, int y2) {
			int[] outer = CLIPS.peekLast();
			if (outer != null) {
				x1 = Math.max(x1, outer[0]);
				y1 = Math.max(y1, outer[1]);
				x2 = Math.min(x2, outer[2]);
				y2 = Math.min(y2, outer[3]);
			}
			int[] r = {x1, y1, Math.max(x1, x2), Math.max(y1, y2)};
			CLIPS.addLast(r);
			apply(r);
		}

		static void noScissor() {
			CLIPS.pollLast();
			apply(CLIPS.peekLast());
		}

		private static void apply(int[] r) {
			if (r == null) {
				org.lwjgl.opengl.GL11.glDisable(org.lwjgl.opengl.GL11.GL_SCISSOR_TEST);
				return;
			}
			double s = Mc.guiScale();
			int fh = Mc.window().getHeight();
			org.lwjgl.opengl.GL11.glEnable(org.lwjgl.opengl.GL11.GL_SCISSOR_TEST);
			org.lwjgl.opengl.GL11.glScissor((int) (r[0] * s), (int) (fh - r[3] * s), Math.max(0, (int) ((r[2] - r[0]) * s)), Math.max(0, (int) ((r[3] - r[1]) * s)));
		}
	}
	*///?} else if <1.20 {
	/*/^* Before 1.20 (no GuiGraphics): the GuiComponent helpers, textures, a scissor stack and items. ^/
	private static final class Old extends GuiComponent {
		static final Old INSTANCE = new Old();
		/^* Open clips in GUI pixels (x1, y1, x2, y2), innermost last. ^/
		private static final java.util.ArrayDeque<int[]> CLIPS = new java.util.ArrayDeque<>();

		void gradient(PoseStack pose, int x1, int y1, int x2, int y2, int top, int bottom) {
			fillGradient(pose, x1, y1, x2, y2, top, bottom);
		}

		static void bind(ResourceLocation id) {
			//? if >=1.17 {
			RenderSystem.setShaderTexture(0, id);
			//?} else {
			/^Mc.client().getTextureManager().bind(id);
			^///?}
		}

		static void color(float r, float g, float b, float a) {
			//? if >=1.17 {
			RenderSystem.setShaderColor(r, g, b, a);
			//?} else {
			/^RenderSystem.color4f(r, g, b, a);
			^///?}
		}

		static void scissor(int x1, int y1, int x2, int y2) {
			int[] outer = CLIPS.peekLast();
			if (outer != null) {
				x1 = Math.max(x1, outer[0]);
				y1 = Math.max(y1, outer[1]);
				x2 = Math.min(x2, outer[2]);
				y2 = Math.min(y2, outer[3]);
			}
			int[] r = {x1, y1, Math.max(x1, x2), Math.max(y1, y2)};
			CLIPS.addLast(r);
			apply(r);
		}

		static void noScissor() {
			CLIPS.pollLast();
			apply(CLIPS.peekLast());
		}

		private static void apply(int[] r) {
			//? if >=1.17 {
			if (r == null) {
				RenderSystem.disableScissor();
				return;
			}
			double s = Mc.guiScale();
			int fh = Mc.window().getHeight();
			RenderSystem.enableScissor((int) (r[0] * s), (int) (fh - r[3] * s), Math.max(0, (int) ((r[2] - r[0]) * s)), Math.max(0, (int) ((r[3] - r[1]) * s)));
			//?} else {
			/^// GL directly: RenderSystem's scissor calls arrive in 1.16.4.
			if (r == null) {
				org.lwjgl.opengl.GL11.glDisable(org.lwjgl.opengl.GL11.GL_SCISSOR_TEST);
				return;
			}
			double s = Mc.guiScale();
			int fh = Mc.window().getHeight();
			org.lwjgl.opengl.GL11.glEnable(org.lwjgl.opengl.GL11.GL_SCISSOR_TEST);
			org.lwjgl.opengl.GL11.glScissor((int) (r[0] * s), (int) (fh - r[3] * s), Math.max(0, (int) ((r[2] - r[0]) * s)), Math.max(0, (int) ((r[3] - r[1]) * s)));
			^///?}
		}

		static void item(PoseStack pose, net.minecraft.world.item.ItemStack stack, int x, int y) {
			//? if >=1.19.4 {
			Mc.client().getItemRenderer().renderAndDecorateItem(pose, stack, x, y);
			//?} else if <1.17 {
			/^// Items draw through the GL matrix before 1.17: give it Swoop's transform.
			RenderSystem.pushMatrix();
			RenderSystem.multMatrix(pose.last().pose());
			Mc.client().getItemRenderer().renderAndDecorateItem(stack, x, y);
			RenderSystem.popMatrix();
			^///?} else {
			/^// Items draw through the model-view stack before 1.19.4: give it Swoop's transform.
			PoseStack view = RenderSystem.getModelViewStack();
			view.pushPose();
			view.mulPoseMatrix(pose.last().pose());
			RenderSystem.applyModelViewMatrix();
			Mc.client().getItemRenderer().renderAndDecorateItem(stack, x, y);
			view.popPose();
			RenderSystem.applyModelViewMatrix();
			^///?}
		}
	}
	*///?}
}
