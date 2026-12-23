package com.swoopclient.common.settings;

import com.google.gson.JsonElement;

import com.google.gson.JsonObject;

import java.util.function.BooleanSupplier;
import java.util.function.Function;

/**
 * One value a module exposes in Swoop settings, saved in {@code config/swoop.json} under
 * {@code modules.<id>.settings.<key>}. The settings screen draws each type generically.
 * Bad saved values are ignored (the default stays), so an old or hand-edited config never
 * stops the game from starting.
 */
public abstract class Setting<T> {
	private final String key;
	private final String name;
	private final T defaultValue;
	protected T value;
	private String description = "";
	private boolean hidden;
	private BooleanSupplier condition;
	private Function<JsonObject, JsonElement> legacy;

	protected Setting(String key, String name, T defaultValue) {
		this.key = key;
		this.name = name;
		this.defaultValue = defaultValue;
		this.value = defaultValue;
	}

	/** Stable id, used in the config file. */
	public String key() {
		return key;
	}

	public String name() {
		return name;
	}

	public String description() {
		return description;
	}

	/** One line shown under the setting. */
	@SuppressWarnings("unchecked")
	public <S extends Setting<T>> S describe(String text) {
		this.description = text == null ? "" : text;
		return (S) this;
	}

	/** Hidden settings are saved but not listed (e.g. a HUD element's position). */
	public boolean isHidden() {
		return hidden;
	}

	@SuppressWarnings("unchecked")
	public <S extends Setting<T>> S hide() {
		this.hidden = true;
		return (S) this;
	}

	/** Only list this setting while {@code condition} holds (e.g. "Custom colours" is on). */
	@SuppressWarnings("unchecked")
	public <S extends Setting<T>> S visibleWhen(BooleanSupplier condition) {
		this.condition = condition;
		return (S) this;
	}

	/**
	 * How to read this setting from a config saved before it existed: given the module's saved
	 * settings, the value to load (or null for the default). Used only when its own key is missing.
	 */
	@SuppressWarnings("unchecked")
	public <S extends Setting<T>> S migrateFrom(Function<JsonObject, JsonElement> legacy) {
		this.legacy = legacy;
		return (S) this;
	}

	/** The value an older config implies, or null (see {@link #migrateFrom}). */
	public JsonElement legacyValue(JsonObject saved) {
		return legacy == null ? null : legacy.apply(saved);
	}

	/** Whether the settings screen lists it right now. */
	public boolean isShown() {
		return !hidden && (condition == null || condition.getAsBoolean());
	}

	public T get() {
		return value;
	}

	public T defaultValue() {
		return defaultValue;
	}

	/** Set a new value; subclasses clamp or reject invalid ones. */
	public void set(T value) {
		if (value != null) {
			this.value = value;
		}
	}

	public void reset() {
		this.value = defaultValue;
	}

	public abstract JsonElement toJson();

	/** Read a saved value; anything invalid leaves the current value. */
	public abstract void fromJson(JsonElement json);
}
