package com.swoopclient.mc.cosmetics;

// Swoop wings (Cosmetics) as a player render layer: two textured slabs hinged on the upper back,
// posed with the body (crouching leans them with it) and drawn with the entity's own render type,
// light and hurt overlay, so they're lit like the rest of the player. Hidden with an elytra on,
// while invisible, and while flying if the player turned that off. Four eras: the submit-node
// renderer with avatar render states (1.21.9 and later), render states drawn into buffers (1.21.2
// to 1.21.8), entity-based layers with a PoseStack (1.15 to 1.21.1), and 1.14's and 1.13's GL layers. Line
// comments only: each class sits in a version comment.

//? if >=1.21.9 {
import com.mojang.blaze3d.vertex.PoseStack;
import com.mojang.math.Axis;
import com.swoopclient.common.cosmetics.WingMesh;
import com.swoopclient.mc.platform.Mc;
import net.minecraft.client.renderer.SubmitNodeCollector;
import net.minecraft.client.renderer.entity.LivingEntityRenderer;
import net.minecraft.client.renderer.entity.RenderLayerParent;
import net.minecraft.client.renderer.entity.layers.RenderLayer;
import net.minecraft.client.renderer.entity.state.AvatarRenderState;
import net.minecraft.core.component.DataComponents;
//? if >=1.21.11 {
import net.minecraft.client.model.player.PlayerModel;
import net.minecraft.client.renderer.rendertype.RenderType;
import net.minecraft.client.renderer.rendertype.RenderTypes;
//?} else {
/*import net.minecraft.client.model.PlayerModel;
import net.minecraft.client.renderer.RenderType;
*///?}

public final class WingsLayer extends RenderLayer<AvatarRenderState, PlayerModel> {
	public WingsLayer(RenderLayerParent<AvatarRenderState, PlayerModel> parent) {
		super(parent);
	}

	@Override
	public void submit(PoseStack poseStack, SubmitNodeCollector collector, int light, AvatarRenderState state, float yRot, float xRot) {
		Cosmetics.Wings wings = Cosmetics.wingsFor(state.id);
		if (wings == null || state.isInvisible || state.chestEquipment.has(DataComponents.GLIDER)) {
			return;
		}
		// The render state doesn't say whether a player flies or sprints: your own wings use yours.
		net.minecraft.client.player.LocalPlayer player = wings.own() ? Mc.client().player : null;
		boolean flying = player != null && player.getAbilities().flying;
		if (flying && !Cosmetics.wingsWhileFlying.isOn()) {
			return;
		}
		boolean sprinting = player != null && player.isSprinting();
		wings.flap.update(state.ageInTicks, sprinting || flying || state.isFallFlying, state.isCrouching);
		int overlay = LivingEntityRenderer.getOverlayCoords(state, 0.0F);
		//? if >=1.21.11 {
		RenderType type = RenderTypes.entityCutout(net.minecraft.resources.Identifier.parse(wings.texture));
		//?} else {
		/*RenderType type = RenderType.entityCutout(net.minecraft.resources.ResourceLocation.parse(wings.texture));
		*///?}
		poseStack.pushPose();
		getParentModel().body.translateAndRotate(poseStack);
		wing(poseStack, collector, type, wings.left, 1, wings.flap.sweep(), wings.flap.lift(), light, overlay);
		wing(poseStack, collector, type, wings.right, -1, wings.flap.sweep(), wings.flap.lift(), light, overlay);
		poseStack.popPose();
	}

