package com.swoopclient.mc.mixin;

import com.swoopclient.mc.gui.SwoopSettingsScreen;
import com.swoopclient.mc.gui.Theme;
import com.swoopclient.mc.menus.MenuBackgrounds;
import com.swoopclient.mc.menus.MenuButton;
import com.swoopclient.mc.menus.MenuView;
import com.swoopclient.mc.menus.PauseMenus;
import com.swoopclient.mc.menus.Shortcuts;
import com.swoopclient.common.motion.Motion;
import net.minecraft.client.gui.screen.GameMenuScreen;
import net.minecraft.client.gui.screen.Screen;
import net.minecraft.client.gui.widget.ButtonWidget;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.Unique;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

/**
 * An "Swoop" button in the pause menu, in the row vanilla leaves empty. In the Swoop theme the
 * whole menu is then laid out and drawn by the player's pause-menu layout (Swoop > Menus).
 */
@Mixin(GameMenuScreen.class)
public abstract class GameMenuScreenMixin extends Screen {
	private static final int SWOOP_BUTTON = PauseMenus.SWOOP_BUTTON;

	@Unique
	private MenuView swoop$view;
	@Unique
	private long swoop$opened;
	@Unique
	private int swoop$mx = -1;
	@Unique
	private int swoop$my = -1;

	@Inject(method = "init", at = @At("TAIL"))
	private void swoop$addButton(CallbackInfo ci) {
		buttons.add(Theme.button(SWOOP_BUTTON, width / 2 - 100, height / 4 + 72 - 16, 200, "Swoop", false));
		swoop$view = null;
		if (Theme.swoop()) {
			if (swoop$opened == 0) {
				// First init of this menu: the window still shows the world. Keep a copy for the
				// title screen's "World" background.
				MenuBackgrounds.captureWorld(client);
				swoop$opened = Motion.reduced() ? 1 : Motion.nanos();
			}
			swoop$view = PauseMenus.install(client, buttons, width, height);
		}
	}

	@Inject(method = "render", at = @At("HEAD"), cancellable = true)
	private void swoop$render(int mouseX, int mouseY, float delta, CallbackInfo ci) {
		MenuView view = swoop$view;
		if (view == null) {
			return;
		}
		if (mouseX != swoop$mx || mouseY != swoop$my) {
			if (swoop$mx != -1) {
				view.pointerMoved();
			}
			swoop$mx = mouseX;
			swoop$my = mouseY;
		}
		float shown = swoop$opened <= 1 ? 1 : Motion.progress(swoop$opened, 0, Motion.MEDIUM);
		view.background(this, width, height, mouseX, mouseY);
		view.panel(width, height, shown, 8);
		view.logo(shown, shown);
		view.cards(client, this, mouseX, mouseY, shown);
		for (ButtonWidget b : com.swoopclient.mc.core.Mc.buttons(buttons)) {
			com.swoopclient.mc.core.Mc.renderButton(b, client, mouseX, mouseY);
		}
		view.tileLabels(textRenderer);
		ci.cancel();
	}

	@Inject(method = "buttonClicked", at = @At("HEAD"), cancellable = true)
	private void swoop$click(ButtonWidget button, CallbackInfo ci) {
		if (button.id == SWOOP_BUTTON) {
			client.setScreen(new SwoopSettingsScreen(this));
			ci.cancel();
		} else if (button instanceof MenuButton && ((MenuButton) button).item.isShortcut()) {
			Shortcuts.run(client, this, ((MenuButton) button).item);
			ci.cancel();
		}
	}

	@Override
	protected void mouseClicked(int mouseX, int mouseY, int button) {
		if (swoop$view != null && button == 0 && swoop$view.click(mouseX, mouseY)) {
			return;
		}
		super.mouseClicked(mouseX, mouseY, button);
	}

	@Override
	protected void keyPressed(char character, int code) {
		if (swoop$view != null) {
			MenuButton press = swoop$view.key(code);
			if (press != null) {
				press.playDownSound(client.getSoundManager());
				buttonClicked(press);
				return;
			}
		}
		super.keyPressed(character, code);
	}
}
