package com.swoopclient.mc.social;

import com.swoopclient.common.social.BadgeIcon;
import com.swoopclient.mc.platform.DynamicTextures;
import com.swoopclient.mc.platform.Gfx;
import com.swoopclient.mc.platform.Mc;
import net.minecraft.network.chat.Component;

/**
 * The Swoop badge by names (docs/core-social.md, hook 4). The name shown in the tab list and on
 * the name tag gets a 9-pixel space in front ({@link #mark}: a bold space and a space, so every
 * version's own layout makes room and centres it), and the badge ({@link BadgeIcon}, uploaded once
 * as {@code swoop:dynamic/swoop_badge}) is drawn in that space where the game draws the text.
 * Only what's drawn changes: the player's name, display name and what servers see stay as they are.
 *
 * <p>The mixins ({@code TabBadgeMixin}, {@code NameTagMarkMixin}, {@code NameTagDrawMixin}) mark the
 * name, then recognise it at the draw call: from 1.16 by the spacer component (by identity), before
 * 1.16 (plain strings) by {@link #MARK} at its start.
 */
public final class Badges {
	public static final String TEXTURE = "dynamic/swoop_badge";
	/** Before 1.16: a bold space and a space (5 + 4 pixels), as legacy formatting codes. */
	public static final String MARK = "§l §r ";
	/** From 1.16: the same two spaces, as one component the draw hooks know by identity. */
	private static final Component SPACER = spacer();
	private static boolean uploaded;
	/** The tab list's graphics while it draws (between the mixin's HEAD and RETURN), or null. */
	public static Object tabGraphics;

	private Badges() {
	}

	private static Component spacer() {
		//? if >=1.19 {
		return Component.literal("").append(Component.literal(" ").withStyle(net.minecraft.ChatFormatting.BOLD)).append(Component.literal(" "));
		//?} else if >=1.16 {
		/*return new net.minecraft.network.chat.TextComponent("")
				.append(new net.minecraft.network.chat.TextComponent(" ").withStyle(net.minecraft.ChatFormatting.BOLD))
				.append(new net.minecraft.network.chat.TextComponent(" "));
		*///?} else {
		/*return new net.minecraft.network.chat.TextComponent(MARK);
		*///?}
	}

	/** Uploads the badge once (client thread). */
	static void ensureTexture() {
		if (!uploaded) {
			uploaded = true;
			DynamicTextures.upload("swoop_badge", BadgeIcon.argb(), BadgeIcon.SIZE, BadgeIcon.SIZE, false);
		}
	}

	/** Whether the badge texture is there to draw. */
	public static boolean ready() {
		return uploaded;
	}

	/** Whether this entity's name tag gets the badge: a player the lookup (or the friends list) says uses Swoop. */
	public static boolean shows(net.minecraft.world.entity.Entity e) {
		return uploaded && e instanceof net.minecraft.world.entity.player.Player && Social.badge(e.getUUID());
	}

	/** {@code name} with room for the badge in front. */
	public static Component mark(Component name) {
		//? if >=1.19 {
		return Component.literal("").append(SPACER).append(name);
		//?} else if >=1.16 {
		/*return new net.minecraft.network.chat.TextComponent("").append(SPACER).append(name);
		*///?} else {
		/*return new net.minecraft.network.chat.TextComponent(MARK).append(name);
		*///?}
	}

	/** Before 1.16 name tags are strings. */
	public static String mark(String name) {
		return MARK + name;
	}

	public static boolean marked(Component text) {
		//? if >=1.16 {
		return text != null && !text.getSiblings().isEmpty() && text.getSiblings().get(0) == SPACER;
		//?} else {
		/*return text != null && marked(text.getContents());
		*///?}
	}

	/** A marked string (before 1.16), allowing for a formatting code the game put in front. */
	public static boolean marked(String text) {
		if (text == null) {
			return false;
		}
		int i = text.indexOf(MARK);
		return i == 0 || i == 2 && text.charAt(0) == '§';
	}

	/** The badge in the GUI with its top left at x, y (the marked text's position). */
	public static void drawGui(Object graphics, int x, int y) {
		if (!uploaded || graphics == null) {
			return;
		}
		Object saved = Gfx.save();
		//? if >=26 {
		Gfx.begin((net.minecraft.client.gui.GuiGraphicsExtractor) graphics);
		//?} else if <1.16 {
		/*Gfx.begin(graphics);
		*///?} else if <1.20 {
		/*Gfx.begin((com.mojang.blaze3d.vertex.PoseStack) graphics);
		*///?} else {
		/*Gfx.begin((net.minecraft.client.gui.GuiGraphics) graphics);
		*///?}
		try {
			Gfx.texture(TEXTURE, x, y, BadgeIcon.SIZE, BadgeIcon.SIZE, BadgeIcon.SIZE, BadgeIcon.SIZE, 0xFFFFFFFF);
		} finally {
			Gfx.restore(saved);
		}
	}

