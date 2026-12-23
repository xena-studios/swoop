package com.swoopclient.common.serverapi;

import com.google.gson.JsonElement;
import com.google.gson.JsonObject;
import com.swoopclient.common.SafeJson;

import java.nio.charset.Charset;
import java.util.ArrayList;
import java.util.Collections;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;

/**
 * Lunar Client's Apollo server API (github.com/LunarClient/Apollo, MIT), the parts Swoop
 * understands: turning mods on and off, and notifications.
 *
 * <ul>
 *   <li>The client registers {@code lunar:apollo}; servers then send protobuf
 *       {@code google.protobuf.Any} messages on it. The "lightweight JSON" integration sends the
 *       same messages as JSON (with {@code "@type"}) on {@code apollo:json}. Both are read here.</li>
 *   <li>Mods are switched with {@code ConfigurableSettings}{apollo_module: "mod_setting",
 *       properties: {"zoom.enabled": false}} (alone, or inside an
 *       {@code OverrideConfigurableSettingsMessage}). {@code null} or {@code true} lifts the override.
 *       Older servers use {lunar_client_mod: "zoom", enable: false}.</li>
 * </ul>
 *
 * Overrides accumulate across messages, so this keeps state; {@link #reset()} on disconnect.
 * Field numbers are those of Apollo's published schema (lunarclient.apollo.*.v1).
 */
public final class ApolloCompat {
	public static final String CHANNEL = "lunar:apollo";
	public static final String JSON_CHANNEL = "apollo:json";

	private static final String PREFIX = "lunarclient.apollo.";
	private static final String OVERRIDE = PREFIX + "configurable.v1.OverrideConfigurableSettingsMessage";
	private static final String SETTINGS = PREFIX + "configurable.v1.ConfigurableSettings";
	private static final String NOTIFICATION = PREFIX + "notification.v1.DisplayNotificationMessage";
	private static final Charset UTF_8 = Charset.forName("UTF-8");

	/** Lunar mod ids the server has turned off. */
	private final Set<String> disabledLunarMods = new LinkedHashSet<String>();
	private final List<Notification> notifications = new ArrayList<Notification>();

	public static boolean handles(String channel) {
		return CHANNEL.equals(channel) || JSON_CHANNEL.equals(channel);
	}

	public void reset() {
		disabledLunarMods.clear();
		notifications.clear();
	}

	/** Swoop module ids currently disabled through Apollo. */
	public Set<String> disabledSwoopModules() {
		Set<String> out = new LinkedHashSet<String>();
		for (String lunar : disabledLunarMods) {
			String id = ModNames.fromLunar(lunar);
			if (id != null) {
				out.add(id);
			}
		}
		return out;
	}

	/** Notifications received since the last call. */
	public List<Notification> takeNotifications() {
		if (notifications.isEmpty()) {
			return Collections.emptyList();
		}
		List<Notification> out = new ArrayList<Notification>(notifications);
		notifications.clear();
		return out;
	}

	/** Read one message from either channel. Returns whether it was understood. */
	public boolean read(String channel, byte[] payload) {
		if (payload == null || payload.length > SafeJson.MAX_BYTES) {
			return false;
		}
		try {
			return JSON_CHANNEL.equals(channel) ? readJson(payload) : readProtobuf(payload);
		} catch (RuntimeException e) {
			return false; // malformed: ignore, never crash the connection
		} catch (StackOverflowError e) {
			return false;
		}
	}

	// ---------- protobuf ----------

