package com.swoopclient.mc.debug;

//? if >=26.4 {
import com.swoopclient.mc.platform.Gfx;
import com.mojang.datafixers.util.Pair;
import net.minecraft.client.gui.GuiGraphicsExtractor;
import net.minecraft.client.gui.components.debug.DebugColumn;
import net.minecraft.client.gui.components.debug.DebugGroup;
import net.minecraft.client.gui.components.debug.DebugGroupContents;
import net.minecraft.client.renderer.Rect2i;
import net.minecraft.network.chat.Component;

import java.util.ArrayList;
import java.util.IdentityHashMap;
import java.util.List;
import java.util.Map;
//?}

/**
 * F3's groups as they were drawn, handed to the game again until what a group says, its place or
 * its colours change (with {@link KeptDebugLines}, most of them for many frames).
 */
public final class KeptDebugGroups {
	//? if >=26.4 {
	private static final class Kept {
		List<String> lines;
		List<Pair<String, Component>> facts;
		int top;
		int width;
		int look;
		Rect2i rect;
		Gfx.DebugGroupPicture picture;
	}

	private static final Map<DebugGroup, Kept> LEFT = new IdentityHashMap<>();
	private static final Map<DebugGroup, Kept> RIGHT = new IdentityHashMap<>();

	/** Draws the group as it was last time and returns the space it takes, or null when it has to be drawn anew. */
	public static Rect2i draw(DebugGroupContents c, GuiGraphicsExtractor g, int top, DebugColumn.Side side, int width) {
		if (Gfx.devPlain || !c.customRenderers().isEmpty()) {
			return null; // draws something of its own
		}
		Kept k = side(side).get(c.group());
		if (k != null && k.top == top && k.width == width && k.look == look() && k.picture.fits(g)
				&& k.lines.equals(c.lines()) && k.facts.equals(c.facts())) {
			k.picture.draw(g);
			return k.rect;
		}
		Gfx.beginDebugGroup(g);
		return null;
	}

	/** The group has been drawn anew. */
	public static void drawn(DebugGroupContents c, GuiGraphicsExtractor g, int top, DebugColumn.Side side, int width, Rect2i rect) {
		Gfx.DebugGroupPicture picture = Gfx.endDebugGroup(g);
		Map<DebugGroup, Kept> kept = side(side);
		if (picture == null) {
			kept.remove(c.group());
			return;
		}
		if (kept.size() > 64) {
			kept.clear();
		}
		Kept k = new Kept();
		k.lines = new ArrayList<>(c.lines());
		k.facts = new ArrayList<>(c.facts());
		k.top = top;
		k.width = width;
		k.look = look();
		k.rect = rect;
		k.picture = picture;
		kept.put(c.group(), k);
	}

	/** Forgets everything (F3 closed). */
	public static void clear() {
		LEFT.clear();
		RIGHT.clear();
	}

	private static Map<DebugGroup, Kept> side(DebugColumn.Side side) {
		return side == DebugColumn.Side.LEFT ? LEFT : RIGHT;
	}

	private static int look() {
		int h = BetterF3.titleBackground(0);
		h = h * 31 + BetterF3.body(0);
		h = h * 31 + BetterF3.title(0);
		h = h * 31 + BetterF3.name(0);
		return h * 31 + BetterF3.value(0);
	}
	//?}

	private KeptDebugGroups() {
	}
}
