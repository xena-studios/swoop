package com.swoopclient.mc.core.mixin;

import org.spongepowered.asm.mixin.Mixin;
//? if >=1.21.6 {
import net.minecraft.client.gui.components.toasts.Toast;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Redirect;
//?}

/**
 * 26.x: every toast sits at the top of the slots the toast list gave it. The game's default
 * {@code Toast.yPos} multiplies the slot index by the toast's own height, so a taller toast (a
 * vanilla notice with several lines, a Swoop notice) further down the stack lands below its
 * slots: over the next toast, or past the bottom of a small window. Toasts that place
 * themselves (they override yPos, like the music toast) are left alone. (1.20.1 places toasts
 * by slot already: nothing to do.)
 */
//? if >=1.21.6 {
@Mixin(targets = "net.minecraft.client.gui.components.toasts.ToastManager$ToastInstance")
//?} else {
/*@Mixin(net.minecraft.client.Minecraft.class)
*///?}
public abstract class ToastSlotMixin {
	//? if >=1.21.6 {
	private static final ClassValue<Boolean> SWOOP_DEFAULT_Y = new ClassValue<Boolean>() {
		@Override
		protected Boolean computeValue(Class<?> type) {
			try {
				return type.getMethod("yPos", int.class).getDeclaringClass() == Toast.class;
			} catch (NoSuchMethodException e) {
				return false;
			}
		}
	};

	//? if >=26 {
	@Redirect(method = "extractRenderState", at = @At(value = "INVOKE", target = "Lnet/minecraft/client/gui/components/toasts/Toast;yPos(I)F"))
	//?} else {
	/*@Redirect(method = "render", at = @At(value = "INVOKE", target = "Lnet/minecraft/client/gui/components/toasts/Toast;yPos(I)F"))
	*///?}
	private float swoop$slotTop(Toast toast, int firstSlotIndex) {
		return SWOOP_DEFAULT_Y.get(toast.getClass()) ? firstSlotIndex * (float) Toast.SLOT_HEIGHT : toast.yPos(firstSlotIndex);
	}
	//?}
}
