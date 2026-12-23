package com.swoopclient.mc.platform;

import net.minecraft.client.gui.components.AbstractWidget;
import net.minecraft.network.chat.Component;
//? if >=1.14 {
import net.minecraft.client.gui.components.AbstractButton;
import net.minecraft.client.gui.components.Button;
//?}

/**
 * Vanilla widgets (buttons on the title and pause screens) across versions: before 1.19.3 a
 * widget's position is a public field and buttons are made with a constructor; before 1.16
 * their labels are plain strings, so a label's translation key isn't kept.
 */
public final class Widgets {
	private Widgets() {
	}

	public static int x(AbstractWidget w) {
		//? if >=1.19.3 {
		return w.getX();
		//?} else {
		/*return w.x;
		*///?}
	}

	public static int y(AbstractWidget w) {
		//? if >=1.19.3 {
		return w.getY();
		//?} else {
		/*return w.y;
		*///?}
	}

	public static void setX(AbstractWidget w, int x) {
		//? if >=1.19.3 {
		w.setX(x);
		//?} else {
		/*w.x = x;
		*///?}
	}

	public static void setY(AbstractWidget w, int y) {
		//? if >=1.19.3 {
		w.setY(y);
		//?} else {
		/*w.y = y;
		*///?}
	}

	/** The pointer is over the widget (not merely focused). */
	public static boolean hovered(AbstractWidget w) {
		//? if >=1.19.4 {
		return w.isHovered();
		//?} else if <1.16 {
		/*return w.isHovered(); // hovered or focused before 1.16 (and no getHeight())
		*///?} else {
		/*double mx = Mc.mouseX();
		double my = Mc.mouseY();
		return w.visible && mx >= x(w) && my >= y(w) && mx < x(w) + w.getWidth() && my < y(w) + w.getHeight();
		*///?}
	}

	/** The label as shown. */
	public static String label(AbstractWidget w) {
		//? if >=1.16 {
		Component m = w.getMessage();
		return m == null ? "" : m.getString();
		//?} else {
		/*//? if >=1.14 {
		String m = w.getMessage();
		//?} else {
		/^String m = w.message;
		^///?}
		return m == null ? "" : m;
		*///?}
	}

	/**
	 * The label's translation key ("menu.options"), or null. Before 1.16 labels are plain
	 * strings: the key is found by comparing with the translations of {@code known}.
	 */
	public static String key(AbstractWidget w, String... known) {
		//? if >=1.19 {
		Component m = w.getMessage();
		return m != null && m.getContents() instanceof net.minecraft.network.chat.contents.TranslatableContents
				? ((net.minecraft.network.chat.contents.TranslatableContents) m.getContents()).getKey() : null;
		//?} else if >=1.16 {
		/*Component m = w.getMessage();
		return m instanceof net.minecraft.network.chat.TranslatableComponent ? ((net.minecraft.network.chat.TranslatableComponent) m).getKey() : null;
		*///?} else {
		/*//? if >=1.14 {
		String m = w.getMessage();
		//?} else {
		/^String m = w.message;
		^///?}
		if (m == null) {
			return null;
		}
		for (String k : known) {
			if (m.equals(net.minecraft.client.resources.language.I18n.get(k))) {
				return k;
			}
		}
		return null;
		*///?}
	}

	/**
	 * A screen's widgets. 1.19.3 puts the pause menu's buttons in a grid widget (from 1.19.4 a
	 * layout adds them to the screen itself): the grid's own widgets are listed in its place.
	 */
	public static java.util.List<net.minecraft.client.gui.components.events.GuiEventListener> children(net.minecraft.client.gui.screens.Screen screen) {
		java.util.List<net.minecraft.client.gui.components.events.GuiEventListener> out = new java.util.ArrayList<net.minecraft.client.gui.components.events.GuiEventListener>();
		for (net.minecraft.client.gui.components.events.GuiEventListener l : screen.children()) {
			//? if >=1.19.3 <1.19.4 {
			/*if (l instanceof net.minecraft.client.gui.components.AbstractContainerWidget) {
				out.addAll(((net.minecraft.client.gui.components.AbstractContainerWidget) l).children());
				continue;
			}
			*///?}
			out.add(l);
		}
		return out;
	}

	/** A vanilla button. */
	public static AbstractWidget button(String label, int x, int y, int w, int h, Runnable onPress) {
		//? if >=1.19.3 {
		return Button.builder(Mc.text(label), b -> onPress.run()).bounds(x, y, w, h).build();
		//?} else if >=1.16 {
		/*return new Button(x, y, w, h, Mc.text(label), b -> onPress.run());
		*///?} else if >=1.14 {
		/*return new Button(x, y, w, h, label, b -> onPress.run());
		*///?} else {
		/*// 1.13: every widget is a button (no Button class); clicks come through onPress.
		return new AbstractWidget(0, x, y, w, h, label) {
			@Override
			public void onPress(double mouseX, double mouseY) {
				onPress.run();
			}
		};
		*///?}
	}

	/** Focused from the keyboard (1.20.2+: only after keyboard input). 1.13 widgets have no focus. */
	public static boolean focused(AbstractWidget w) {
		//? if >=1.20.2 {
		return w.isFocused() && Mc.client().getLastInputType().isKeyboard();
		//?} else if >=1.14 {
		/*return w.isFocused();
		*///?} else {
		/*return false;
		*///?}
	}

	/** A vanilla checkbox (none before 1.14). */
	public static boolean checkbox(AbstractWidget w) {
		//? if >=1.14 {
		return w instanceof net.minecraft.client.gui.components.Checkbox;
		//?} else {
		/*return false;
		*///?}
	}

	/** A clickable button (not a slider or other widget). 1.13 has no button class of its own. */
	public static boolean isButton(AbstractWidget w) {
		//? if >=1.14 {
		return w instanceof AbstractButton;
		//?} else {
		/*return !(w instanceof net.minecraft.client.gui.components.AbstractSliderButton);
		*///?}
	}

	//? if >=1.18.2 && <1.19 {
	/*private static boolean plainTextKnown = true;
	*///?}

	/** A text-only button (the title screen's copyright line), which Swoop leaves alone. */
	public static boolean plainText(AbstractWidget w) {
		//? if >=1.18.2 && <1.19 {
		/*// The 1.18.2 jar also runs on 1.18 and 1.18.1, which have no such widget (the line is drawn text).
		if (!plainTextKnown) {
			return false;
		}
		try {
			return w instanceof net.minecraft.client.gui.components.PlainTextButton;
		} catch (LinkageError e) {
			plainTextKnown = false;
			return false;
		}
		*///?} else if >=1.18 {
		return w instanceof net.minecraft.client.gui.components.PlainTextButton;
		//?} else {
		/*return false;
		*///?}
	}

	/** A text label widget (a screen's title), hidden when Swoop draws its logo. */
	public static boolean title(AbstractWidget w) {
		//? if >=1.19.4 {
		return w instanceof net.minecraft.client.gui.components.StringWidget;
		//?} else if >=1.19.3 {
		/*return w instanceof net.minecraft.client.gui.components.CenteredStringWidget;
		*///?} else {
		/*return false;
		*///?}
	}
}
