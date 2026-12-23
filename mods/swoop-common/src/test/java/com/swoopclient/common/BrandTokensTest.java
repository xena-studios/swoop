package com.swoopclient.common;

import com.google.gson.JsonObject;
import com.google.gson.JsonParser;
import org.junit.jupiter.api.Test;

import java.io.File;
import java.nio.file.Files;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** Brand's colours are the launcher's tokens (written by tools/brand_tokens.py); this keeps them so. */
class BrandTokensTest {
	private static final String[][] PAIRS = {
			{"BG", "bg"}, {"RAISED", "raised"}, {"SUNKEN", "sunken"}, {"MUTED", "muted"}, {"RULE", "rule"},
			{"EDGE", "edge"}, {"TEXT", "text"}, {"TEXT_MUTED", "text-muted"}, {"ACCENT", "accent"},
			{"ACCENT_STRONG", "accent-strong"}, {"ACCENT_WASH", "accent-wash"}, {"ON_ACCENT", "on-accent"},
			{"OK", "ok"}, {"WARN", "warn"}, {"DANGER", "danger"},
	};

	@Test
	void brandMatchesTheLaunchersDarkTokens() throws Exception {
		File tokens = new File("../../web/packages/tokens/tokens.json");
		assertTrue(tokens.isFile(), "tokens.json not found from " + new File(".").getAbsolutePath());
		JsonObject dark = new JsonParser().parse(new String(Files.readAllBytes(tokens.toPath()), "UTF-8"))
				.getAsJsonObject().getAsJsonObject("color").getAsJsonObject("dark");
		for (String[] p : PAIRS) {
			int want = 0xFF000000 | Integer.parseInt(dark.get(p[1]).getAsString().substring(1), 16);
			int have = Brand.class.getField(p[0]).getInt(null);
			assertEquals(Integer.toHexString(want), Integer.toHexString(have),
					"Brand." + p[0] + " vs tokens " + p[1] + ": run mods/swoop-common/tools/brand_tokens.py");
		}
	}
}