	//? if >=1.21.9 {
	/**
	 * 1.21.9 and later: a name tag is submitted with its attachment point and drawn later, with the
	 * camera's rotation and a 0.025 scale (the game's own transform, repeated here). The badge goes in
	 * as custom geometry in the same place, left of the centred, marked text.
	 */
	public static void submit(net.minecraft.client.renderer.OrderedSubmitNodeCollector collector, com.mojang.blaze3d.vertex.PoseStack pose,
			net.minecraft.world.phys.Vec3 at, int y, Component text, int light, org.joml.Quaternionf orientation) {
		if (!uploaded) {
			return;
		}
		float x = -Mc.font().width(text) / 2.0F;
		pose.pushPose();
		pose.translate(at.x, at.y + 0.5, at.z);
		//? if >=26.3 {
		pose.rotate(orientation);
		//?} else {
		/*pose.mulPose(orientation);
		*///?}
		pose.scale(0.025F, -0.025F, 0.025F);
		//? if >=1.21.11 {
		net.minecraft.client.renderer.rendertype.RenderType type = net.minecraft.client.renderer.rendertype.RenderTypes.text(Mc.id(TEXTURE));
		//?} else {
		/*net.minecraft.client.renderer.RenderType type = net.minecraft.client.renderer.RenderType.text(Mc.id(TEXTURE));
		*///?}
		collector.submitCustomGeometry(pose, type, (p, buffer) -> {
			float s = BadgeIcon.SIZE;
			buffer.addVertex(p, x, y, 0).setColor(-1).setUv(0, 0).setLight(light);
			buffer.addVertex(p, x, y + s, 0).setColor(-1).setUv(0, 1).setLight(light);
			buffer.addVertex(p, x + s, y + s, 0).setColor(-1).setUv(1, 1).setLight(light);
			buffer.addVertex(p, x + s, y, 0).setColor(-1).setUv(1, 0).setLight(light);
		});
		pose.popPose();
	}
	//?} else if >=1.15 {
	/*/^*
	 * 1.15 to 1.21.8: drawn into the name tag's own buffers with its matrix, where the game is about
	 * to draw the marked text ({@code x, y}); {@code argb}'s alpha follows the text's (faint while
	 * sneaking).
	 ^/
	//? if >=1.19.3 {
	public static void draw(org.joml.Matrix4f matrix, net.minecraft.client.renderer.MultiBufferSource buffers, float x, float y, int argb, int light) {
	//?} else {
	/^public static void draw(com.mojang.math.Matrix4f matrix, net.minecraft.client.renderer.MultiBufferSource buffers, float x, float y, int argb, int light) {
	^///?}
		if (!uploaded) {
			return;
		}
		int a = argb >>> 24;
		if (a == 0) {
			a = 255; // the game treats a colour without alpha as opaque
		}
		float s = BadgeIcon.SIZE;
		com.mojang.blaze3d.vertex.VertexConsumer b = buffers.getBuffer(net.minecraft.client.renderer.RenderType.text(Mc.id(TEXTURE)));
		//? if >=1.21 {
		int c = a << 24 | 0xFFFFFF;
		b.addVertex(matrix, x, y, 0).setColor(c).setUv(0, 0).setLight(light);
		b.addVertex(matrix, x, y + s, 0).setColor(c).setUv(0, 1).setLight(light);
		b.addVertex(matrix, x + s, y + s, 0).setColor(c).setUv(1, 1).setLight(light);
		b.addVertex(matrix, x + s, y, 0).setColor(c).setUv(1, 0).setLight(light);
		//?} else {
		/^b.vertex(matrix, x, y, 0).color(255, 255, 255, a).uv(0, 0).uv2(light).endVertex();
		b.vertex(matrix, x, y + s, 0).color(255, 255, 255, a).uv(0, 1).uv2(light).endVertex();
		b.vertex(matrix, x + s, y + s, 0).color(255, 255, 255, a).uv(1, 1).uv2(light).endVertex();
		b.vertex(matrix, x + s, y, 0).color(255, 255, 255, a).uv(1, 0).uv2(light).endVertex();
		^///?}
	}
	*///?} else {
	/*/^* 1.13 and 1.14: name tags draw with GL; the badge goes through the Tesselator at the text's place. ^/
	public static void drawGl(float x, float y, int argb) {
		if (!uploaded) {
			return;
		}
		int a = argb >>> 24;
		if (a == 0) {
			a = 255;
		}
		float s = BadgeIcon.SIZE;
		Mc.client().getTextureManager().bind(Mc.id(TEXTURE));
		com.mojang.blaze3d.vertex.Tesselator t = com.mojang.blaze3d.vertex.Tesselator.getInstance();
		com.mojang.blaze3d.vertex.BufferBuilder b = t.getBuilder();
		b.begin(7, com.mojang.blaze3d.vertex.DefaultVertexFormat.POSITION_TEX_COLOR); // GL_QUADS
		b.vertex(x, y, 0).uv(0, 0).color(255, 255, 255, a).endVertex();
		b.vertex(x, y + s, 0).uv(0, 1).color(255, 255, 255, a).endVertex();
		b.vertex(x + s, y + s, 0).uv(1, 1).color(255, 255, 255, a).endVertex();
		b.vertex(x + s, y, 0).uv(1, 0).color(255, 255, 255, a).endVertex();
		t.end();
	}
	*///?}
}
