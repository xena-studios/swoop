package com.swoopclient.mc.gui;

import com.mojang.blaze3d.platform.GlStateManager;
import com.swoopclient.common.motion.Motion;

/**
 * A screen's content rising and fading into place as it opens (Swoop theme). Create one with the
 * screen, then wrap the drawing of everything above the background in {@link #begin}/{@link #end}.
 */
public final class Entrance {
	private final long start = Motion.nanos();
	private boolean active;

	public void begin() {
		float p = Theme.swoop() ? Motion.progress(start, 0, Motion.MEDIUM + 40) : 1;
		active = p < 1;
		if (active) {
			Draw.pushAlpha(p);
			GlStateManager.pushMatrix();
			GlStateManager.translate(0, (1 - p) * 10, 0);
		}
	}

	public void end() {
		if (active) {
			GlStateManager.popMatrix();
			Draw.popAlpha();
			active = false;
		}
	}
}
