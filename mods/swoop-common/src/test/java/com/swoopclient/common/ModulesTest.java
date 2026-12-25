package com.swoopclient.common;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

import java.io.File;
import java.util.Arrays;
import java.util.Collections;

import static org.junit.jupiter.api.Assertions.*;

class ModulesTest {
	@Test
	void serverPolicyForcesModulesOffAndBack() {
		Modules modules = new Modules();
		Module fps = modules.register(new Module("fps", "FPS", true));
		Module zoom = modules.register(new Module("zoom", "Zoom", true));

		modules.applyPolicy(new ServerPolicy(Collections.singleton("zoom")));
		assertTrue(fps.isActive());
		assertFalse(zoom.isActive());
		assertTrue(zoom.isUserEnabled(), "the player's own setting is untouched");

		modules.applyPolicy(ServerPolicy.NONE);
		assertTrue(zoom.isActive());
	}

	@Test
	void policyAppliesToModulesRegisteredLater() {
		Modules modules = new Modules();
		modules.applyPolicy(new ServerPolicy(Collections.singleton("minimap")));
		Module minimap = modules.register(new Module("minimap", "Minimap", true));
		assertFalse(minimap.isActive());
	}

	@Test
	void mergeIsStrictest() {
		ServerPolicy a = new ServerPolicy(Arrays.asList("zoom"));
		ServerPolicy b = new ServerPolicy(Arrays.asList("freelook"));
		ServerPolicy merged = a.merge(b);
		assertTrue(merged.isDisabled("zoom"));
		assertTrue(merged.isDisabled("freelook"));
	}

	@Test
	void duplicateIdsRejected() {
		Modules modules = new Modules();
		modules.register(new Module("fps", "FPS", true));
		assertThrows(IllegalArgumentException.class, () -> modules.register(new Module("fps", "FPS", true)));
	}

	@Test
	void configRoundTrip(@TempDir File dir) throws Exception {
		File file = new File(dir, "config/swoop.json");
		Modules saved = new Modules();
		saved.register(new Module("fps", "FPS", true)).setUserEnabled(false);
		new SwoopConfig(file).save(saved);

		Modules loaded = new Modules();
		Module fps = loaded.register(new Module("fps", "FPS", true));
		new SwoopConfig(file).load(loaded);
		assertFalse(fps.isUserEnabled());
	}

	@Test
	void corruptConfigIsIgnored(@TempDir File dir) throws Exception {
		File file = new File(dir, "swoop.json");
		java.nio.file.Files.write(file.toPath(), "{not json".getBytes("UTF-8"));
		Modules modules = new Modules();
		Module fps = modules.register(new Module("fps", "FPS", true));
		new SwoopConfig(file).load(modules);
		assertTrue(fps.isUserEnabled());
	}

	@Test
	void blockingCoordinatesBlocksNetherCoordinatesToo() {
		ServerPolicy p = new ServerPolicy(java.util.Collections.singleton("coords"));
		assertTrue(p.isDisabled("nethercoords"));
		assertFalse(p.isDisabled("compass"));
		assertFalse(new ServerPolicy(java.util.Collections.singleton("nethercoords")).isDisabled("coords"));
	}
}
