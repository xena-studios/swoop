package com.swoopclient.mc.cosmetics;

import com.mojang.blaze3d.platform.GlStateManager;
import com.swoopclient.common.cosmetics.WingFlap;
import com.swoopclient.common.cosmetics.WingMesh;
import net.minecraft.client.network.AbstractClientPlayerEntity;
import net.minecraft.client.render.BufferBuilder;
import net.minecraft.client.render.Tessellator;
import net.minecraft.client.render.VertexFormats;
import net.minecraft.client.render.entity.PlayerEntityRenderer;
//? if >=1.8 {
import net.minecraft.client.render.entity.feature.FeatureRenderer;
//?}
import org.lwjgl.opengl.GL11;

/**
 * Swoop wings ({@link Cosmetics}): two textured slabs hinged on the upper back. They follow the
 * body's pose (sneaking leans them forward with it) and take the player's light like the rest of
 * the model, since they're drawn in the player's own feature pass with normals.
 */
//? if <1.8 {
/*// 1.7.10 has no feature layers: CosmeticsRendererMixin calls render after the player's own extras.
public final class WingsFeatureRenderer {
*///?} else if <1.8.2 {
/*// 1.8 and 1.8.1: the jar lost FeatureRenderer's type parameter.
public final class WingsFeatureRenderer implements FeatureRenderer {
*///?} else {
public final class WingsFeatureRenderer implements FeatureRenderer<AbstractClientPlayerEntity> {
//?}
	private final PlayerEntityRenderer renderer;

	public WingsFeatureRenderer(PlayerEntityRenderer renderer) {
		this.renderer = renderer;
	}

	//? if >=1.8 <1.8.2 {
	/*@Override
	public void render(net.minecraft.entity.LivingEntity entity, float handSwing, float handSwingAmount, float tickDelta, float age,
			float headYaw, float headPitch, float scale) {
		render((AbstractClientPlayerEntity) entity, handSwing, handSwingAmount, tickDelta, age, headYaw, headPitch, scale);
	}

	*///?}
	//? if >=1.8.2 {
	@Override
	//?}
	public void render(AbstractClientPlayerEntity player, float handSwing, float handSwingAmount, float tickDelta, float age,
			float headYaw, float headPitch, float scale) {
		Cosmetics.Wings wings = Cosmetics.wingsFor(player);
		if (wings == null || player.isInvisible()) {
			return;
		}
		// An elytra takes the wings' place (and wears the cape's texture, as in vanilla).
		//? if >=1.9 {
		/*net.minecraft.item.ItemStack chest = com.swoopclient.mc.core.Mc.armor(player, 2);
		if (!com.swoopclient.mc.core.Mc.empty(chest) && chest.getItem() == net.minecraft.item.Items.ELYTRA) {
			return;
		}
		*///?}
		boolean flying = player.abilities.flying;
		if (flying && !Cosmetics.wingsWhileFlying.isOn()) {
			return;
		}
		WingFlap flap = Cosmetics.flapFor(player, wings);
		flap.update(age, player.isSprinting() || flying, player.isSneaking());
		//? if <1.8 {
		/*net.minecraft.client.MinecraftClient.getInstance().getTextureManager().bindTexture(wings.texture);
		*///?} else {
		renderer.bindTexture(wings.texture);
		//?}
		GlStateManager.color(1.0F, 1.0F, 1.0F, 1.0F);
		GlStateManager.enableAlphaTest();
		GlStateManager.alphaFunc(GL11.GL_GREATER, 0.1F);
		GlStateManager.pushMatrix();
		// The same pose as the body: the model moves down when sneaking, and the body tilts.
		if (player.isSneaking()) {
			GlStateManager.translate(0.0F, 0.2F, 0.0F);
		}
		//? if <1.8 {
		/*((com.swoopclient.mc.cosmetics.mixin.CosmeticsFeaturesAccessor) renderer).swoop$model().body.preRender(scale);
		*///?} else {
		renderer.getModel().body.preRender(scale);
		//?}
		draw(wings.left, 1, flap.sweep(), flap.lift(), scale);
		draw(wings.right, -1, flap.sweep(), flap.lift(), scale);
		GlStateManager.popMatrix();
	}

	/** One wing, {@code side} 1 for the left (toward +x), -1 for the right. */
	private static void draw(float[] mesh, int side, float sweep, float lift, float scale) {
		GlStateManager.pushMatrix();
		GlStateManager.translate(side * WingMesh.ROOT_X * scale, WingMesh.ROOT_Y * scale, WingMesh.ROOT_Z * scale);
		// Turn the tip back from the body, then raise it.
		GlStateManager.rotate(-side * sweep, 0.0F, 1.0F, 0.0F);
		GlStateManager.rotate(-side * lift, 0.0F, 0.0F, 1.0F);
		GlStateManager.translate(0.0F, -WingMesh.HINGE_Y * scale, 0.0F);
		Tessellator tess = Tessellator.getInstance();
		BufferBuilder buf = tess.getBuffer();
		buf.begin(GL11.GL_QUADS, VertexFormats.POSITION_TEXTURE_NORMAL);
		for (int i = 0; i < mesh.length; i += WingMesh.FLOATS_PER_QUAD) {
			float nx = mesh[i + 20];
			float ny = mesh[i + 21];
			float nz = mesh[i + 22];
			for (int c = 0; c < 4; c++) {
				int o = i + c * 5;
				buf.vertex(mesh[o] * scale, mesh[o + 1] * scale, mesh[o + 2] * scale)
						.texture(mesh[o + 3], mesh[o + 4]).normal(nx, ny, nz).next();
			}
		}
		tess.draw();
		GlStateManager.popMatrix();
	}

	//? if >=1.8 {
	@Override
	public boolean combineTextures() {
		return true;
	}
	//?}
}
