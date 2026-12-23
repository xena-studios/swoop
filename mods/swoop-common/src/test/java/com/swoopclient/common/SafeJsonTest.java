package com.swoopclient.common;

import org.junit.jupiter.api.Test;

import java.nio.charset.StandardCharsets;
import java.util.Arrays;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

class SafeJsonTest {
	private static String repeat(char c, int n) {
		char[] a = new char[n];
		Arrays.fill(a, c);
		return new String(a);
	}

	@Test
	void parsesOrdinaryJson() {
		assertNotNull(SafeJson.parse("{\"v\":1,\"a\":[[1],[2,{\"b\":[]}]]}".getBytes(StandardCharsets.UTF_8)));
	}

	@Test
	void rejectsDeepNestingWithoutThrowing() {
		// Enough to overflow the stack in Gson's recursive parser if it ever got there.
		assertNull(SafeJson.parse(repeat('[', 60000).getBytes(StandardCharsets.UTF_8)));
		assertNull(SafeJson.parse(repeat('{', 20000) + repeat('}', 20000), Integer.MAX_VALUE));
		assertNull(SafeJson.parse(repeat('[', 33) + repeat(']', 33), 1000));
		assertNotNull(SafeJson.parse(repeat('[', 32) + repeat(']', 32), 1000));
	}

	@Test
	void stringContentsDontCountAsNesting() {
		String inString = "{\"s\":\"" + repeat('[', 1000) + "\\\"" + repeat('{', 1000) + "\"}";
		assertTrue(SafeJson.shallowEnough(inString, 1));
		assertNotNull(SafeJson.parse(inString, 10000));
		assertFalse(SafeJson.shallowEnough("{'s':'x'," + repeat('[', 5), 4));
	}

	@Test
	void rejectsOversizedInput() {
		byte[] big = ("{\"s\":\"" + repeat('a', SafeJson.MAX_BYTES) + "\"}").getBytes(StandardCharsets.UTF_8);
		assertNull(SafeJson.parse(big));
		assertNull(SafeJson.parse("[1,2,3]", 3));
		assertNull(SafeJson.parse((byte[]) null));
	}

	@Test
	void rejectsGarbage() {
		assertNull(SafeJson.parse("{\"a\":".getBytes(StandardCharsets.UTF_8)));
		assertEquals(1, SafeJson.parse("1".getBytes(StandardCharsets.UTF_8)).getAsInt());
	}
}
