package com.swoopclient.mc.core;

import net.minecraft.client.MinecraftClient;
import net.minecraft.client.gui.widget.ButtonWidget;
import net.minecraft.client.gui.widget.TextFieldWidget;
import net.minecraft.client.sound.PositionedSoundInstance;
import net.minecraft.entity.player.PlayerEntity;
import net.minecraft.item.ItemStack;

/**
 * Small game calls whose names or shapes differ between the Legacy Fabric versions Swoop is
 * built for (see the version comments, mods/swoop-1.8.9/legacy-versions.gradle). Shared code
 * calls these instead of carrying a version comment at every call site.
 */
public final class Mc {
	private Mc() {
	}

	/** Forge's mod loader package (FML moved it with 1.8). */
	//? if <1.8 {
	/*public static final String FML = "cpw.mods.fml";
	*///?} else {
	public static final String FML = "net.minecraftforge.fml";
	//?}

	/** A screen's button list (a raw list on 1.7.10). */
	@SuppressWarnings("unchecked")
	public static java.util.List<ButtonWidget> buttons(java.util.List<?> buttons) {
		return (java.util.List<ButtonWidget>) buttons;
	}

	/** The button click sound. */
	public static void click(MinecraftClient client) {
		//? if >=1.9 {
		/*client.getSoundManager().play(PositionedSoundInstance.method_12521(net.minecraft.sound.Sounds.UI_BUTTON_CLICK, 1.0F));
		*///?} else {
		client.getSoundManager().play(PositionedSoundInstance.master(new net.minecraft.util.Identifier("gui.button.press"), 1.0F));
		//?}
	}

	public static void textFieldClicked(TextFieldWidget field, int mouseX, int mouseY, int button) {
		//? if >=1.12 {
		/*field.method_920(mouseX, mouseY, button);
		*///?} else {
		field.mouseClicked(mouseX, mouseY, button);
		//?}
	}

	public static void renderButton(ButtonWidget button, MinecraftClient client, int mouseX, int mouseY) {
		//? if >=1.12 {
		/*button.method_891(client, mouseX, mouseY, 0);
		*///?} else {
		button.render(client, mouseX, mouseY);
		//?}
	}

	/** Whether the player is using an item (eating, drinking, blocking with a sword, drawing a bow). */
	public static boolean usingItem(PlayerEntity player) {
		//? if >=1.9 {
		/*return player.method_13061();
		*///?} else {
		return player.isUsingItem();
		//?}
	}

	/** Ticks left of the current item use (0 when not using one). */
	public static int itemUseTicks(PlayerEntity player) {
		//? if >=1.9 {
		/*return player.method_13065();
		*///?} else {
		return player.getItemUseTicks();
		//?}
	}

	public static void swing(PlayerEntity player) {
		//? if >=1.9 {
		/*player.swingHand(net.minecraft.util.Hand.MAIN_HAND);
		*///?} else {
		player.swingHand();
		//?}
	}

	/** Whether a stack is nothing (null before 1.11, the empty stack from 1.11). */
	public static boolean empty(ItemStack stack) {
		//? if >=1.11 {
		/*return stack == null || stack.isEmpty();
		*///?} else {
		return stack == null;
		//?}
	}

	public static int count(ItemStack stack) {
		//? if >=1.11 {
		/*return stack.getCount();
		*///?} else {
		return stack.count;
		//?}
	}

	/** Armour slot {@code i} (0 boots to 3 helmet); maybe empty. */
	public static ItemStack armor(PlayerEntity player, int i) {
		//? if >=1.11 {
		/*return player.inventory.field_15083.get(i);
		*///?} else {
		return player.inventory.armor[i];
		//?}
	}

	/** An item as in the hotbar, with its count and durability bar left to the caller. */
	public static void renderItem(MinecraftClient client, ItemStack stack, int x, int y) {
		//? if >=1.9 {
		/*client.getItemRenderer().method_12461(stack, x, y);
		*///?} else if >=1.8 {
		client.getItemRenderer().renderInGuiWithOverrides(stack, x, y);
		//?} else {
		/*if (items == null) {
			items = new net.minecraft.client.render.item.ItemRenderer();
		}
		items.method_6920(client.textRenderer, client.getTextureManager(), stack, x, y);
		*///?}
	}

	//? if <1.8 {
	/*// 1.7.10 has no shared item renderer for the GUI: screens and the HUD each make their own.
	private static net.minecraft.client.render.item.ItemRenderer items;
	*///?}

	/** The scaled window (the GUI size). */
	public static net.minecraft.client.util.Window window(MinecraftClient client) {
		//? if <1.8.2 {
		/*return new net.minecraft.client.util.Window(client, client.width, client.height);
		*///?} else {
		return new net.minecraft.client.util.Window(client);
		//?}
	}

	public static TextFieldWidget textField(int id, net.minecraft.client.font.TextRenderer font, int x, int y, int w, int h) {
		//? if <1.8 {
		/*return new TextFieldWidget(font, x, y, w, h);
		*///?} else {
		return new TextFieldWidget(id, font, x, y, w, h);
		//?}
	}

	public static int fieldX(TextFieldWidget field) {
		//? if <1.8 {
		/*return ((com.swoopclient.mc.core.mixin.TextFieldWidgetAccessor) field).swoop$x();
		*///?} else {
		return field.x;
		//?}
	}

	public static int fieldY(TextFieldWidget field) {
		//? if <1.8 {
		/*return ((com.swoopclient.mc.core.mixin.TextFieldWidgetAccessor) field).swoop$y();
		*///?} else {
		return field.y;
		//?}
	}

