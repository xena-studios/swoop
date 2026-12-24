package com.swoopclient.common.social;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.google.gson.JsonObject;
import com.google.gson.JsonParser;

import java.io.BufferedReader;
import java.io.ByteArrayInputStream;
import java.io.File;
import java.io.IOException;
import java.io.InputStreamReader;
import java.io.OutputStream;
import java.net.InetAddress;
import java.net.ServerSocket;
import java.net.Socket;
import java.nio.charset.Charset;
import java.nio.file.Files;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.concurrent.ArrayBlockingQueue;
import java.util.concurrent.BlockingQueue;
import java.util.concurrent.TimeUnit;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

class BridgeTest {
	static final Charset UTF8 = Charset.forName("UTF-8");
	static final String TOKEN = "0123456789abcdef0123456789abcdef";
	static final String ROOK = "853c80ef3c3749fdaa49938b674adae6";
	static final String ME = "069a79f444e94726a5befca90e38aaf5";

	@TempDir
	File game;

	@Test
	void parsesTheBridgeFile() {
		BridgeFile f = BridgeFile.parse("{\"version\":1,\"port\":51234,\"token\":\"" + TOKEN
				+ "\",\"api\":\"https://api.swoopclient.com\",\"player\":\"069A79F4-44E9-4726-A5BE-FCA90E38AAF5\"}");
		assertNotNull(f);
		assertEquals(51234, f.port());
		assertEquals(TOKEN, f.token());
		assertEquals("https://api.swoopclient.com", f.api());
		assertEquals(ME, f.player());
		assertNull(BridgeFile.parse(null));
		assertNull(BridgeFile.parse("nope"));
		assertNull(BridgeFile.parse("[]"));
		char[] deep = new char[60000];
		Arrays.fill(deep, '[');
		assertNull(BridgeFile.parse(new String(deep)));
		assertNull(BridgeFile.parse("{\"version\":1,\"port\":0,\"token\":\"" + TOKEN + "\"}"));
		assertNull(BridgeFile.parse("{\"version\":1,\"port\":70000,\"token\":\"" + TOKEN + "\"}"));
		assertNull(BridgeFile.parse("{\"version\":1,\"port\":5,\"token\":\"short\"}"));
		assertNull(BridgeFile.parse("{\"port\":5,\"token\":\"" + TOKEN + "\"}"));
		// An address that isn't http(s) is ignored, the rest still works.
		BridgeFile odd = BridgeFile.parse("{\"version\":1,\"port\":5,\"token\":\"" + TOKEN + "\",\"api\":\"file:///etc\"}");
		assertNull(odd.api());
		assertNull(BridgeFile.read(game));
	}

	@Test
	void readsLinesWithACap() throws IOException {
		assertEquals("a", BridgeClient.readLine(new ByteArrayInputStream("a\r\nb".getBytes(UTF8))));
		assertNull(BridgeClient.readLine(new ByteArrayInputStream(new byte[0])));
		byte[] big = new byte[BridgeClient.MAX_LINE + 10];
		Arrays.fill(big, (byte) 'x');
		try {
			BridgeClient.readLine(new ByteArrayInputStream(big));
			throw new AssertionError("should refuse");
		} catch (IOException expected) {
			// good
		}
	}

	/** A pretend launcher: one connection at a time, lines in a queue. */
	static final class Launcher implements AutoCloseable {
		final ServerSocket server;
		final BlockingQueue<JsonObject> received = new ArrayBlockingQueue<JsonObject>(100);
		volatile Socket sock;
		volatile OutputStream out;
		final Thread thread;

