package com.swoopclient.common.serverapi;

import org.junit.jupiter.api.Test;

import java.util.Arrays;
import java.util.Collections;

import static org.junit.jupiter.api.Assertions.*;

class NoticeQueueTest {
	private final NoticeQueue queue = new NoticeQueue();

	@Test
	void waitsForRoomAndDropsWhatDoesNotFit() {
		for (int i = 0; i < 20; i++) {
			queue.add("n" + i, "", 5000, null);
		}
		assertNull(queue.next(NoticeQueue.MAX_SHOWING, 0));
		for (int i = 0; i < NoticeQueue.MAX_WAITING; i++) {
			assertEquals("n" + i, queue.next(0, 0).title);
		}
		assertNull(queue.next(0, 0));
	}

	@Test
	void whatTheServerTurnedOffIsSaidOnceSettledEvenWhenFull() {
		for (int i = 0; i < NoticeQueue.MAX_WAITING; i++) {
			queue.add("n" + i, "", 5000, null);
		}
		queue.policy(Collections.singletonList("Zoom"), 0);
		queue.policy(Arrays.asList("Zoom", "Fullbright"), 100);
		assertEquals("n0", queue.next(0, 800).title); // the second policy moved the wait
		queue.add("n5", "", 5000, null);
		String last = null;
		for (NoticeQueue.Notice n; (n = queue.next(0, 900)) != null; ) {
			last = n.title + ": " + n.text;
		}
		assertEquals("This server turned off: Zoom, Fullbright", last);

		queue.policy(Collections.<String>emptyList(), 1000);
		assertEquals("Server rules changed", queue.next(0, 1800).title);
		queue.policy(Collections.<String>emptyList(), 2000);
		assertNull(queue.next(0, 2800)); // nothing was off: nothing to say
	}
}
