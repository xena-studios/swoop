package com.swoopclient.mc.hud.modules;

import com.swoopclient.common.hud.InfoElement;
import com.swoopclient.common.hud.InfoReader;
import com.swoopclient.mc.hud.TextHudModule;
import net.minecraft.client.MinecraftClient;

/** One of the {@link InfoElement}s: a labelled value read once a tick. */
public final class InfoModule extends TextHudModule {
	private static final GameInfo GAME = new GameInfo();

	private final InfoReader reader;
	private String value;

	public InfoModule(InfoElement element) {
		super(element.id, element.title, false, element.x, element.y);
		describe(element.description);
		if (!element.serverBlockable) {
			notServerBlockable();
		}
		reader = new InfoReader(element);
	}

	/** Every client tick. */
	public void tick() {
		if (isActive()) {
			value = reader.read(GAME);
		} else if (value != null) {
			value = null;
			reader.reset();
		}
	}

	@Override
	public boolean hasContent(MinecraftClient client) {
		return value != null;
	}

	@Override
	protected String value(MinecraftClient client, boolean preview) {
		return value != null ? value : reader.element.sample;
	}

	@Override
	protected String unit() {
		return reader.label();
	}
}
