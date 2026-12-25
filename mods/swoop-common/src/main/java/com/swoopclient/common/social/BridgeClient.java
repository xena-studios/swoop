package com.swoopclient.common.social;

import com.google.gson.JsonElement;
import com.google.gson.JsonNull;
import com.google.gson.JsonObject;
import com.swoopclient.common.SafeJson;

import java.io.BufferedInputStream;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.net.Socket;
import java.nio.charset.Charset;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ConcurrentLinkedQueue;
import java.util.concurrent.LinkedBlockingQueue;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicInteger;

/**
 * The game's end of the launcher's bridge (docs/core-social.md, "The bridge"): a loopback socket
 * to the port in {@code swoop/bridge.json}, lines of JSON both ways. Runs on its own daemon
 * threads; reconnects every 5 seconds while the bridge file is there, reading it again each time.
 * Nothing is treated as connected until the launcher's {@code welcome}. Every method here returns
 * at once; lines go out through a queue.
 */
public final class BridgeClient {
	public static final int PROTOCOL = 1;
	public static final int MAX_LINE = 64 * 1024;
	public static final long RETRY_MS = 5000;
	static final long PING_EVERY_MS = 30000;
	/** Events kept for a mod that hasn't ticked; older ones are dropped. */
	static final int MAX_EVENTS = 256;
	static final String NO_LAUNCHER = "Swoop's launcher isn't reachable.";

	private static final Charset UTF8 = Charset.forName("UTF-8");

	/** The answer to a request that has no other result ({@code reply}, {@code invite}). */
	public interface Result {
		void done(boolean ok, String error);
	}

	private final File gameDir;
	private final String client;
	private final long retryMs;
	private final ConcurrentLinkedQueue<SocialEvent> events = new ConcurrentLinkedQueue<SocialEvent>();
	private final AtomicInteger eventCount = new AtomicInteger();
	private final Map<String, Object> pending = new ConcurrentHashMap<String, Object>();
	private final AtomicInteger refs = new AtomicInteger();
	private final Object sockLock = new Object();

	private volatile boolean running;
	private volatile boolean welcomed;
	private volatile Thread thread;
	private volatile LinkedBlockingQueue<String> out;
	private volatile Socket socket;
	/** The server last reported; sent again after every welcome. Empty string: none. */
	private volatile String server = "";

	public BridgeClient(File gameDir, String client) {
		this(gameDir, client, RETRY_MS);
	}

	BridgeClient(File gameDir, String client, long retryMs) {
		this.gameDir = gameDir;
		this.client = client;
		this.retryMs = retryMs;
	}

	public void start() {
		if (running) {
			return;
		}
		running = true;
		Thread t = new Thread(new Runnable() {
			@Override
			public void run() {
				loop();
			}
		}, "Swoop bridge");
		t.setDaemon(true);
		thread = t;
		t.start();
	}

	public void stop() {
		running = false;
		Thread t = thread;
		thread = null;
		closeSocket();
		if (t != null) {
			t.interrupt();
		}
	}

	/** Whether the launcher has welcomed this game. */
	public boolean connected() {
		return welcomed;
	}

	/** Everything that arrived since the last call, oldest first. */
	public List<SocialEvent> drain() {
		List<SocialEvent> list = new ArrayList<SocialEvent>();
		SocialEvent e;
		while ((e = events.poll()) != null) {
			eventCount.decrementAndGet();
			list.add(e);
		}
		return list;
	}

	/** Asks the launcher to accept an invite; it answers with the server to join. */
	public void acceptInvite(String inviteId, JoinHandler handler) {
		JsonObject o = new JsonObject();
		o.addProperty("type", "accept_invite");
		o.addProperty("id", inviteId);
		request(o, handler);
	}

	/** Sends a friend a message, through the launcher. */
	public void reply(String friendUuid, String text, Result result) {
		JsonObject o = new JsonObject();
		o.addProperty("type", "reply");
		o.addProperty("to", friendUuid);
		o.addProperty("text", text);
		request(o, result);
	}

