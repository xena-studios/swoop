package com.swoopclient.mc.platform;

import net.minecraft.client.gui.screens.Screen;
//? if >=26 {
import net.minecraft.client.gui.GuiGraphicsExtractor;
//?} else if <1.16 {
//?} else if <1.20 {
/*import com.mojang.blaze3d.vertex.PoseStack;
*///?} else {
/*import net.minecraft.client.gui.GuiGraphics;
*///?}
//? if >=1.21.9 {
import net.minecraft.client.input.CharacterEvent;
import net.minecraft.client.input.KeyEvent;
import net.minecraft.client.input.MouseButtonEvent;
//?}

/**
 * Base for Swoop's own screens. Screens draw with {@link Gfx} in {@link #draw} and handle
 * input in the plain methods below; this class adapts them to each version's Screen API
 * (render vs extractRenderState, and the input-event records added in 1.21.9).
 */
public abstract class SwoopScreen extends Screen {
	/** The left button is held on a Swoop screen (for pressed button looks). */
	private static boolean leftDown;

	public static boolean leftDown() {
		return leftDown;
	}

	protected SwoopScreen(String title) {
		//? if >=1.14 {
		super(Mc.text(title));
		//?} else {
		/*super(); // 1.13 screens have no title
		*///?}
	}

	/** Draw the screen. Mouse position in GUI pixels. */
	protected abstract void draw(int mouseX, int mouseY, float partialTicks);

	//? if >=26 {
	private GuiGraphicsExtractor current;
	//?} else if <1.16 {
	/*private Object current;
	*///?} else if <1.20 {
	/*private PoseStack current;
	*///?} else {
	/*private GuiGraphics current;
	*///?}

	/** Behind the screen. By default a dim over the world, or solid dark on the title screen. */
	protected void drawBackground() {
		Gfx.fill(0, 0, width, height, Mc.client().level != null ? 0x90000000 : 0xFF121212);
	}

	/** Vanilla's own background for this screen: the panorama or dirt, or the blurred world. */
	protected void vanillaBackground() {
		if (current == null) {
			return;
		}
		//? if >=26.4 {
		super.extractBackground(current);
		//?} else if >=26 {
		/*super.extractBackground(current, (int) Mc.mouseX(), (int) Mc.mouseY(), 0);
		*///?} else if >=1.20.2 {
		/*super.renderBackground(current, (int) Mc.mouseX(), (int) Mc.mouseY(), 0);
		*///?} else if <1.16 {
		/*renderBackground();
		*///?} else {
		/*renderBackground(current);
		*///?}
	}

	protected boolean click(double x, double y, int button) {
		return false;
	}

	protected boolean release(double x, double y, int button) {
		return false;
	}

	protected boolean drag(double x, double y, int button, double dx, double dy) {
		return false;
	}

	protected boolean scroll(double x, double y, double amount) {
		return false;
	}

	/** A key press (GLFW key code). Return true if handled. */
	protected boolean key(int key, int scancode, int modifiers) {
		return false;
	}

	/** A typed character (Unicode code point). */
	protected boolean typed(int codepoint) {
		return false;
	}

	//? if >=26.4 {
	@Override
	public void extractBackground(GuiGraphicsExtractor g) {
		current = g;
		Gfx.begin(g);
		drawBackground();
		Gfx.end();
		current = null;
	}

