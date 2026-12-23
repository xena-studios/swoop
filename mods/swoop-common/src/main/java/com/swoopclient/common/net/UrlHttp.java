package com.swoopclient.common.net;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/** {@link Http} over {@link HttpURLConnection}: 5 s to connect, 10 s to read, bodies capped. */
public final class UrlHttp implements Http {
	public static final int CONNECT_TIMEOUT_MS = 5000;
	public static final int READ_TIMEOUT_MS = 10000;
	public static final String USER_AGENT = "SwoopCore";

	private final int maxBody;

	/** @param maxBody the most bytes of body read; a longer body is an error */
	public UrlHttp(int maxBody) {
		this.maxBody = maxBody;
	}

	@Override
	public Response get(String url, Map<String, String> headers) throws IOException {
		HttpURLConnection c = (HttpURLConnection) new URL(url).openConnection();
		try {
			c.setConnectTimeout(CONNECT_TIMEOUT_MS);
			c.setReadTimeout(READ_TIMEOUT_MS);
			c.setInstanceFollowRedirects(false);
			c.setUseCaches(false);
			c.setRequestProperty("User-Agent", USER_AGENT);
			c.setRequestProperty("Accept-Encoding", "identity");
			if (headers != null) {
				for (Map.Entry<String, String> e : headers.entrySet()) {
					c.setRequestProperty(e.getKey(), e.getValue());
				}
			}
			int status = c.getResponseCode();
			Map<String, String> h = new LinkedHashMap<String, String>();
			for (Map.Entry<String, List<String>> e : c.getHeaderFields().entrySet()) {
				if (e.getKey() != null && e.getValue() != null && !e.getValue().isEmpty()) {
					h.put(e.getKey(), e.getValue().get(0));
				}
			}
			InputStream in = status >= 400 ? c.getErrorStream() : c.getInputStream();
			byte[] body = in == null ? new byte[0] : read(in);
			return new Response(status, h, body);
		} finally {
			c.disconnect();
		}
	}

	private byte[] read(InputStream in) throws IOException {
		try {
			ByteArrayOutputStream out = new ByteArrayOutputStream();
			byte[] buf = new byte[8192];
			int n;
			while ((n = in.read(buf)) != -1) {
				if (out.size() + n > maxBody) {
					throw new IOException("answer too large");
				}
				out.write(buf, 0, n);
			}
			return out.toByteArray();
		} finally {
			in.close();
		}
	}
}
