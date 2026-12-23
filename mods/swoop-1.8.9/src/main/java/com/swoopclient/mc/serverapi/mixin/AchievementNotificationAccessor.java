package com.swoopclient.mc.serverapi.mixin;

import net.minecraft.client.gui.AchievementNotification;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.gen.Accessor;

/** Lets toasts stay clear of vanilla's top-right achievement popup. */
@Mixin(AchievementNotification.class)
public interface AchievementNotificationAccessor {
	@Accessor("time")
	long swoop$time();

	@Accessor("permanent")
	boolean swoop$permanent();
}
