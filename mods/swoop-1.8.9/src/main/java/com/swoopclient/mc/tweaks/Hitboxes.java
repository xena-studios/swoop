package com.swoopclient.mc.tweaks;

import com.mojang.blaze3d.platform.GlStateManager;
import com.swoopclient.common.settings.ColorSetting;
import net.minecraft.client.render.WorldRenderer;
import net.minecraft.entity.Entity;
import net.minecraft.entity.ItemEntity;
import net.minecraft.entity.LivingEntity;
import net.minecraft.entity.player.PlayerEntity;
import net.minecraft.entity.projectile.Projectile;
import net.minecraft.util.math.Box;
import net.minecraft.util.math.Vec3d;
import org.lwjgl.opengl.GL11;

/** Swoop's hitbox renderer: the same boxes as F3+B, coloured by entity type. */
public final class Hitboxes {
	private Hitboxes() {
	}

	/** Whether entity hitboxes should be drawn (the module, or vanilla's F3+B). */
	public static boolean enabled(boolean vanilla) {
		return vanilla || Tweaks.hitboxes.isActive();
	}

	public static void draw(Entity entity, double x, double y, double z, float tickDelta) {
		int color = colorFor(entity).argb();
		GlStateManager.depthMask(false);
		GlStateManager.disableTexture();
		GlStateManager.disableLighting();
		GlStateManager.disableCull();
		GlStateManager.enableBlend();
		GlStateManager.blendFuncSeparate(GL11.GL_SRC_ALPHA, GL11.GL_ONE_MINUS_SRC_ALPHA, GL11.GL_ONE, GL11.GL_ZERO);
		GL11.glLineWidth(Tweaks.hbWidth.getFloat());

		Box box = com.swoopclient.mc.core.Mc.box(entity);
		Box shifted = com.swoopclient.mc.core.Mc.newBox(box.minX - entity.x + x, box.minY - entity.y + y, box.minZ - entity.z + z,
				box.maxX - entity.x + x, box.maxY - entity.y + y, box.maxZ - entity.z + z);
		drawBox(shifted, color);

		if (entity instanceof LivingEntity) {
			float eye = entity.getEyeHeight();
			if (Tweaks.hbEyes.isOn()) {
				float half = entity.width / 2.0F;
				drawBox(com.swoopclient.mc.core.Mc.newBox(x - half, y + eye - 0.01, z - half, x + half, y + eye + 0.01, z + half), 0xFFFF5555);
			}
			if (Tweaks.hbLook.isOn()) {
				Vec3d look = com.swoopclient.mc.core.Mc.look(entity, tickDelta);
				GL11.glBegin(GL11.GL_LINES);
				color(0xFF5599FF);
				GL11.glVertex3d(x, y + eye, z);
				GL11.glVertex3d(x + look.x * 2.0, y + eye + look.y * 2.0, z + look.z * 2.0);
				GL11.glEnd();
			}
		}

		GL11.glLineWidth(1.0F);
		GlStateManager.color(1.0F, 1.0F, 1.0F, 1.0F);
		GlStateManager.enableTexture();
		GlStateManager.enableLighting();
		GlStateManager.enableCull();
		GlStateManager.disableBlend();
		GlStateManager.depthMask(true);
	}

	private static ColorSetting colorFor(Entity e) {
		if (e instanceof PlayerEntity) {
			return Tweaks.hbPlayer;
		}
		if (e instanceof LivingEntity) {
			return Tweaks.hbMob;
		}
		if (e instanceof ItemEntity) {
			return Tweaks.hbItem;
		}
		if (e instanceof Projectile) {
			return Tweaks.hbProjectile;
		}
		return Tweaks.hbOther;
	}

	private static void drawBox(Box b, int argb) {
		//? if <1.8 {
		/*color(argb);
		WorldRenderer.method_6886(b, -1);
		*///?} else if <1.8.2 {
		/*color(argb);
		WorldRenderer.method_9896(b, -1);
		*///?} else {
		WorldRenderer.drawBox(b, argb >> 16 & 0xFF, argb >> 8 & 0xFF, argb & 0xFF, argb >>> 24);
		//?}
	}

	private static void color(int argb) {
		GlStateManager.color((argb >> 16 & 0xFF) / 255.0F, (argb >> 8 & 0xFF) / 255.0F, (argb & 0xFF) / 255.0F,
				(argb >>> 24) / 255.0F);
	}
}
