package com.swoopclient.mc.social.mixin;

import com.swoopclient.mc.social.Badges;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;
//? if <1.8 {
/*import net.minecraft.client.gui.hud.InGameHud;
import net.minecraft.scoreboard.AbstractTeam;
import net.minecraft.scoreboard.Team;
import org.spongepowered.asm.mixin.injection.Redirect;
*///?} else {
import net.minecraft.client.gui.hud.PlayerListHud;
import net.minecraft.client.network.PlayerListEntry;
import net.minecraft.scoreboard.Scoreboard;
import net.minecraft.scoreboard.ScoreboardObjective;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfoReturnable;
//?}

/**
 * The tab list: while it's drawn, Swoop players' names get the Swoop badge ({@link Badges}).
 * From 1.8 the list has its own class and knows each entry's UUID. On 1.7.10 it's drawn inside the
 * HUD's render with names only (Forge 1.7.10 draws its own: ForgeBadgeTabMixin).
 */
//? if <1.8 {
/*@Mixin(InGameHud.class)
*///?} else {
@Mixin(PlayerListHud.class)
//?}
public abstract class SocialTabMixin {
	//? if <1.8 {
	/*@Inject(method = "render(FZII)V", at = @At("HEAD"))
	private void swoop$tabStart(float tickDelta, boolean screen, int mouseX, int mouseY, CallbackInfo ci) {
		Badges.tabStart();
	}

	@Inject(method = "render(FZII)V", at = @At("RETURN"))
	private void swoop$tabEnd(float tickDelta, boolean screen, int mouseX, int mouseY, CallbackInfo ci) {
		Badges.tabEnd();
	}

	@Redirect(method = "render(FZII)V", at = @At(value = "INVOKE",
			target = "Lnet/minecraft/scoreboard/Team;decorateName(Lnet/minecraft/scoreboard/AbstractTeam;Ljava/lang/String;)Ljava/lang/String;"))
	private String swoop$tabName(AbstractTeam team, String name) {
		String text = Team.decorateName(team, name);
		Badges.tabNameByName(name, text);
		return text;
	}
	*///?} else {
	@Inject(method = "render", at = @At("HEAD"))
	private void swoop$tabStart(int width, Scoreboard scoreboard, ScoreboardObjective objective, CallbackInfo ci) {
		Badges.tabStart();
	}

	@Inject(method = "render", at = @At("RETURN"))
	private void swoop$tabEnd(int width, Scoreboard scoreboard, ScoreboardObjective objective, CallbackInfo ci) {
		Badges.tabEnd();
	}

	@Inject(method = "getPlayerName", at = @At("RETURN"))
	private void swoop$tabName(PlayerListEntry entry, CallbackInfoReturnable<String> cir) {
		if (entry.getProfile() != null && entry.getProfile().getId() != null) {
			Badges.tabName(entry.getProfile().getId().toString(), cir.getReturnValue());
		}
	}
	//?}
}
