package com.swoopclient.common;

import org.junit.jupiter.api.Test;

import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.OutputStreamWriter;
import java.io.Writer;
import java.nio.file.Files;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** The launcher writes keys of its own (the crash record) into swoop.json; saving keeps them. */
class SwoopConfigKeepsKeysTest {
	@Test
	void unknownTopLevelKeysSurviveASave() throws IOException {
		File dir = Files.createTempDirectory("swoop-config").toFile();
		File file = new File(dir, "swoop.json");
		Writer w = new OutputStreamWriter(new FileOutputStream(file), "UTF-8");
		w.write("{\"modules\":{\"perf.entityculling\":{\"enabled\":false}},"
				+ "\"safety\":{\"disabledAfterCrash\":[{\"module\":\"perf.entityculling\",\"at\":1,\"reason\":\"x\"}]}}");
		w.close();

		Modules modules = new Modules();
		Module culling = modules.register(new Module("perf.entityculling", "Entity culling", Category.PERFORMANCE, true));
		SwoopConfig config = new SwoopConfig(file);
		config.load(modules);
		assertFalse(culling.isUserEnabled(), "the launcher turned it off");
		config.save(modules);

		String saved = new String(Files.readAllBytes(file.toPath()), "UTF-8");
		assertTrue(saved.contains("disabledAfterCrash"), saved);
		assertTrue(saved.contains("\"ui\""), saved);
	}
}
