package com.swoopclient.mc.gui;

import com.swoopclient.mc.platform.SwoopScreen;
import com.swoopclient.mc.platform.Mc;
import net.minecraft.client.Minecraft;
import net.minecraft.client.gui.screens.Screen;

import java.util.ArrayList;
import java.util.List;

/**
 * Swoop's screens: integer mouse positions, a list of {@link SwoopButton}s with click
 * dispatch, a parent to go back to, and the screen's opening entrance. Shared by every version.
 */
public abstract class BaseScreen extends SwoopScreen {
	protected final Minecraft client = Mc.client();
	protected final List<SwoopButton> buttons = new ArrayList<SwoopButton>();
	protected final Screen parent;

	protected BaseScreen(String title, Screen parent) {
		super(title);
		this.parent = parent;
	}

	/**
	 * Swoop theme: the animated backdrop on the title screen, a dim over the world in play.
	 * Classic theme: vanilla's own background, so resource packs restyle it.
	 */
	@Override
	protected void drawBackground() {
		if (!Theme.swoop()) {
			vanillaBackground();
		} else if (client.level == null) {
			Backdrop.render(width, height, (int) com.swoopclient.mc.platform.Mc.mouseX(), (int) com.swoopclient.mc.platform.Mc.mouseY());
		} else {
			Draw.rect(0, 0, width, height, 0x90000000);
		}
	}

	/** Draw the screen; call {@link #renderButtons} where the buttons belong (or let super do it). */
	protected void renderScreen(int mouseX, int mouseY, float delta) {
		renderButtons(mouseX, mouseY);
	}

	protected void renderButtons(int mouseX, int mouseY) {
		for (SwoopButton b : buttons) {
			b.render(mouseX, mouseY);
		}
	}

	protected void buttonClicked(SwoopButton button) {
	}

	protected void onClick(int mouseX, int mouseY, int button) {
		if (button != 0) {
			return;
		}
		for (SwoopButton b : new ArrayList<SwoopButton>(buttons)) {
			if (b.isMouseOver(mouseX, mouseY)) {
				buttonClicked(b);
				return;
			}
		}
	}

	protected boolean overButton(int mouseX, int mouseY) {
		for (SwoopButton b : buttons) {
			if (b.isMouseOver(mouseX, mouseY)) {
				return true;
			}
		}
		return false;
	}

	protected void onDrag(int mouseX, int mouseY, int button) {
	}

	protected void onRelease(int mouseX, int mouseY, int button) {
	}

	/** Mouse wheel: {@code dir} > 0 up, < 0 down. */
	protected void onScroll(int mouseX, int mouseY, double dir) {
	}

	/** A key press (GLFW key code). Return true if handled; Escape goes back by default. */
	protected boolean onKey(int key) {
		return false;
	}

	protected boolean onChar(int codepoint) {
		return false;
	}

	@Override
	protected final void draw(int mouseX, int mouseY, float partialTicks) {
		renderScreen(mouseX, mouseY, partialTicks);
	}

	@Override
	protected final boolean click(double x, double y, int button) {
		onClick((int) x, (int) y, button);
		return true;
	}

	@Override
	protected final boolean release(double x, double y, int button) {
		onRelease((int) x, (int) y, button);
		return true;
	}

	@Override
	protected final boolean drag(double x, double y, int button, double dx, double dy) {
		onDrag((int) x, (int) y, button);
		return true;
	}

	@Override
	protected final boolean scroll(double x, double y, double amount) {
		onScroll((int) x, (int) y, amount);
		return true;
	}

	@Override
	protected final boolean key(int key, int scancode, int modifiers) {
		return onKey(key);
	}

	@Override
	protected final boolean typed(int codepoint) {
		return onChar(codepoint);
	}

	@Override
	public void onClose() {
		ScreenTransition.markBack();
		Mc.setScreen(parent);
	}

	@Override
	public boolean isPauseScreen() {
		return false;
	}
}
