package com.swoopclient.common;

import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

class ProvidedByTest {
	@Test
	void anotherModTakesOverWithoutTouchingTheSwitch() {
		Module zoom = new Module("zoom", "Zoom", Category.PVP, true);
		assertTrue(zoom.isActive());
		zoom.setProvidedBy("Zoomify");
		assertFalse(zoom.isActive());
		assertTrue(zoom.isUserEnabled());
		assertEquals("Zoomify", zoom.providedBy());
		zoom.setProvidedBy(null);
		assertNull(zoom.providedBy());
		assertTrue(zoom.isActive());
	}
}