	/** Invites a friend to the server the game is on, through the launcher. */
	public void invite(String friendUuid, Result result) {
		JsonObject o = new JsonObject();
		o.addProperty("type", "invite");
		o.addProperty("to", friendUuid);
		request(o, result);
	}

	/** Shows friends the emote you played. Nothing is answered; without the launcher only you see it. */
	public void emote(String id) {
		if (!welcomed) {
			return;
		}
		JsonObject o = new JsonObject();
		o.addProperty("type", "emote");
		o.addProperty("id", id);
		send(o);
	}

	/** The server the game joined, or null when it left one. Repeated after a reconnect. */
	public void reportServer(String address) {
		String a = address == null ? "" : address.trim();
		if (a.equals(server)) {
			return;
		}
		server = a;
		if (welcomed) {
			sendServer();
		}
	}

	/** For tests: an event as if the launcher had sent it. */
	void offer(SocialEvent e) {
		queueEvent(e);
	}

	// ---------- Requests ----------

	private void request(JsonObject o, Object callback) {
		if (!welcomed) {
			fail(callback, NO_LAUNCHER);
			return;
		}
		String ref = Integer.toString(refs.incrementAndGet());
		o.addProperty("ref", ref);
		if (callback != null) {
			pending.put(ref, callback);
		}
		if (!send(o)) {
			Object cb = pending.remove(ref);
			fail(cb, NO_LAUNCHER);
		}
	}

	private static void fail(Object callback, String message) {
		try {
			if (callback instanceof JoinHandler) {
				((JoinHandler) callback).failed(message);
			} else if (callback instanceof Result) {
				((Result) callback).done(false, message);
			}
		} catch (RuntimeException e) {
			// a mod's handler threw; nothing to do
		}
	}

	private void failAllPending() {
		for (String ref : new ArrayList<String>(pending.keySet())) {
			fail(pending.remove(ref), NO_LAUNCHER);
		}
	}

	private boolean send(JsonObject o) {
		LinkedBlockingQueue<String> q = out;
		return q != null && q.offer(o.toString());
	}

	private void sendServer() {
		JsonObject o = new JsonObject();
		o.addProperty("type", "server");
		String s = server;
		if (s.isEmpty()) {
			o.add("address", JsonNull.INSTANCE);
		} else {
			o.addProperty("address", s);
		}
		send(o);
	}

	// ---------- The connection ----------

	private void loop() {
		while (running) {
			BridgeFile bf = BridgeFile.read(gameDir);
			if (bf != null) {
				try {
					session(bf);
				} catch (IOException e) {
					// the launcher went away or refused us: try again later
				} catch (RuntimeException e) {
					// a bad line: drop the connection and start over
				} finally {
					welcomed = false;
					out = null;
					closeSocket();
					failAllPending();
				}
			}
			if (!running) {
				return;
			}
			try {
				Thread.sleep(retryMs);
			} catch (InterruptedException e) {
				return;
			}
		}
	}

	private void session(BridgeFile bf) throws IOException {
		Socket s = new Socket();
		synchronized (sockLock) {
			socket = s;
		}
		s.connect(new InetSocketAddress(InetAddress.getByName("127.0.0.1"), bf.port()), 2000);
		s.setTcpNoDelay(true);
		final OutputStream os = s.getOutputStream();
		final LinkedBlockingQueue<String> q = new LinkedBlockingQueue<String>(1024);
		JsonObject hello = new JsonObject();
		hello.addProperty("type", "hello");
		hello.addProperty("token", bf.token());
		hello.addProperty("protocol", PROTOCOL);
		hello.addProperty("client", client == null ? "swoop-core" : client);
		q.offer(hello.toString());
		out = q;
		Thread writer = new Thread(new Runnable() {
			@Override
			public void run() {
				write(os, q);
			}
		}, "Swoop bridge writer");
		writer.setDaemon(true);
		writer.start();
		try {
			InputStream in = new BufferedInputStream(s.getInputStream());
			String line;
			while (running && (line = readLine(in)) != null) {
				handle(line);
			}
		} finally {
			writer.interrupt();
		}
	}

