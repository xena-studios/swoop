package com.swoopclient.common.cosmetics;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

import java.io.File;
import java.io.IOException;
import java.nio.charset.Charset;
import java.nio.file.Files;

import static org.junit.jupiter.api.Assertions.*;

class CosmeticsTest {
	private static final String SAMPLE = "{\n"
			+ "  \"version\": 1,\n"
			+ "  \"player\": \"0123456789abcdef0123456789abcdef\",\n"
			+ "  \"equipped\": { \"cape\": \"cape-alabaster\", \"wings\": \"wings-feather\", \"pet\": \"pet-fox\" },\n"
			+ "  \"textures\": { \"cape-alabaster\": \"cosmetics/cape-alabaster.png\", \"wings-feather\": \"cosmetics/wings-feather.png\" }\n"
			+ "}";

	@Test
	void readsTheContract() {
		CosmeticsFile f = CosmeticsFile.parse(SAMPLE);
		assertEquals(1, f.version());
		assertEquals("0123456789abcdef0123456789abcdef", f.player());
		assertEquals("cape-alabaster", f.equipped(CosmeticsFile.CAPE));
		assertEquals("wings-feather", f.equipped(CosmeticsFile.WINGS));
		assertEquals("cosmetics/cape-alabaster.png", f.texture("cape-alabaster"));
		File dir = new File("game/swoop");
		assertEquals(new File(dir, "cosmetics/wings-feather.png"), f.textureFile(dir, CosmeticsFile.WINGS));
	}

	@Test
	void slotsItDoesNotKnowAreLeftAlone() {
		CosmeticsFile f = CosmeticsFile.parse(SAMPLE);
		assertEquals("pet-fox", f.equipped("pet"));
		assertNull(f.textureFile(new File("x"), "pet")); // no texture: nothing to draw
		assertNull(f.equipped("hat"));
	}

	@Test
	void absentSlotsAreEmpty() {
		CosmeticsFile f = CosmeticsFile.parse("{\"version\":1,\"equipped\":{\"cape\":\"cape-a\"},\"textures\":{\"cape-a\":\"a.png\"}}");
		assertEquals("cape-a", f.equipped(CosmeticsFile.CAPE));
		assertNull(f.equipped(CosmeticsFile.WINGS));
		assertNull(f.textureFile(new File("d"), CosmeticsFile.WINGS));
	}

	@Test
	void badFilesMeanNothingEquipped() {
		assertSame(CosmeticsFile.NONE, CosmeticsFile.parse(null));
		assertSame(CosmeticsFile.NONE, CosmeticsFile.parse(""));
		assertSame(CosmeticsFile.NONE, CosmeticsFile.parse("not json {"));
		assertSame(CosmeticsFile.NONE, CosmeticsFile.parse("[1, 2]"));
		assertSame(CosmeticsFile.NONE, CosmeticsFile.parse("{\"equipped\":{\"cape\":\"a\"}}")); // no version
		assertSame(CosmeticsFile.NONE, CosmeticsFile.parse("{\"version\":0}"));
		char[] deep = new char[100000];
		java.util.Arrays.fill(deep, '[');
		assertSame(CosmeticsFile.NONE, CosmeticsFile.parse(new String(deep)));
		assertNull(CosmeticsFile.NONE.equipped(CosmeticsFile.CAPE));
	}

	@Test
	void laterVersionsAreReadForWhatTheyShare() {
		CosmeticsFile f = CosmeticsFile.parse("{\"version\":2,\"equipped\":{\"cape\":\"c\"},\"textures\":{\"c\":\"c.png\"},\"extra\":{}}");
		assertEquals("c", f.equipped(CosmeticsFile.CAPE));
	}

	@Test
	void wrongTypesAreSkipped() {
		CosmeticsFile f = CosmeticsFile.parse("{\"version\":1,\"equipped\":{\"cape\":42,\"wings\":\"w\"},\"textures\":{\"w\":[\"x\"]}}");
		assertNull(f.equipped(CosmeticsFile.CAPE));
		assertEquals("w", f.equipped(CosmeticsFile.WINGS));
		assertNull(f.texture("w"));
	}

	@Test
	void texturePathsStayInTheFolder() {
		CosmeticsFile f = CosmeticsFile.parse("{\"version\":1,\"equipped\":{\"cape\":\"a\",\"wings\":\"b\"},"
				+ "\"textures\":{\"a\":\"../../secret.png\",\"b\":\"/etc/passwd\"}}");
		assertNull(f.texture("a"));
		assertNull(f.texture("b"));
		assertFalse(CosmeticsFile.safePath("C:\\x.png"));
		assertFalse(CosmeticsFile.safePath("cosmetics\\..\\..\\x.png"));
		assertTrue(CosmeticsFile.safePath("cosmetics/cape-alabaster.png"));
		assertTrue(CosmeticsFile.safePath("a..b.png"));
	}

	@Test
	void textureShapes() {
		assertTrue(CosmeticsFile.textureFits(CosmeticsFile.CAPE, 64, 32));
		assertTrue(CosmeticsFile.textureFits(CosmeticsFile.WINGS, 128, 64));
		assertFalse(CosmeticsFile.textureFits(CosmeticsFile.CAPE, 64, 64));
		assertFalse(CosmeticsFile.textureFits(CosmeticsFile.WINGS, 32, 16));
		assertFalse(CosmeticsFile.textureFits(CosmeticsFile.CAPE, 96, 48));
		assertFalse(CosmeticsFile.textureFits("pet", 64, 32));
	}

	@Test
	void theWatchSeesTheLauncherWrite(@TempDir File game) throws IOException {
		CosmeticsWatch w = new CosmeticsWatch(game);
		assertFalse(w.poll(0, false)); // no file yet
		assertSame(CosmeticsFile.NONE, w.current());

		File json = CosmeticsFile.file(game);
		json.getParentFile().mkdirs();
		write(json, "{\"version\":1,\"equipped\":{\"cape\":\"c\"},\"textures\":{\"c\":\"cosmetics/c.png\"}}");
		assertFalse(w.poll(500, false)); // less than a second since the last look
		assertTrue(w.poll(500, true)); // a screen opened: look now
		assertEquals("c", w.current().equipped(CosmeticsFile.CAPE));
		assertFalse(w.poll(2000, false)); // unchanged

		// The texture arriving (or changing) counts too.
		File tex = new File(json.getParentFile(), "cosmetics/c.png");
		tex.getParentFile().mkdirs();
		write(tex, "png");
		assertTrue(w.poll(3000, false));
		assertFalse(w.poll(4000, false));

		// Unequipped: the file now says nothing is worn.
		write(json, "{\"version\":1,\"equipped\":{}}");
		json.setLastModified(json.lastModified() + 5000);
		assertTrue(w.poll(5000, false));
		assertNull(w.current().equipped(CosmeticsFile.CAPE));

		// Removed entirely.
		assertTrue(json.delete());
		assertTrue(w.poll(6000, false));
		assertSame(CosmeticsFile.NONE, w.current());
		assertFalse(w.poll(7000, false));
	}

	private static void write(File f, String text) throws IOException {
		Files.write(f.toPath(), text.getBytes(Charset.forName("UTF-8")));
	}
}