		Launcher() throws IOException {
			server = new ServerSocket(0, 5, InetAddress.getByName("127.0.0.1"));
			thread = new Thread(new Runnable() {
				@Override
				public void run() {
					try {
						while (!server.isClosed()) {
							Socket s = server.accept();
							sock = s;
							out = s.getOutputStream();
							BufferedReader r = new BufferedReader(new InputStreamReader(s.getInputStream(), UTF8));
							String line;
							try {
								while ((line = r.readLine()) != null) {
									received.add(new JsonParser().parse(line).getAsJsonObject());
								}
							} catch (IOException e) {
								// closed
							}
						}
					} catch (IOException e) {
						// server closed
					}
				}
			});
			thread.setDaemon(true);
			thread.start();
		}

		int port() {
			return server.getLocalPort();
		}

		JsonObject next() throws InterruptedException {
			JsonObject o = received.poll(5, TimeUnit.SECONDS);
			assertNotNull(o, "the game sent nothing");
			return o;
		}

		void send(String line) throws IOException {
			out.write((line + "\n").getBytes(UTF8));
			out.flush();
		}

		void drop() throws IOException {
			sock.close();
		}

		@Override
		public void close() throws IOException {
			server.close();
			if (sock != null) {
				sock.close();
			}
		}
	}

	void writeBridgeFile(int port) throws IOException {
		File dir = new File(game, "swoop");
		dir.mkdirs();
		Files.write(new File(dir, "bridge.json").toPath(), ("{\"version\":1,\"port\":" + port + ",\"token\":\"" + TOKEN
				+ "\",\"player\":\"" + ME + "\"}").getBytes(UTF8));
	}

	static void waitFor(Check c) throws InterruptedException {
		long end = System.currentTimeMillis() + 5000;
		while (!c.ok()) {
			if (System.currentTimeMillis() > end) {
				throw new AssertionError("timed out");
			}
			Thread.sleep(10);
		}
	}

	interface Check {
		boolean ok();
	}