	private void write(OutputStream os, LinkedBlockingQueue<String> q) {
		long lastPing = System.currentTimeMillis();
		try {
			while (!Thread.currentThread().isInterrupted()) {
				String line = q.poll(1, TimeUnit.SECONDS);
				long now = System.currentTimeMillis();
				if (line == null) {
					if (welcomed && now - lastPing >= PING_EVERY_MS) {
						line = "{\"type\":\"ping\"}";
					} else {
						continue;
					}
				}
				lastPing = now;
				os.write((line + "\n").getBytes(UTF8));
				os.flush();
			}
		} catch (InterruptedException e) {
			// the connection ended
		} catch (IOException e) {
			closeSocket();
		}
	}

	private void handle(String line) {
		JsonElement parsed = SafeJson.parse(line, MAX_LINE);
		if (parsed == null || !parsed.isJsonObject()) {
			return;
		}
		JsonObject o = parsed.getAsJsonObject();
		String type = SocialEvent.str(o.get("type"));
		if (type == null) {
			return;
		}
		if (type.equals("welcome")) {
			welcomed = true;
			if (!server.isEmpty()) {
				sendServer();
			}
		}
		if (!welcomed) {
			return; // nothing counts before welcome
		}
		if (type.equals("result") || type.equals("join")) {
			String ref = SocialEvent.str(o.get("ref"));
			Object cb = ref == null ? null : pending.remove(ref);
			if (cb != null) {
				answer(cb, type, o);
			}
			return;
		}
		SocialEvent e = SocialEvent.parse(o);
		if (e != null) {
			queueEvent(e);
		}
	}

	private static void answer(Object cb, String type, JsonObject o) {
		try {
			String server = SocialEvent.str(o.get("server"));
			if (type.equals("join") && server != null) {
				if (cb instanceof JoinHandler) {
					((JoinHandler) cb).join(server);
				} else if (cb instanceof Result) {
					((Result) cb).done(true, null);
				}
				return;
			}
			JsonElement ok = o.get("ok");
			boolean good = ok != null && ok.isJsonPrimitive() && ok.getAsJsonPrimitive().isBoolean() && ok.getAsBoolean();
			String error = SocialEvent.str(o.get("error"));
			if (cb instanceof Result) {
				((Result) cb).done(good, good ? null : error == null ? "That didn't work." : error);
			} else if (cb instanceof JoinHandler) {
				((JoinHandler) cb).failed(error == null ? "That invite can't be accepted." : error);
			}
		} catch (RuntimeException e) {
			// a mod's handler threw
		}
	}

	private void queueEvent(SocialEvent e) {
		events.add(e);
		if (eventCount.incrementAndGet() > MAX_EVENTS) {
			if (events.poll() != null) {
				eventCount.decrementAndGet();
			}
		}
	}

	private void closeSocket() {
		synchronized (sockLock) {
			if (socket != null) {
				try {
					socket.close();
				} catch (IOException e) {
					// already closed
				}
				socket = null;
			}
		}
	}

	/** One line, without its newline; null at the end of the stream. Lines over 64 KiB end the connection. */
	static String readLine(InputStream in) throws IOException {
		ByteArrayOutputStream b = new ByteArrayOutputStream();
		int c;
		while ((c = in.read()) != -1) {
			if (c == '\n') {
				return trimCr(b);
			}
			if (b.size() >= MAX_LINE) {
				throw new IOException("line too long");
			}
			b.write(c);
		}
		return b.size() == 0 ? null : trimCr(b);
	}

	private static String trimCr(ByteArrayOutputStream b) {
		String s = new String(b.toByteArray(), UTF8);
		return s.endsWith("\r") ? s.substring(0, s.length() - 1) : s;
	}
}
