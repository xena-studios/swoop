package com.swoopclient.common;

import org.junit.jupiter.api.Test;

import java.util.Arrays;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;

class KeyRenamesTest {
	@Test
	void anOldKeyNameKeepsItsBinding() {
		List<String> out = KeyRenames.rename(Arrays.asList("fov:0.0", "key_Edit HUD layout:35", "key_key.jump:57"));
		assertEquals(Arrays.asList("fov:0.0", "key_Edit HUD:35", "key_key.jump:57"), out);
		// Modern versions save key names, not codes.
		assertEquals(Arrays.asList("key_Edit HUD:key.keyboard.h"), KeyRenames.rename(Arrays.asList("key_Edit HUD layout:key.keyboard.h")));
	}

	@Test
	void nothingToDoOnceRenamed() {
		assertNull(KeyRenames.rename(Arrays.asList("key_Edit HUD:35")));
		assertNull(KeyRenames.rename(Arrays.asList("fov:0.0")));
		// Both there (an older Swoop ran after a newer one): the new name wins, nothing is touched.
		assertNull(KeyRenames.rename(Arrays.asList("key_Edit HUD layout:20", "key_Edit HUD:35")));
	}
}
