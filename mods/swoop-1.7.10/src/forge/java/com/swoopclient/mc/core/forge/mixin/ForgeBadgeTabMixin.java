package com.swoopclient.mc.core.forge.mixin;

import com.swoopclient.mc.social.Badges;
import net.minecraft.client.MinecraftClient;
import net.minecraft.client.class_482;
import net.minecraft.scoreboard.Team;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.Pseudo;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

/**
 * Forge 1.7.10 draws the tab list in GuiIngameForge.renderPlayerList, not in vanilla's HUD
 * render (where SocialTabMixin hooks it on Legacy Fabric). Its names are made inside the method
 * (ScorePlayerTeam.formatPlayerName), so they're made here first the same way, and the badged
 * ones are armed for the method's duration ({@link Badges}).
 */
@Pseudo
@Mixin(targets = "net.minecraftforge.client.GuiIngameForge", remap = false)
public abstract class ForgeBadgeTabMixin {
	@Inject(method = "renderPlayerList(II)V", at = @At("HEAD"), remap = false)
	private void swoop$tabStart(int width, int height, CallbackInfo ci) {
		Badges.tabStart();
		MinecraftClient client = MinecraftClient.getInstance();
		if (client.world == null || client.getNetworkHandler() == null) {
			return;
		}
		for (Object o : client.getNetworkHandler().field_7911) {
			String name = ((class_482) o).field_1679;
			Badges.tabNameByName(name, Team.decorateName(client.world.getScoreboard().getPlayerTeam(name), name));
		}
	}

	@Inject(method = "renderPlayerList(II)V", at = @At("RETURN"), remap = false)
	private void swoop$tabEnd(int width, int height, CallbackInfo ci) {
		Badges.tabEnd();
	}
}
