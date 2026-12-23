package com.swoopclient.beacon;

import io.netty.buffer.ByteBuf;
import io.netty.buffer.Unpooled;
import io.netty.channel.embedded.EmbeddedChannel;
import org.junit.jupiter.api.Test;

import java.nio.charset.Charset;

import static org.junit.jupiter.api.Assertions.*;

class StatusRewriterTest {
	private static final Charset UTF8 = Charset.forName("UTF-8");
	private static final String SWOOP = "{\"v\":1,\"game\":\"1.8.9\"}";

	private static ByteBuf handshake(int nextState) {
		ByteBuf body = Unpooled.buffer();
		StatusRewriter.writeVarInt(body, 0x00);
		StatusRewriter.writeVarInt(body, 47);
		byte[] host = "localhost".getBytes(UTF8);
		StatusRewriter.writeVarInt(body, host.length);
		body.writeBytes(host);
		body.writeShort(25565);
		StatusRewriter.writeVarInt(body, nextState);
		ByteBuf frame = Unpooled.buffer();
		StatusRewriter.writeVarInt(frame, body.readableBytes());
		frame.writeBytes(body);
		// Status request usually arrives in the same read.
		if (nextState == 1) {
			frame.writeBytes(new byte[] {0x01, 0x00});
		}
		return frame;
	}

	private static ByteBuf statusFrame(String json) {
		byte[] bytes = json.getBytes(UTF8);
		ByteBuf payload = Unpooled.buffer();
		StatusRewriter.writeVarInt(payload, 0x00);
		StatusRewriter.writeVarInt(payload, bytes.length);
		payload.writeBytes(bytes);
		ByteBuf frame = Unpooled.buffer();
		StatusRewriter.writeVarInt(frame, payload.readableBytes());
		frame.writeBytes(payload);
		return frame;
	}

	private static String readStatus(ByteBuf frame) {
		int length = StatusRewriter.readVarInt(frame);
		assertEquals(frame.readableBytes(), length, "frame length");
		assertEquals(0, StatusRewriter.readVarInt(frame));
		byte[] bytes = new byte[StatusRewriter.readVarInt(frame)];
		frame.readBytes(bytes);
		assertEquals(0, frame.readableBytes());
		return new String(bytes, UTF8);
	}

	private static EmbeddedChannel channel() {
		return new EmbeddedChannel(new StatusRewriter(() -> SWOOP));
	}

	@Test
	void addsSwoopToStatusPings() {
		EmbeddedChannel ch = channel();
		ch.writeInbound(handshake(1));
		assertNotNull(ch.pipeline().get(StatusRewriter.class), "stays for the response");
		ch.writeOutbound(statusFrame("{\"version\":{\"name\":\"Paper 1.8.8\",\"protocol\":47},\"description\":\"é\"}"));
		String json = readStatus((ByteBuf) ch.readOutbound());
		assertEquals("{\"version\":{\"name\":\"Paper 1.8.8\",\"protocol\":47},\"description\":\"é\",\"swoop\":" + SWOOP + "}", json);
		assertNull(ch.pipeline().get(StatusRewriter.class), "removes itself afterwards");
	}

	/** Velocity writes a frame's length and its packet as two buffers. */
	@Test
	void addsSwoopWhenLengthIsWrittenSeparately() {
		EmbeddedChannel ch = channel();
		ch.writeInbound(handshake(1));
		ByteBuf frame = statusFrame("{\"description\":\"hi\"}");
		int lengthBytes = frame.readableBytes() - StatusRewriter.readVarInt(frame.duplicate());
		ByteBuf length = frame.readSlice(lengthBytes).retain();
		ByteBuf payload = frame.readSlice(frame.readableBytes()).retain();
		frame.release();
		ch.writeOutbound(length, payload);
		ByteBuf out = (ByteBuf) ch.readOutbound();
		assertTrue(readStatus(out).contains("\"swoop\":" + SWOOP));
		assertNull(ch.readOutbound());
		assertNull(ch.pipeline().get(StatusRewriter.class));
	}

	@Test
	void leavesLoginConnectionsAlone() {
		EmbeddedChannel ch = channel();
		ByteBuf hs = handshake(2);
		ch.writeInbound(hs);
		assertNull(ch.pipeline().get(StatusRewriter.class));
		ByteBuf passed = (ByteBuf) ch.readInbound();
		assertEquals(0, passed.readerIndex(), "inbound bytes are not consumed");
	}

	@Test
	void leavesLegacyPingsAlone() {
		EmbeddedChannel ch = channel();
		ch.writeInbound(Unpooled.wrappedBuffer(new byte[] {(byte) 0xFE, 0x01}));
		assertNull(ch.pipeline().get(StatusRewriter.class));
	}

	@Test
	void ignoresOtherPackets() {
		ByteBuf pong = Unpooled.buffer();
		pong.writeBytes(new byte[] {0x09, 0x01, 0, 0, 0, 0, 0, 0, 0, 42});
		assertNull(StatusRewriter.rewrite(pong, SWOOP));
		assertNull(StatusRewriter.rewrite(statusFrame("{\"swoop\":{}}"), SWOOP), "already has the field");
		assertNull(StatusRewriter.rewrite(statusFrame("not json"), SWOOP));
	}

	@Test
	void largeResponsesKeepCorrectFraming() {
		StringBuilder favicon = new StringBuilder();
		for (int i = 0; i < 20000; i++) {
			favicon.append('A');
		}
		String json = "{\"favicon\":\"data:image/png;base64," + favicon + "\"}";
		ByteBuf out = StatusRewriter.rewrite(statusFrame(json), SWOOP);
		assertTrue(readStatus(out).endsWith(",\"swoop\":" + SWOOP + "}"));
	}

	@Test
	void infoValidation() {
		assertEquals("{\"v\":1}", SwoopInfo.of("", "", "", "").json);
		SwoopInfo full = SwoopInfo.of("1.8.9", "legacy-fabric", "https://x/p.mrpack", "ABCDEF0123456789ABCDEF0123456789ABCDEF01");
		assertEquals("{\"v\":1,\"game\":\"1.8.9\",\"loader\":\"legacy-fabric\",\"pack\":{\"url\":\"https://x/p.mrpack\",\"sha1\":\"abcdef0123456789abcdef0123456789abcdef01\"}}", full.json);
		assertTrue(full.warnings.isEmpty());

		SwoopInfo bad = SwoopInfo.of("1.8.9\"", "forge", "https://x/p.mrpack", "nope");
		assertEquals("{\"v\":1,\"game\":\"1.8.9\\\"\"}", bad.json);
		assertTrue(bad.warnings.contains("loader"));
		assertTrue(bad.warnings.contains("sha1"));
	}
}