	private boolean readProtobuf(byte[] payload) {
		Proto any = new Proto(payload, 0, payload.length);
		String typeUrl = null;
		Proto value = null;
		while (any.more()) {
			int tag = any.tag();
			if (tag == tag(1, 2)) {
				typeUrl = any.string();
			} else if (tag == tag(2, 2)) {
				value = any.message();
			} else {
				any.skip(tag);
			}
		}
		if (typeUrl == null || value == null) {
			return false;
		}
		String type = typeUrl.substring(typeUrl.lastIndexOf('/') + 1);
		if (type.equals(OVERRIDE)) {
			while (value.more()) {
				int tag = value.tag();
				if (tag == tag(1, 2)) {
					settingsProto(value.message());
				} else {
					value.skip(tag);
				}
			}
			return true;
		}
		if (type.equals(SETTINGS)) {
			settingsProto(value);
			return true;
		}
		if (type.equals(NOTIFICATION)) {
			String title = "";
			String text = "";
			double seconds = 5;
			while (value.more()) {
				int tag = value.tag();
				if (tag == tag(1, 2)) {
					title = value.string();
				} else if (tag == tag(2, 2)) {
					text = value.string();
				} else if (tag == tag(4, 2)) {
					Proto duration = value.message();
					long s = 0;
					long nanos = 0;
					while (duration.more()) {
						int t = duration.tag();
						if (t == tag(1, 0)) {
							s = duration.varint();
						} else if (t == tag(2, 0)) {
							nanos = duration.varint();
						} else {
							duration.skip(t);
						}
					}
					seconds = s + nanos / 1e9;
				} else {
					value.skip(tag);
				}
			}
			notifications.add(new Notification(title, text, seconds));
			return true;
		}
		return false;
	}

	/** ConfigurableSettings: lunar_client_mod = 1, apollo_module = 2, enable = 3, properties = 4. */
	private void settingsProto(Proto m) {
		String lunarMod = "";
		String module = "";
		Boolean enable = null;
		List<Object[]> properties = new ArrayList<Object[]>();
		while (m.more()) {
			int tag = m.tag();
			if (tag == tag(1, 2)) {
				lunarMod = m.string();
			} else if (tag == tag(2, 2)) {
				module = m.string();
			} else if (tag == tag(3, 0)) {
				enable = m.varint() != 0;
			} else if (tag == tag(4, 2)) {
				Proto entry = m.message();
				String key = null;
				Object value = null;
				while (entry.more()) {
					int t = entry.tag();
					if (t == tag(1, 2)) {
						key = entry.string();
					} else if (t == tag(2, 2)) {
						value = protoValue(entry.message());
					} else {
						entry.skip(t);
					}
				}
				if (key != null) {
					properties.add(new Object[] {key, value});
				}
			} else {
				m.skip(tag);
			}
		}
		apply(lunarMod, module, enable, properties);
	}

	/** google.protobuf.Value: null_value = 1, number_value = 2, string_value = 3, bool_value = 4. */
	private static Object protoValue(Proto v) {
		Object out = null;
		while (v.more()) {
			int tag = v.tag();
			if (tag == tag(1, 0)) {
				v.varint();
				out = null;
			} else if (tag == tag(2, 1)) {
				out = Double.longBitsToDouble(v.fixed64());
			} else if (tag == tag(3, 2)) {
				out = v.string();
			} else if (tag == tag(4, 0)) {
				out = v.varint() != 0;
			} else {
				v.skip(tag);
			}
		}
		return out;
	}

	// ---------- JSON ----------

	private boolean readJson(byte[] payload) {
		JsonElement root = SafeJson.parse(payload);
		if (root == null || !root.isJsonObject()) {
			return false;
		}
		JsonObject o = root.getAsJsonObject();
		String type = str(o, "@type");
		type = type.substring(type.lastIndexOf('/') + 1);
		if (type.equals(OVERRIDE)) {
			JsonElement list = field(o, "configurable_settings", "configurableSettings");
			if (list != null && list.isJsonArray()) {
				for (JsonElement s : list.getAsJsonArray()) {
					if (s.isJsonObject()) {
						settingsJson(s.getAsJsonObject());
					}
				}
			}
			return true;
		}
		if (type.equals(SETTINGS)) {
			settingsJson(o);
			return true;
		}
		if (type.equals(NOTIFICATION)) {
			double seconds = 5;
			JsonElement d = field(o, "display_time", "displayTime");
			if (d != null && d.isJsonPrimitive()) {
				// proto3 JSON writes Durations as "5s" / "2.500s".
				String s = d.getAsString();
				try {
					seconds = Double.parseDouble(s.endsWith("s") ? s.substring(0, s.length() - 1) : s);
				} catch (NumberFormatException ignored) {
					// keep the default
				}
			}
			notifications.add(new Notification(str(o, "title"), str(o, "description"), seconds));
			return true;
		}
		return false;
	}