	@Override
	public void extractRenderState(GuiGraphicsExtractor g) {
		Gfx.begin(g);
		draw(g.mouseX(), g.mouseY(), g.partialTicks());
		Gfx.end();
		super.extractRenderState(g);
	}
	//?} else if >=26 {
	/*@Override
	public void extractBackground(GuiGraphicsExtractor g, int mouseX, int mouseY, float partialTicks) {
		current = g;
		Gfx.begin(g);
		drawBackground();
		Gfx.end();
		current = null;
	}

	@Override
	public void extractRenderState(GuiGraphicsExtractor g, int mouseX, int mouseY, float partialTicks) {
		Gfx.begin(g);
		draw(mouseX, mouseY, partialTicks);
		Gfx.end();
		super.extractRenderState(g, mouseX, mouseY, partialTicks);
	}
	*///?} else if >=1.20.2 {
	/*@Override
	public void renderBackground(GuiGraphics g, int mouseX, int mouseY, float partialTicks) {
		//? if <1.21.6 {
		/^if (backgroundDone) {
			return; // drawn before the screen (Screen.render draws it again first)
		}
		^///?}
		current = g;
		Gfx.begin(g);
		drawBackground();
		Gfx.end();
		current = null;
	}

	//? if <1.21.6 {
	/^/^* Before 1.21.6 Screen.render draws the background itself, after Swoop's draw: do it first. ^/
	private boolean backgroundDone;
	^///?}

	@Override
	public void render(GuiGraphics g, int mouseX, int mouseY, float partialTicks) {
		//? if <1.21.6 {
		/^renderBackground(g, mouseX, mouseY, partialTicks);
		backgroundDone = true;
		try {
			Gfx.begin(g);
			draw(mouseX, mouseY, partialTicks);
			Gfx.end();
			super.render(g, mouseX, mouseY, partialTicks);
		} finally {
			backgroundDone = false;
		}
		^///?} else {
		Gfx.begin(g);
		draw(mouseX, mouseY, partialTicks);
		Gfx.end();
		super.render(g, mouseX, mouseY, partialTicks);
		//?}
	}
	*///?} else if <1.16 {
	/*@Override
	public void render(int mouseX, int mouseY, float partialTicks) {
		current = Gfx.GL;
		Gfx.begin(Gfx.GL);
		drawBackground();
		draw(mouseX, mouseY, partialTicks);
		Gfx.end();
		super.render(mouseX, mouseY, partialTicks);
	}
	*///?} else if <1.20 {
	/*@Override
	public void render(PoseStack g, int mouseX, int mouseY, float partialTicks) {
		current = g;
		Gfx.begin(g);
		drawBackground();
		draw(mouseX, mouseY, partialTicks);
		Gfx.end();
		super.render(g, mouseX, mouseY, partialTicks);
	}
	*///?} else {
	/*@Override
	public void render(GuiGraphics g, int mouseX, int mouseY, float partialTicks) {
		current = g;
		Gfx.begin(g);
		drawBackground();
		draw(mouseX, mouseY, partialTicks);
		Gfx.end();
		super.render(g, mouseX, mouseY, partialTicks);
	}
	*///?}

	//? if >=1.21.9 {
	@Override
	public boolean mouseClicked(MouseButtonEvent e, boolean doubleClick) {
		leftDown |= e.button() == 0;
		return click(e.x(), e.y(), e.button()) || super.mouseClicked(e, doubleClick);
	}

	@Override
	public boolean mouseReleased(MouseButtonEvent e) {
		leftDown &= e.button() != 0;
		return release(e.x(), e.y(), e.button()) || super.mouseReleased(e);
	}

	@Override
	public boolean mouseDragged(MouseButtonEvent e, double dx, double dy) {
		return drag(e.x(), e.y(), e.button(), dx, dy) || super.mouseDragged(e, dx, dy);
	}

	@Override
	public boolean mouseScrolled(double x, double y, double h, double v) {
		return scroll(x, y, v) || super.mouseScrolled(x, y, h, v);
	}

	@Override
	public boolean keyPressed(KeyEvent e) {
		return key(e.key(), 0, e.modifiers()) || super.keyPressed(e);
	}

	@Override
	public boolean charTyped(CharacterEvent e) {
		return typed(e.codepoint()) || super.charTyped(e);
	}
	//?} else {
	/*@Override
	public boolean mouseClicked(double x, double y, int button) {
		leftDown |= button == 0;
		return click(x, y, button) || super.mouseClicked(x, y, button);
	}

	@Override
	public boolean mouseReleased(double x, double y, int button) {
		leftDown &= button != 0;
		return release(x, y, button) || super.mouseReleased(x, y, button);
	}

	@Override
	public boolean mouseDragged(double x, double y, int button, double dx, double dy) {
		return drag(x, y, button, dx, dy) || super.mouseDragged(x, y, button, dx, dy);
	}

	//? if >=1.20.2 {
	@Override
	public boolean mouseScrolled(double x, double y, double h, double v) {
		return scroll(x, y, v) || super.mouseScrolled(x, y, h, v);
	}
	//?} else if >=1.14 {
	/^@Override
	public boolean mouseScrolled(double x, double y, double amount) {
		return scroll(x, y, amount) || super.mouseScrolled(x, y, amount);
	}
	^///?} else {
	/^@Override
	public boolean mouseScrolled(double amount) {
		return scroll(Mc.mouseX(), Mc.mouseY(), amount) || super.mouseScrolled(amount);
	}
	^///?}

	@Override
	public boolean keyPressed(int key, int scancode, int modifiers) {
		return key(key, scancode, modifiers) || super.keyPressed(key, scancode, modifiers);
	}

	@Override
	public boolean charTyped(char chr, int modifiers) {
		return typed(chr) || super.charTyped(chr, modifiers);
	}
	*///?}

	/** Close back to {@code parent}. */
	protected void closeTo(Screen parent) {
		Mc.setScreen(parent);
	}
}