	// One wing, side 1 for the left (toward +x), -1 for the right.
	private static void wing(PoseStack poseStack, SubmitNodeCollector collector, RenderType type, float[] mesh, int side,
			float sweep, float lift, int light, int overlay) {
		poseStack.pushPose();
		poseStack.translate(side * WingMesh.ROOT_X / 16.0F, WingMesh.ROOT_Y / 16.0F, WingMesh.ROOT_Z / 16.0F);
		// Turn the tip back from the body, then raise it.
		//? if >=26.3 {
		poseStack.rotate(Axis.YP.rotationDegrees(-side * sweep));
		poseStack.rotate(Axis.ZP.rotationDegrees(-side * lift));
		//?} else {
		/*poseStack.mulPose(Axis.YP.rotationDegrees(-side * sweep));
		poseStack.mulPose(Axis.ZP.rotationDegrees(-side * lift));
		*///?}
		poseStack.translate(0.0F, -WingMesh.HINGE_Y / 16.0F, 0.0F);
		collector.submitCustomGeometry(poseStack, type, (pose, buffer) -> {
			for (int i = 0; i < mesh.length; i += WingMesh.FLOATS_PER_QUAD) {
				float nx = mesh[i + 20];
				float ny = mesh[i + 21];
				float nz = mesh[i + 22];
				for (int c = 0; c < 4; c++) {
					int o = i + c * 5;
					buffer.addVertex(pose, mesh[o] / 16.0F, mesh[o + 1] / 16.0F, mesh[o + 2] / 16.0F)
							.setColor(-1).setUv(mesh[o + 3], mesh[o + 4]).setOverlay(overlay).setLight(light)
							.setNormal(pose, nx, ny, nz);
				}
			}
		});
		poseStack.popPose();
	}
}
//?} else if >=1.21.2 {
/*import com.mojang.blaze3d.vertex.PoseStack;
import com.mojang.blaze3d.vertex.VertexConsumer;
import com.mojang.math.Axis;
import com.swoopclient.common.cosmetics.WingMesh;
import com.swoopclient.mc.platform.Mc;
import net.minecraft.client.model.PlayerModel;
import net.minecraft.client.renderer.MultiBufferSource;
import net.minecraft.client.renderer.RenderType;
import net.minecraft.client.renderer.entity.LivingEntityRenderer;
import net.minecraft.client.renderer.entity.RenderLayerParent;
import net.minecraft.client.renderer.entity.layers.RenderLayer;
import net.minecraft.client.renderer.entity.state.PlayerRenderState;
import net.minecraft.core.component.DataComponents;

public final class WingsLayer extends RenderLayer<PlayerRenderState, PlayerModel> {
	public WingsLayer(RenderLayerParent<PlayerRenderState, PlayerModel> parent) {
		super(parent);
	}

	@Override
	public void render(PoseStack poseStack, MultiBufferSource buffers, int light, PlayerRenderState state, float yRot, float xRot) {
		Cosmetics.Wings wings = Cosmetics.wingsFor(state.id);
		//? if >=1.21.4 {
		net.minecraft.world.item.ItemStack chest = state.chestEquipment;
		//?} else {
		/^net.minecraft.world.item.ItemStack chest = state.chestItem;
		^///?}
		if (wings == null || state.isInvisible || chest.has(DataComponents.GLIDER)) {
			return;
		}
		// The render state doesn't say whether a player flies or sprints: your own wings use yours.
		net.minecraft.client.player.LocalPlayer player = wings.own() ? Mc.client().player : null;
		boolean flying = player != null && player.getAbilities().flying;
		if (flying && !Cosmetics.wingsWhileFlying.isOn()) {
			return;
		}
		boolean sprinting = player != null && player.isSprinting();
		wings.flap.update(state.ageInTicks, sprinting || flying || state.isFallFlying, state.isCrouching);
		int overlay = LivingEntityRenderer.getOverlayCoords(state, 0.0F);
		VertexConsumer buffer = buffers.getBuffer(RenderType.entityCutout(net.minecraft.resources.ResourceLocation.parse(wings.texture)));
		poseStack.pushPose();
		getParentModel().body.translateAndRotate(poseStack);
		wing(poseStack, buffer, wings.left, 1, wings.flap.sweep(), wings.flap.lift(), light, overlay);
		wing(poseStack, buffer, wings.right, -1, wings.flap.sweep(), wings.flap.lift(), light, overlay);
		poseStack.popPose();
	}

	// One wing, side 1 for the left (toward +x), -1 for the right.
	private static void wing(PoseStack poseStack, VertexConsumer buffer, float[] mesh, int side, float sweep, float lift,
			int light, int overlay) {
		poseStack.pushPose();
		poseStack.translate(side * WingMesh.ROOT_X / 16.0F, WingMesh.ROOT_Y / 16.0F, WingMesh.ROOT_Z / 16.0F);
		poseStack.mulPose(Axis.YP.rotationDegrees(-side * sweep));
		poseStack.mulPose(Axis.ZP.rotationDegrees(-side * lift));
		poseStack.translate(0.0F, -WingMesh.HINGE_Y / 16.0F, 0.0F);
		PoseStack.Pose pose = poseStack.last();
		for (int i = 0; i < mesh.length; i += WingMesh.FLOATS_PER_QUAD) {
			float nx = mesh[i + 20];
			float ny = mesh[i + 21];
			float nz = mesh[i + 22];
			for (int c = 0; c < 4; c++) {
				int o = i + c * 5;
				buffer.addVertex(pose, mesh[o] / 16.0F, mesh[o + 1] / 16.0F, mesh[o + 2] / 16.0F)
						.setColor(-1).setUv(mesh[o + 3], mesh[o + 4]).setOverlay(overlay).setLight(light)
						.setNormal(pose, nx, ny, nz);
			}
		}
		poseStack.popPose();
	}
}
*///?} else if >=1.15 {
/*import com.mojang.blaze3d.vertex.PoseStack;
import com.mojang.blaze3d.vertex.VertexConsumer;
import com.swoopclient.common.cosmetics.WingMesh;
import net.minecraft.client.model.PlayerModel;
import net.minecraft.client.player.AbstractClientPlayer;
import net.minecraft.client.renderer.MultiBufferSource;
import net.minecraft.client.renderer.RenderType;
import net.minecraft.client.renderer.entity.LivingEntityRenderer;
import net.minecraft.client.renderer.entity.RenderLayerParent;
import net.minecraft.client.renderer.entity.layers.RenderLayer;
import net.minecraft.world.entity.EquipmentSlot;
import net.minecraft.world.item.Items;

public final class WingsLayer extends RenderLayer<AbstractClientPlayer, PlayerModel<AbstractClientPlayer>> {
	public WingsLayer(RenderLayerParent<AbstractClientPlayer, PlayerModel<AbstractClientPlayer>> parent) {
		super(parent);
	}

	@Override
	public void render(PoseStack poseStack, MultiBufferSource buffers, int light, AbstractClientPlayer player, float limbSwing,
			float limbSwingAmount, float partialTick, float ageInTicks, float netHeadYaw, float headPitch) {
		Cosmetics.Wings wings = Cosmetics.wingsFor(player.getId());
		if (wings == null || player.isInvisible() || player.getItemBySlot(EquipmentSlot.CHEST).getItem() == Items.ELYTRA) {
			return;
		}
		//? if >=1.17 {
		boolean flying = player.getAbilities().flying;
		//?} else {
		/^boolean flying = player.abilities.flying;
		^///?}
		if (flying && !Cosmetics.wingsWhileFlying.isOn()) {
			return;
		}
		wings.flap.update(ageInTicks, player.isSprinting() || flying || player.isFallFlying(), player.isCrouching());
		int overlay = LivingEntityRenderer.getOverlayCoords(player, 0.0F);
		//? if >=1.21 {
		net.minecraft.resources.ResourceLocation id = net.minecraft.resources.ResourceLocation.parse(wings.texture);
		//?} else {
		/^net.minecraft.resources.ResourceLocation id = new net.minecraft.resources.ResourceLocation(wings.texture);
		^///?}
		VertexConsumer buffer = buffers.getBuffer(RenderType.entityCutout(id));
		poseStack.pushPose();
		getParentModel().body.translateAndRotate(poseStack);
		wing(poseStack, buffer, wings.left, 1, wings.flap.sweep(), wings.flap.lift(), light, overlay);
		wing(poseStack, buffer, wings.right, -1, wings.flap.sweep(), wings.flap.lift(), light, overlay);
		poseStack.popPose();
	}

	// One wing, side 1 for the left (toward +x), -1 for the right.
	private static void wing(PoseStack poseStack, VertexConsumer buffer, float[] mesh, int side, float sweep, float lift,
			int light, int overlay) {
		poseStack.pushPose();
		poseStack.translate(side * WingMesh.ROOT_X / 16.0F, WingMesh.ROOT_Y / 16.0F, WingMesh.ROOT_Z / 16.0F);
		//? if >=1.19.3 {
		poseStack.mulPose(com.mojang.math.Axis.YP.rotationDegrees(-side * sweep));
		poseStack.mulPose(com.mojang.math.Axis.ZP.rotationDegrees(-side * lift));
		//?} else {
		/^poseStack.mulPose(com.mojang.math.Vector3f.YP.rotationDegrees(-side * sweep));
		poseStack.mulPose(com.mojang.math.Vector3f.ZP.rotationDegrees(-side * lift));
		^///?}
		poseStack.translate(0.0F, -WingMesh.HINGE_Y / 16.0F, 0.0F);
		PoseStack.Pose pose = poseStack.last();
		for (int i = 0; i < mesh.length; i += WingMesh.FLOATS_PER_QUAD) {
			float nx = mesh[i + 20];
			float ny = mesh[i + 21];
			float nz = mesh[i + 22];
			for (int c = 0; c < 4; c++) {
				int o = i + c * 5;
				float x = mesh[o] / 16.0F;
				float y = mesh[o + 1] / 16.0F;
				float z = mesh[o + 2] / 16.0F;
				//? if >=1.21 {
				buffer.addVertex(pose, x, y, z).setColor(-1).setUv(mesh[o + 3], mesh[o + 4]).setOverlay(overlay).setLight(light)
						.setNormal(pose, nx, ny, nz);
				//?} else if >=1.20.5 {
				/^buffer.vertex(pose.pose(), x, y, z).color(255, 255, 255, 255).uv(mesh[o + 3], mesh[o + 4]).overlayCoords(overlay)
						.uv2(light).normal(pose, nx, ny, nz).endVertex();
				^///?} else {
				/^buffer.vertex(pose.pose(), x, y, z).color(255, 255, 255, 255).uv(mesh[o + 3], mesh[o + 4]).overlayCoords(overlay)
						.uv2(light).normal(pose.normal(), nx, ny, nz).endVertex();
				^///?}
			}
		}
		poseStack.popPose();
	}
}
*///?} else if >=1.14 {
/*import com.swoopclient.common.cosmetics.WingMesh;
import com.mojang.blaze3d.platform.GlStateManager;
import com.mojang.blaze3d.vertex.BufferBuilder;
import com.mojang.blaze3d.vertex.DefaultVertexFormat;
import com.mojang.blaze3d.vertex.Tesselator;
import net.minecraft.client.model.PlayerModel;
import net.minecraft.client.player.AbstractClientPlayer;
import net.minecraft.client.renderer.entity.RenderLayerParent;
import net.minecraft.client.renderer.entity.layers.RenderLayer;
import net.minecraft.world.entity.EquipmentSlot;
import net.minecraft.world.item.Items;

// 1.14: layers draw with GL. The renderer has bound the player's own texture and set the lighting
// and hurt tint (colorsOnDamage); the wings bind theirs and draw through the Tesselator.
public final class WingsLayer extends RenderLayer<AbstractClientPlayer, PlayerModel<AbstractClientPlayer>> {
	public WingsLayer(RenderLayerParent<AbstractClientPlayer, PlayerModel<AbstractClientPlayer>> parent) {
		super(parent);
	}

	@Override
	public void render(AbstractClientPlayer player, float limbSwing, float limbSwingAmount, float partialTick, float ageInTicks,
			float netHeadYaw, float headPitch, float scale) {
		Cosmetics.Wings wings = Cosmetics.wingsFor(player.getId());
		if (wings == null || player.isInvisible() || player.getItemBySlot(EquipmentSlot.CHEST).getItem() == Items.ELYTRA) {
			return;
		}
		boolean flying = player.abilities.flying;
		if (flying && !Cosmetics.wingsWhileFlying.isOn()) {
			return;
		}
		wings.flap.update(ageInTicks, player.isSprinting() || flying || player.isFallFlying(), player.isVisuallySneaking());
		bindTexture(new net.minecraft.resources.ResourceLocation(wings.texture));
		GlStateManager.pushMatrix();
		getParentModel().body.translateTo(scale);
		wing(wings.left, 1, wings.flap.sweep(), wings.flap.lift());
		wing(wings.right, -1, wings.flap.sweep(), wings.flap.lift());
		GlStateManager.popMatrix();
	}

	@Override
	public boolean colorsOnDamage() {
		return true;
	}

	// One wing, side 1 for the left (toward +x), -1 for the right.
	private static void wing(float[] mesh, int side, float sweep, float lift) {
		GlStateManager.pushMatrix();
		GlStateManager.translatef(side * WingMesh.ROOT_X / 16.0F, WingMesh.ROOT_Y / 16.0F, WingMesh.ROOT_Z / 16.0F);
		GlStateManager.rotatef(-side * sweep, 0.0F, 1.0F, 0.0F);
		GlStateManager.rotatef(-side * lift, 0.0F, 0.0F, 1.0F);
		GlStateManager.translatef(0.0F, -WingMesh.HINGE_Y / 16.0F, 0.0F);
		Tesselator tesselator = Tesselator.getInstance();
		BufferBuilder buffer = tesselator.getBuilder();
		buffer.begin(7, DefaultVertexFormat.POSITION_TEX_NORMAL); // GL_QUADS
		for (int i = 0; i < mesh.length; i += WingMesh.FLOATS_PER_QUAD) {
			float nx = mesh[i + 20];
			float ny = mesh[i + 21];
			float nz = mesh[i + 22];
			for (int c = 0; c < 4; c++) {
				int o = i + c * 5;
				buffer.vertex(mesh[o] / 16.0F, mesh[o + 1] / 16.0F, mesh[o + 2] / 16.0F).uv(mesh[o + 3], mesh[o + 4]).normal(nx, ny, nz).endVertex();
			}
		}
		tesselator.end();
		GlStateManager.popMatrix();
	}
}
*///?} else {
/*import com.swoopclient.common.cosmetics.WingMesh;
import com.mojang.blaze3d.platform.GlStateManager;
import com.mojang.blaze3d.vertex.BufferBuilder;
import com.mojang.blaze3d.vertex.DefaultVertexFormat;
import com.mojang.blaze3d.vertex.Tesselator;
import net.minecraft.client.player.AbstractClientPlayer;
import net.minecraft.client.renderer.entity.layers.RenderLayer;
import net.minecraft.client.renderer.entity.player.PlayerRenderer;
import net.minecraft.world.entity.EquipmentSlot;
import net.minecraft.world.item.Items;

// 1.13: as 1.14, but a layer is an interface that keeps its own renderer (as the cape layer does).
public final class WingsLayer implements RenderLayer<AbstractClientPlayer> {
	private final PlayerRenderer parent;

	public WingsLayer(PlayerRenderer parent) {
		this.parent = parent;
	}

	@Override
	public void render(AbstractClientPlayer player, float limbSwing, float limbSwingAmount, float partialTick, float ageInTicks,
			float netHeadYaw, float headPitch, float scale) {
		Cosmetics.Wings wings = Cosmetics.wingsFor(player.getId());
		if (wings == null || player.isInvisible() || player.getItemBySlot(EquipmentSlot.CHEST).getItem() == Items.ELYTRA) {
			return;
		}
		boolean flying = player.abilities.flying;
		if (flying && !Cosmetics.wingsWhileFlying.isOn()) {
			return;
		}
		wings.flap.update(ageInTicks, player.isSprinting() || flying || player.isFallFlying(), player.isSneaking());
		parent.bindTexture(new net.minecraft.resources.ResourceLocation(wings.texture));
		GlStateManager.pushMatrix();
		parent.getModel().body.translateTo(scale);
		wing(wings.left, 1, wings.flap.sweep(), wings.flap.lift());
		wing(wings.right, -1, wings.flap.sweep(), wings.flap.lift());
		GlStateManager.popMatrix();
	}

	@Override
	public boolean colorsOnDamage() {
		return true;
	}

	// One wing, side 1 for the left (toward +x), -1 for the right.
	private static void wing(float[] mesh, int side, float sweep, float lift) {
		GlStateManager.pushMatrix();
		GlStateManager.translatef(side * WingMesh.ROOT_X / 16.0F, WingMesh.ROOT_Y / 16.0F, WingMesh.ROOT_Z / 16.0F);
		GlStateManager.rotatef(-side * sweep, 0.0F, 1.0F, 0.0F);
		GlStateManager.rotatef(-side * lift, 0.0F, 0.0F, 1.0F);
		GlStateManager.translatef(0.0F, -WingMesh.HINGE_Y / 16.0F, 0.0F);
		Tesselator tesselator = Tesselator.getInstance();
		BufferBuilder buffer = tesselator.getBuilder();
		buffer.begin(7, DefaultVertexFormat.POSITION_TEX_NORMAL); // GL_QUADS
		for (int i = 0; i < mesh.length; i += WingMesh.FLOATS_PER_QUAD) {
			float nx = mesh[i + 20];
			float ny = mesh[i + 21];
			float nz = mesh[i + 22];
			for (int c = 0; c < 4; c++) {
				int o = i + c * 5;
				buffer.vertex(mesh[o] / 16.0F, mesh[o + 1] / 16.0F, mesh[o + 2] / 16.0F).uv(mesh[o + 3], mesh[o + 4]).normal(nx, ny, nz).endVertex();
			}
		}
		tesselator.end();
		GlStateManager.popMatrix();
	}
}
*///?}