	/** Moves a text field (the same object). */
	public static TextFieldWidget moveField(TextFieldWidget field, int x, int y) {
		//? if <1.8 {
		/*((com.swoopclient.mc.core.mixin.TextFieldWidgetAccessor) field).swoop$setX(x);
		((com.swoopclient.mc.core.mixin.TextFieldWidgetAccessor) field).swoop$setY(y);
		*///?} else {
		field.x = x;
		field.y = y;
		//?}
		return field;
	}

	/** Text with the game's shadow at a sub-pixel position (whole pixels on 1.7.10). */
	public static void textWithShadow(net.minecraft.client.font.TextRenderer font, String text, float x, float y, int color) {
		//? if <1.8 {
		/*font.method_956(text, Math.round(x), Math.round(y), color);
		*///?} else {
		font.drawWithShadow(text, x, y, color);
		//?}
	}

	/** The entity the camera follows (the player unless spectating). */
	public static net.minecraft.entity.Entity cameraEntity(MinecraftClient client) {
		//? if <1.8 {
		/*return client.field_6279;
		*///?} else {
		return client.getCameraEntity();
		//?}
	}

	public static net.minecraft.util.math.Box box(net.minecraft.entity.Entity entity) {
		//? if <1.8 {
		/*return entity.boundingBox;
		*///?} else {
		return entity.getBoundingBox();
		//?}
	}

	public static net.minecraft.util.math.Box newBox(double x1, double y1, double z1, double x2, double y2, double z2) {
		//? if <1.8 {
		/*return net.minecraft.util.math.Box.of(x1, y1, z1, x2, y2, z2);
		*///?} else {
		return new net.minecraft.util.math.Box(x1, y1, z1, x2, y2, z2);
		//?}
	}

	public static net.minecraft.util.math.Vec3d vec(double x, double y, double z) {
		//? if <1.8 {
		/*return net.minecraft.util.math.Vec3d.of(x, y, z);
		*///?} else {
		return new net.minecraft.util.math.Vec3d(x, y, z);
		//?}
	}

	/** Where the entity looks from (its eyes), between ticks. */
	public static net.minecraft.util.math.Vec3d eyes(net.minecraft.entity.Entity e, float tickDelta) {
		//? if <1.8 {
		/*double x = e.prevX + (e.x - e.prevX) * tickDelta;
		double y = e.prevY + (e.y - e.prevY) * tickDelta + e.getEyeHeight();
		double z = e.prevZ + (e.z - e.prevZ) * tickDelta;
		return vec(x, y, z);
		*///?} else {
		return e.getCameraPosVec(tickDelta);
		//?}
	}

	/** The unit vector the entity looks along, between ticks. */
	public static net.minecraft.util.math.Vec3d look(net.minecraft.entity.Entity e, float tickDelta) {
		//? if <1.8 {
		/*float pitch = e.prevPitch + (e.pitch - e.prevPitch) * tickDelta;
		float yaw = e.prevYaw + (e.yaw - e.prevYaw) * tickDelta;
		float cy = net.minecraft.util.math.MathHelper.cos(-yaw * 0.017453292F - (float) Math.PI);
		float sy = net.minecraft.util.math.MathHelper.sin(-yaw * 0.017453292F - (float) Math.PI);
		float cp = -net.minecraft.util.math.MathHelper.cos(-pitch * 0.017453292F);
		float sp = net.minecraft.util.math.MathHelper.sin(-pitch * 0.017453292F);
		return vec(sy * cp, sp, cy * cp);
		*///?} else {
		return e.getRotationVector(tickDelta);
		//?}
	}

	/** The frames drawn in the last second. */
	public static int fps() {
		//? if <1.8 {
		/*// 1.7.10 keeps the count private; its debug string starts with it ("60 fps, ...").
		String s = MinecraftClient.getInstance().fpsDebugString;
		int n = 0;
		for (int i = 0; i < s.length(); i++) {
			char ch = s.charAt(i);
			if (ch < '0' || ch > '9') {
				break;
			}
			n = n * 10 + (ch - '0');
		}
		return n;
		*///?} else {
		return MinecraftClient.getCurrentFps();
		//?}
	}

	/** The facing the entity looks towards on the compass (0 south, 1 west, 2 north, 3 east). */
	public static int horizontalFacing(net.minecraft.entity.Entity e) {
		return net.minecraft.util.math.MathHelper.floor(e.yaw * 4.0F / 360.0F + 0.5D) & 3;
	}

	/**
	 * Before joining a server with a ConnectScreen of Swoop's own. On Forge 1.7.10, FML's handshake
	 * waits on a latch that only FML's own join (the multiplayer screen's) sets up, so Swoop sets
	 * it up the same way. Nothing to do elsewhere.
	 */
	public static void prepareJoin() {
		//? if <1.8 {
		/*try {
			Class<?> fml = Class.forName("cpw.mods.fml.client.FMLClientHandler");
			Object handler = fml.getMethod("instance").invoke(null);
			java.lang.reflect.Field latch = fml.getDeclaredField("playClientBlock");
			latch.setAccessible(true);
			latch.set(handler, new java.util.concurrent.CountDownLatch(1));
		} catch (ClassNotFoundException e) {
			// Legacy Fabric
		} catch (ReflectiveOperationException e) {
			SwoopCore.LOGGER.warn("Couldn't prepare FML's join: {}", e.toString());
		}
		*///?}
	}

	/**
	 * The server hides positions from this player (the reducedDebugInfo game rule, from 1.8): then
	 * Swoop shows no coordinates, facing, biome or distances either, as vanilla's F3 doesn't.
	 */
	public static boolean positionHidden(MinecraftClient client) {
		//? if <1.8 {
		/*return false;
		*///?} else {
		return client.player != null && client.player.getReducedDebugInfo();
		//?}
	}
}