	private void settingsJson(JsonObject s) {
		JsonElement enable = s.get("enable");
		List<Object[]> properties = new ArrayList<Object[]>();
		JsonElement props = s.get("properties");
		if (props != null && props.isJsonObject()) {
			for (Map.Entry<String, JsonElement> e : props.getAsJsonObject().entrySet()) {
				JsonElement v = e.getValue();
				Object value = null;
				if (v.isJsonPrimitive()) {
					value = v.getAsJsonPrimitive().isBoolean() ? (Object) v.getAsBoolean() : v.getAsString();
				}
				properties.add(new Object[] {e.getKey(), value});
			}
		}
		apply(str(s, "lunar_client_mod", "lunarClientMod"), str(s, "apollo_module", "apolloModule"),
				enable != null && enable.isJsonPrimitive() ? enable.getAsBoolean() : null, properties);
	}

	// ---------- shared ----------

	private void apply(String lunarMod, String module, Boolean enable, List<Object[]> properties) {
		if (!lunarMod.isEmpty() && enable != null) {
			set(lunarMod, enable);
		}
		if (!module.equals("mod_setting")) {
			return;
		}
		for (Object[] p : properties) {
			String key = (String) p[0];
			if (!key.endsWith(".enabled")) {
				continue; // per-option settings: no Swoop equivalent
			}
			String mod = key.substring(0, key.length() - ".enabled".length());
			// false turns the mod off; true or null lifts the server's override.
			set(mod, !Boolean.FALSE.equals(p[1]));
		}
	}

	private void set(String lunarMod, boolean enabled) {
		String id = lunarMod.toLowerCase(Locale.ROOT);
		if (enabled) {
			disabledLunarMods.remove(id);
		} else {
			disabledLunarMods.add(id);
		}
	}

	private static JsonElement field(JsonObject o, String snake, String camel) {
		JsonElement e = o.get(snake);
		return e != null ? e : o.get(camel);
	}

	private static String str(JsonObject o, String key) {
		return str(o, key, key);
	}

	private static String str(JsonObject o, String snake, String camel) {
		JsonElement e = field(o, snake, camel);
		return e != null && e.isJsonPrimitive() ? e.getAsString() : "";
	}

	private static int tag(int field, int wireType) {
		return field << 3 | wireType;
	}

	/** Just enough of the protobuf wire format to read Apollo's messages. */
	private static final class Proto {
		private final byte[] b;
		private int pos;
		private final int end;

		Proto(byte[] b, int pos, int end) {
			if (pos < 0 || end > b.length || pos > end) {
				throw new IllegalArgumentException("bad bounds");
			}
			this.b = b;
			this.pos = pos;
			this.end = end;
		}

		boolean more() {
			return pos < end;
		}

		int tag() {
			return (int) varint();
		}

		long varint() {
			long result = 0;
			for (int shift = 0; shift < 64; shift += 7) {
				if (pos >= end) {
					throw new IllegalArgumentException("truncated varint");
				}
				byte x = b[pos++];
				result |= (long) (x & 0x7F) << shift;
				if ((x & 0x80) == 0) {
					return result;
				}
			}
			throw new IllegalArgumentException("varint too long");
		}

		long fixed64() {
			need(8);
			long v = 0;
			for (int i = 0; i < 8; i++) {
				v |= (long) (b[pos++] & 0xFF) << (8 * i);
			}
			return v;
		}

		Proto message() {
			int len = length();
			Proto m = new Proto(b, pos, pos + len);
			pos += len;
			return m;
		}

		String string() {
			int len = length();
			String s = new String(b, pos, len, UTF_8);
			pos += len;
			return s;
		}

		private int length() {
			long len = varint();
			if (len < 0 || len > end - pos) {
				throw new IllegalArgumentException("bad length");
			}
			return (int) len;
		}

		private void need(int n) {
			if (end - pos < n) {
				throw new IllegalArgumentException("truncated");
			}
		}

		void skip(int tag) {
			switch (tag & 7) {
				case 0: varint(); break;
				case 1: need(8); pos += 8; break;
				case 2: pos += length(); break;
				case 5: need(4); pos += 4; break;
				default: throw new IllegalArgumentException("unsupported wire type " + (tag & 7));
			}
		}
	}
}
