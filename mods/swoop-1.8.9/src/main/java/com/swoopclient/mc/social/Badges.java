package com.swoopclient.mc.social;

import com.mojang.blaze3d.platform.GlStateManager;
import com.swoopclient.common.social.BadgeIcon;
import net.minecraft.client.MinecraftClient;
import net.minecraft.client.texture.NativeImageBackedTexture;
import net.minecraft.entity.player.PlayerEntity;
import net.minecraft.util.Identifier;
import org.lwjgl.opengl.GL11;

import java.awt.image.BufferedImage;
import java.util.HashSet;
import java.util.Set;
import java.util.UUID;

/**
 * Draws the Swoop badge (docs/core-social.md, hook 4) before Swoop players' names in the tab
 * list and in the name tag above their heads, without changing the name text (servers and other
 * mods read it). While the tab list or a badged player's name tag is drawn, the exact text of
 * those names is "armed": the font then measures it {@link BadgeIcon#nameOffset()} wider (so the
 * tab list's column and the name tag's backing grow to fit) and draws it that far to the right,
 * with the badge in the space ({@code mixin.SocialFontMixin}).
 */
public final class Badges {
	public static final int OFFSET = BadgeIcon.nameOffset();

	/** The name tag being drawn above a badged player, or null. */
	private static String nameTag;
	/** Badged names in the tab list being drawn. */
	private static final Set<String> TAB = new HashSet<String>();
	private static boolean inTab;
	private static boolean drawing;
	private static Identifier texture;

	private static final Identifier FONT = new Identifier("textures/font/ascii.png");

	private Badges() {
	}

	// ------------------------------------------------------------ arming (the renderer hooks)

	/** A player's name tag is about to be drawn. */
	public static void nameTagStart(PlayerEntity player) {
		nameTag = Social.badge(Social.uuid(player)) ? player.getName().asFormattedString() : null;
	}

	public static void nameTagEnd() {
		nameTag = null;
	}

	public static void tabStart() {
		inTab = true;
		TAB.clear();
	}

	public static void tabEnd() {
		inTab = false;
		TAB.clear();
	}

	/** The tab list made a player's name: badge it if they're a Swoop player. */
	public static void tabName(UUID uuid, String text) {
		if (inTab && text != null && Social.badge(uuid)) {
			TAB.add(text);
		}
	}

	/** The same, by name (1.7.10's tab list doesn't know UUIDs). */
	public static void tabNameByName(String name, String text) {
		if (inTab && text != null && Social.badgeByName(name)) {
			TAB.add(text);
		}
	}

	/** Whether this text gets a badge where it's drawn now. */
	public static boolean armed(String text) {
		if (nameTag == null && !inTab) {
			return false; // nearly every text: asked for each one drawn or measured
		}
		return !drawing && text != null && (text.equals(nameTag) || TAB.contains(text));
	}

	// ------------------------------------------------------------ the font hooks

	/** Enters a badged draw (false when one is already running). */
	public static boolean enter() {
		if (drawing) {
			return false;
		}
		drawing = true;
		return true;
	}

	public static void exit() {
		drawing = false;
	}

	/**
	 * The badge with its top left at (x, y), at the text's opacity ({@code color}'s alpha, which
	 * the font treats as opaque when it's nearly 0, as here).
	 */
	public static void draw(float x, float y, int color) {
		MinecraftClient client = MinecraftClient.getInstance();
		if (texture == null) {
			int s = BadgeIcon.SIZE;
			BufferedImage img = new BufferedImage(s, s, BufferedImage.TYPE_INT_ARGB);
			img.setRGB(0, 0, s, s, BadgeIcon.argb(), 0, s);
			texture = client.getTextureManager().registerDynamicTexture("swoop_badge", new NativeImageBackedTexture(img));
		}
		float a = (color & 0xFC000000) == 0 ? 1f : ((color >>> 24) & 0xFF) / 255f;
		client.getTextureManager().bindTexture(texture);
		GlStateManager.enableTexture();
		GlStateManager.enableAlphaTest();
		GlStateManager.color(1f, 1f, 1f, a);
		float s = BadgeIcon.SIZE;
		GL11.glBegin(GL11.GL_QUADS);
		GL11.glTexCoord2f(0f, 0f);
		GL11.glVertex3f(x, y, 0f);
		GL11.glTexCoord2f(0f, 1f);
		GL11.glVertex3f(x, y + s, 0f);
		GL11.glTexCoord2f(1f, 1f);
		GL11.glVertex3f(x + s, y + s, 0f);
		GL11.glTexCoord2f(1f, 0f);
		GL11.glVertex3f(x + s, y, 0f);
		GL11.glEnd();
		// The font binds its page per glyph, but anything after may expect it still bound.
		client.getTextureManager().bindTexture(FONT);
	}
}
