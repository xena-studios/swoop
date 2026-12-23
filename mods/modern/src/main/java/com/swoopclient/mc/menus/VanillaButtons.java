package com.swoopclient.mc.menus;

import com.swoopclient.mc.gui.Theme;
import com.swoopclient.mc.gui.UiStyle;
import com.swoopclient.mc.hud.Clicks;
import com.swoopclient.mc.mixin.SliderAccessor;
import com.swoopclient.mc.mixin.WidgetAccessor;
import com.swoopclient.mc.platform.Widgets;
import net.minecraft.client.gui.components.AbstractSliderButton;
import net.minecraft.client.gui.components.AbstractWidget;
import net.minecraft.client.gui.components.ImageButton;
import net.minecraft.client.gui.components.LockIconButton;

/**
 * In the Swoop and Pixel styles, Minecraft's own text buttons and sliders (Options, Controls,
 * Multiplayer and the rest) are painted through {@link UiStyle}, as on 1.8.9, so vanilla screens
 * don't clash with Swoop's. Only vanilla's own widgets with a label: icon buttons, checkboxes
 * and every other mod's widgets draw themselves. The Minecraft style leaves them all alone.
 */
public final class VanillaButtons {
	private VanillaButtons() {
	}

	/** Paint {@code w} if it's one of vanilla's text buttons. True when painted (skip vanilla's). */
	public static boolean button(AbstractWidget w) {
		if (!Theme.swoop() || !Widgets.isButton(w) || !vanillaText(w)
				|| Widgets.checkbox(w) || w instanceof ImageButton || w instanceof LockIconButton) {
			return false;
		}
		boolean hovered = w.active && Widgets.hovered(w);
		boolean pressed = hovered && Clicks.down(0);
		UiStyle.button(Widgets.x(w), Widgets.y(w), w.getWidth(), height(w), Widgets.label(w), false, w.active,
				hovered || focused(w) ? 1 : 0, pressed ? UiStyle.DEPTH : 0);
		return true;
	}

	/** Paint {@code w} if it's one of vanilla's sliders. True when painted. */
	public static boolean slider(AbstractWidget w) {
		if (!Theme.swoop() || !(w instanceof AbstractSliderButton) || !vanillaText(w)) {
			return false;
		}
		boolean hovered = w.active && (Widgets.hovered(w) || focused(w));
		UiStyle.slider(Widgets.x(w), Widgets.y(w), w.getWidth(), height(w), (float) ((SliderAccessor) w).swoop$value(),
				Widgets.label(w), w.active, hovered);
		return true;
	}

	/** Vanilla's own class (not another mod's), button-sized, with a label to show. */
	private static boolean vanillaText(AbstractWidget w) {
		return w.getClass().getName().startsWith("net.minecraft.") && w.getWidth() > 24 && height(w) >= 14
				&& !Widgets.plainText(w) && !Widgets.label(w).isEmpty();
	}

	private static int height(AbstractWidget w) {
		//? if >=1.16 {
		return w.getHeight();
		//?} else {
		/*return ((WidgetAccessor) w).swoop$height();
		*///?}
	}

	private static boolean focused(AbstractWidget w) {
		return Widgets.focused(w);
	}
}
