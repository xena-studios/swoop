package com.swoopclient.mc.debug;

//? if >=26.4 {
import com.swoopclient.mc.mixin.DebugCollectorAccessor;
import net.minecraft.client.gui.components.debug.DebugGroup;
import net.minecraft.client.gui.components.debug.DebugGroupContents;
import net.minecraft.client.gui.components.debug.DebugScreenDisplayer;
import net.minecraft.world.level.Level;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;
//?}

/**
 * What F3's entries wrote last, for one game tick. Vanilla has every entry write its lines again
 * for every frame, and nobody reads numbers a few hundred times a second. The entries always
 * write into vanilla's own collector (mods add interfaces to it and cast to them); what's kept is
 * a copy of the collector's content once they're done.
 */
public final class KeptDebugLines {
	//? if >=26.4 {
	private static final long KEEP_NANOS = 50_000_000L;

	/** The collector of the frame being built, and whether it was filled from what's kept. */
	private static DebugScreenDisplayer collector;
	private static boolean reused;

	private static boolean kept;
	private static long since;
	private static Level level;
	private static List<String> left;
	private static List<String> right;
	private static final List<DebugGroupContents> GROUPS = new ArrayList<>();

	/** Before an entry writes into {@code out}: false when its lines are already there. */
	public static boolean wants(DebugScreenDisplayer out, Level current) {
		if (out == collector) {
			return !reused;
		}
		collector = out;
		reused = kept && current == level && System.nanoTime() - since < KEEP_NANOS && out instanceof DebugCollectorAccessor;
		if (reused) {
			DebugCollectorAccessor to = (DebugCollectorAccessor) out;
			to.swoop$left().lines().addAll(left);
			to.swoop$right().lines().addAll(right);
			Map<DebugGroup, DebugGroupContents> groups = to.swoop$groups();
			for (DebugGroupContents g : GROUPS) {
				groups.put(g.group(), copy(g)); // vanilla adds its help lines to these
			}
		} else {
			level = current;
		}
		return !reused;
	}

	/** Every entry has written its lines. */
	public static void done() {
		DebugScreenDisplayer from = collector;
		collector = null;
		if (reused || !(from instanceof DebugCollectorAccessor)) {
			return;
		}
		DebugCollectorAccessor c = (DebugCollectorAccessor) from;
		left = new ArrayList<>(c.swoop$left().lines());
		right = new ArrayList<>(c.swoop$right().lines());
		GROUPS.clear();
		kept = true;
		for (DebugGroupContents g : c.swoop$groups().values()) {
			kept &= g.customRenderers().isEmpty(); // draws something itself: ask it every frame
			GROUPS.add(copy(g));
		}
		since = System.nanoTime();
	}

	/** Forgets everything (F3 closed, other entries on): keeps no world alive. */
	public static void clear() {
		collector = null;
		kept = false;
		level = null;
		GROUPS.clear();
	}

	private static DebugGroupContents copy(DebugGroupContents g) {
		return new DebugGroupContents(g.group(), new ArrayList<>(g.lines()), new ArrayList<>(g.facts()), new ArrayList<>(g.customRenderers()));
	}
	//?}

	private KeptDebugLines() {
	}
}