	@Test
	void talksToTheLauncher() throws Exception {
		try (Launcher l = new Launcher()) {
			writeBridgeFile(l.port());
			BridgeClient c = new BridgeClient(game, "swoop-core test (1.8.9)", 50);
			// Before the launcher answers, requests fail at once.
			final List<String> early = new ArrayList<String>();
			c.acceptInvite("inv_x", new JoinHandler() {
				@Override
				public void join(String server) {
					early.add("join " + server);
				}

				@Override
				public void failed(String message) {
					early.add(message);
				}
			});
			assertEquals(Arrays.asList(BridgeClient.NO_LAUNCHER), early);
			c.reportServer("pvp.example.net");
			c.start();
			try {
				JsonObject hello = l.next();
				assertEquals("hello", hello.get("type").getAsString());
				assertEquals(TOKEN, hello.get("token").getAsString());
				assertEquals(1, hello.get("protocol").getAsInt());
				assertEquals("swoop-core test (1.8.9)", hello.get("client").getAsString());
				assertFalse(c.connected());
				// Anything before welcome is ignored.
				l.send("{\"type\":\"message\",\"id\":\"m0\",\"from\":\"" + ROOK + "\",\"text\":\"early\"}");
				l.send("{\"type\":\"welcome\",\"protocol\":1,\"me\":{\"uuid\":\"" + ME + "\",\"name\":\"Ada\"},"
						+ "\"friends\":[{\"uuid\":\"" + ROOK + "\",\"name\":\"Rook\",\"state\":\"online\"}]}");
				// The server reported before the welcome goes out after it.
				JsonObject server = l.next();
				assertEquals("server", server.get("type").getAsString());
				assertEquals("pvp.example.net", server.get("address").getAsString());
				assertTrue(c.connected());

				l.send("{\"type\":\"presence\",\"uuid\":\"" + ROOK + "\",\"name\":\"Rook\",\"state\":\"in_game\",\"server\":\"mc.example.org\"}");
				l.send("{\"type\":\"message\",\"id\":\"m1\",\"from\":\"" + ROOK + "\",\"name\":\"Rook\",\"text\":\"you on?\",\"at\":5}");
				l.send("{\"type\":\"invite\",\"id\":\"inv_1\",\"from\":\"" + ROOK + "\",\"name\":\"Rook\",\"server\":\"mc.example.org\",\"at\":6}");
				l.send("{\"type\":\"something_new\"}");
				l.send("not json");
				final List<SocialEvent> events = new ArrayList<SocialEvent>();
				waitFor(new Check() {
					@Override
					public boolean ok() {
						events.addAll(c.drain());
						return events.size() >= 4;
					}
				});
				assertEquals(SocialEvent.Type.WELCOME, events.get(0).type());
				assertEquals("Ada", events.get(0).me().name());
				assertEquals(1, events.get(0).friendList().size());
				assertEquals(SocialEvent.Type.PRESENCE, events.get(1).type());
				assertEquals("mc.example.org", events.get(1).friend().server());
				assertEquals("you on?", events.get(2).text());
				assertEquals("inv_1", events.get(3).id());

				// Accepting an invite: the launcher answers with the server to join.
				final BlockingQueue<String> answers = new ArrayBlockingQueue<String>(10);
				JoinHandler h = new JoinHandler() {
					@Override
					public void join(String s) {
						answers.add("join " + s);
					}

					@Override
					public void failed(String message) {
						answers.add("failed " + message);
					}
				};
				c.acceptInvite("inv_1", h);
				JsonObject accept = l.next();
				assertEquals("accept_invite", accept.get("type").getAsString());
				assertEquals("inv_1", accept.get("id").getAsString());
				String ref = accept.get("ref").getAsString();
				l.send("{\"type\":\"join\",\"ref\":\"" + ref + "\",\"server\":\"mc.example.org\"}");
				assertEquals("join mc.example.org", answers.poll(5, TimeUnit.SECONDS));

				c.acceptInvite("inv_old", h);
				JsonObject old = l.next();
				l.send("{\"type\":\"result\",\"ref\":\"" + old.get("ref").getAsString()
						+ "\",\"ok\":false,\"error\":\"That invite has expired.\"}");
				assertEquals("failed That invite has expired.", answers.poll(5, TimeUnit.SECONDS));

				// A reply goes out and comes back as a result.
				final BlockingQueue<String> results = new ArrayBlockingQueue<String>(10);
				c.reply(ROOK, "on my way", new BridgeClient.Result() {
					@Override
					public void done(boolean ok, String error) {
						results.add(ok + " " + error);
					}
				});
				JsonObject reply = l.next();
				assertEquals("reply", reply.get("type").getAsString());
				assertEquals(ROOK, reply.get("to").getAsString());
				assertEquals("on my way", reply.get("text").getAsString());
				l.send("{\"type\":\"result\",\"ref\":\"" + reply.get("ref").getAsString() + "\",\"ok\":true}");
				assertEquals("true null", results.poll(5, TimeUnit.SECONDS));

				c.reportServer(null);
				JsonObject left = l.next();
				assertEquals("server", left.get("type").getAsString());
				assertTrue(left.get("address").isJsonNull());

				// The launcher drops the connection with a request waiting: it fails, then the
				// client comes back by itself and says hello again.
				c.invite(ROOK, new BridgeClient.Result() {
					@Override
					public void done(boolean ok, String error) {
						results.add(ok + " " + error);
					}
				});
				assertEquals("invite", l.next().get("type").getAsString());
				l.drop();
				assertEquals("false " + BridgeClient.NO_LAUNCHER, results.poll(5, TimeUnit.SECONDS));
				waitFor(new Check() {
					@Override
					public boolean ok() {
						return !c.connected();
					}
				});
				JsonObject again = l.next();
				assertEquals("hello", again.get("type").getAsString());
			} finally {
				c.stop();
			}
		}
	}

	@Test
	void noFileMeansNoConnection() throws Exception {
		BridgeClient c = new BridgeClient(game, "x", 20);
		c.start();
		Thread.sleep(100);
		assertFalse(c.connected());
		assertTrue(c.drain().isEmpty());
		c.stop();
	}
}
