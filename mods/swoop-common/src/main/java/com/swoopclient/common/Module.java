package com.swoopclient.common;

import com.swoopclient.common.settings.Setting;

import java.util.ArrayList;
import java.util.Collections;
import java.util.List;

/**
 * A toggleable client feature (HUD element, zoom, freelook, ...), with typed settings.
 * The player turns it on or off; a server can force it off with a {@link ServerPolicy}
 * if the module is server-blockable (the default; see {@link #notServerBlockable()}).
 *
 * <pre>{@code
 * Module zoom = MODULES.register(new Module("zoom", "Zoom", Category.PVP, true));
 * NumberSetting factor = zoom.add(new NumberSetting("factor", "Zoom", 4, 2, 10, 0.5));
 * }</pre>
 */
public class Module {
	private final String id;
	private final String name;
	private final Category category;
	private final List<Setting<?>> settings = new ArrayList<Setting<?>>();
	private String description = "";
	private boolean serverBlockable = true;
	private boolean alwaysOn;
	private boolean userEnabled;
	private boolean blockedByServer;
	/** Another installed mod that already does this job (e.g. "Zoomify"), or null. */
	private String providedBy;
	/** Set when registered, so settings added later still get their saved values. */
	Modules owner;

	public Module(String id, String name, Category category, boolean enabledByDefault) {
		this.id = id;
		this.name = name;
		this.category = category == null ? Category.QOL : category;
		this.userEnabled = enabledByDefault;
	}

	/** A module in the Quality of life category. */
	public Module(String id, String name, boolean enabledByDefault) {
		this(id, name, Category.QOL, enabledByDefault);
	}

	public String id() {
		return id;
	}

	public String name() {
		return name;
	}

	public Category category() {
		return category;
	}

	public String description() {
		return description;
	}

	/** One line shown under the module's name in settings. */
	public Module describe(String text) {
		this.description = text == null ? "" : text;
		return this;
	}

	/** Whether a server's policy may turn this module off. */
	public boolean isServerBlockable() {
		return serverBlockable;
	}

	/** For modules a server has no business blocking (performance fixes, cosmetic animations). */
	public Module notServerBlockable() {
		this.serverBlockable = false;
		this.blockedByServer = false;
		return this;
	}

	/**
	 * A group of settings rather than a feature (e.g. the HUD's shared style): always on, never
	 * blocked, and listed without an on/off switch.
	 */
	public Module alwaysOn() {
		this.alwaysOn = true;
		this.userEnabled = true;
		return notServerBlockable();
	}

	public boolean isAlwaysOn() {
		return alwaysOn;
	}

	/** Add a setting; keys must be unique within the module. */
	public <S extends Setting<?>> S add(S setting) {
		if (setting(setting.key()) != null) {
			throw new IllegalArgumentException(id + ": duplicate setting " + setting.key());
		}
		settings.add(setting);
		if (owner != null) {
			owner.settingAdded(this, setting);
		}
		return setting;
	}

	public List<Setting<?>> settings() {
		return Collections.unmodifiableList(settings);
	}

	public Setting<?> setting(String key) {
		for (Setting<?> s : settings) {
			if (s.key().equals(key)) {
				return s;
			}
		}
		return null;
	}

	/** Whether the module should run right now. */
	public boolean isActive() {
		return userEnabled && !blockedByServer && providedBy == null;
	}

	/** The player's own setting, regardless of server policy. */
	public boolean isUserEnabled() {
		return userEnabled;
	}

	public void setUserEnabled(boolean enabled) {
		this.userEnabled = enabled || alwaysOn;
	}

	/**
	 * Hand this job to another installed mod: while set, the module stays off (whatever the
	 * player's switch says) and settings show "Provided by {@code modName}".
	 */
	public void setProvidedBy(String modName) {
		this.providedBy = modName;
	}

	/** The mod doing this job instead of Swoop, or null. */
	public String providedBy() {
		return providedBy;
	}

	public boolean isBlockedByServer() {
		return blockedByServer;
	}

	void setBlockedByServer(boolean blocked) {
		this.blockedByServer = blocked && serverBlockable;
	}
}
