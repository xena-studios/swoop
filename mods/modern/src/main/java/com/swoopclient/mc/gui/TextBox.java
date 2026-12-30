package com.swoopclient.mc.gui;

import com.swoopclient.common.Brand;
import com.swoopclient.mc.platform.Keys;

/** A single-line text box drawn with Swoop's primitives (no vanilla widget, same on every version). */
public final class TextBox {
	public int x;
	public int y;
	public int width;
	public int height;
	private final int maxLength;
	private String text = "";
	private boolean focused = true;
	private int color = Brand.TEXT;
	private final long born = System.nanoTime();

	public TextBox(int x, int y, int width, int height, int maxLength) {
		this.x = x;
		this.y = y;
		this.width = width;
		this.height = height;
		this.maxLength = maxLength;
	}

	public String getText() {
		return text;
	}

	public void setText(String s) {
		text = s == null ? "" : s.length() > maxLength ? s.substring(0, maxLength) : s;
	}

	public boolean isFocused() {
		return focused;
	}

	public void setFocused(boolean f) {
		focused = f;
	}

	public void setColor(int argb) {
		color = argb;
	}

	/** Draws the text and caret (no border: the caller draws the field). */
	public void render() {
		String shown = text;
		int max = width - 6;
		while (UiText.width(shown) > max && shown.length() > 0) {
			shown = shown.substring(1);
		}
		UiText.text(shown, x, y + (height - 8) / 2f, color, false);
		boolean blink = ((System.nanoTime() - born) / 500_000_000L) % 2 == 0;
		if (focused && blink) {
			Draw.rect(x + UiText.width(shown) + 1, y + (height - 9) / 2, 1, 9, color);
		}
	}

	/** True if the text changed. */
	public boolean keyPressed(int key) {
		if (!focused) {
			return false;
		}
		if ((key == Keys.BACKSPACE || key == Keys.DELETE) && !text.isEmpty()) {
			text = text.substring(0, text.length() - 1);
			return true;
		}
		return false;
	}

	/** True if the text changed. */
	public boolean charTyped(int codepoint) {
		if (!focused || codepoint < 32 || codepoint == 127 || text.length() >= maxLength) {
			return false;
		}
		text += new String(Character.toChars(codepoint));
		return true;
	}
}
