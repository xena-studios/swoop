package com.swoopclient.mc.tweaks;

//? if >=26.4 {
import com.swoopclient.mc.core.loader.LoaderImpl;
import com.swoopclient.mc.platform.Mc;
import com.mojang.renderpearl.api.commands.CommandEncoder;
import com.mojang.renderpearl.api.commands.RenderPassDescriptor;
import com.mojang.renderpearl.api.commands.RenderPassDescriptor.Attachment;
import com.mojang.renderpearl.api.textures.GpuTexture;
import org.joml.Vector4f;

import java.util.ArrayList;
import java.util.List;
//?}

/**
 * The game clears the screen's depth before the hand and again before the GUI, each on its own: a
 * full-screen pass on GPUs that draw in tiles (every Mac). The GUI never uses depth, and with no
 * hand neither clear is ever seen. So a clear waits until something wants the depth: the pass that
 * draws with it next clears it as it starts, which is next to free, and the next frame's first pass
 * clears it anyway. Anything not known to leave the depth alone gets the clear first, as in vanilla.
 * Measured in docs/bench-modern.md.
 */
public final class LateDepthClear {
	//? if >=26.4 {
	/** Shader mods read the depth in passes of their own: leave the game's order to them. */
	private static final boolean OFF = LoaderImpl.isModLoaded("iris");

	private static GpuTexture waiting;
	private static double value;
	/** The waiting clear itself is going through. */
	private static boolean clearing;

	/** True when the clear waits; false to let it through. */
	public static boolean postpone(GpuTexture depth, double v) {
		if (clearing || OFF || depth != Mc.mainTarget().getDepthTexture()) {
			return false;
		}
		waiting = depth; // one that already waits is replaced: nothing was drawn in between
		value = v;
		return true;
	}

	/** Something may look at the depth, or change it: the waiting clear goes first. */
	public static void settle(CommandEncoder encoder) {
		GpuTexture t = waiting;
		if (t == null || clearing) {
			return;
		}
		waiting = null;
		if (t.isClosed()) {
			return; // the window was resized
		}
		clearing = true;
		try {
			encoder.clearDepthTexture(t, value);
		} finally {
			clearing = false;
		}
	}

	/** A pass begins: clears the depth as part of it, before it, or not yet. */
	public static RenderPassDescriptor begin(CommandEncoder encoder, RenderPassDescriptor pass) {
		if (waiting == null) {
			return pass;
		}
		List<Attachment> attachments = pass.attachments();
		for (int i = 0; i < attachments.size(); i++) {
			Attachment a = attachments.get(i);
			if (a.textureView().texture() != waiting) {
				continue;
			}
			if (!pass.renderArea().fillsTexture(a.textureView())) {
				break; // it would only clear the part it draws on
			}
			if (a.clearValue() == null) {
				List<Attachment> cleared = new ArrayList<>(attachments);
				cleared.set(i, new Attachment(a.textureView(), false, a.store(),
						new Attachment.ClearValue(new Vector4f(), (float) value, (byte) 0)));
				pass = new RenderPassDescriptor(pass.label(), pass.layout(), cleared, pass.renderArea());
			}
			waiting = null;
			return pass;
		}
		String label = pass.label().get();
		if (label == null || !label.startsWith("GUI") && !label.equals("Sky")) {
			settle(encoder);
		}
		return pass;
	}
	//?}

	private LateDepthClear() {
	}
}
