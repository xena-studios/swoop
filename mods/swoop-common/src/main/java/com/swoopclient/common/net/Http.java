package com.swoopclient.common.net;

import java.io.IOException;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.Locale;
import java.util.Map;

/** A small HTTP GET seam, so the clients that use it can be tested without a network. */
public interface Http {
	/**
	 * GETs {@code url} with these request headers. Throws when there's no answer at all
	 * (offline, a timeout); any HTTP status is a {@link Response}.
	 */
	Response get(String url, Map<String, String> headers) throws IOException;

	/** An answer: the status, the headers (names in lower case) and the body. */
	final class Response {
		public final int status;
		public final Map<String, String> headers;
		public final byte[] body;

		public Response(int status, Map<String, String> headers, byte[] body) {
			this.status = status;
			Map<String, String> h = new LinkedHashMap<String, String>();
			if (headers != null) {
				for (Map.Entry<String, String> e : headers.entrySet()) {
					if (e.getKey() != null) {
						h.put(e.getKey().toLowerCase(Locale.ROOT), e.getValue());
					}
				}
			}
			this.headers = Collections.unmodifiableMap(h);
			this.body = body == null ? new byte[0] : body;
		}

		/** A header by name (any case), or null. */
		public String header(String name) {
			return headers.get(name.toLowerCase(Locale.ROOT));
		}
	}
}
