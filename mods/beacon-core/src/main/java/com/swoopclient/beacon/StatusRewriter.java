package com.swoopclient.beacon;

import io.netty.buffer.ByteBuf;
import io.netty.channel.ChannelDuplexHandler;
import io.netty.channel.ChannelHandlerContext;
import io.netty.channel.ChannelPromise;

import java.nio.charset.Charset;

/**
 * Sits first in a connection's pipeline, so it sees raw bytes. It reads the
 * handshake to learn whether this is a status ping; if so it adds the
 * {@code swoop} field to the status response, then removes itself. Any other
 * connection (login, legacy ping) removes it immediately, so play traffic never
 * passes through it.
 *
 * <p>Works on the wire format, which hasn't changed since 1.7, so one jar
 * supports every server version.
 */
public final class StatusRewriter extends ChannelDuplexHandler {
	public static final String NAME = "swoop_beacon";
	private static final Charset UTF8 = Charset.forName("UTF-8");
	private static final int STATUS_RESPONSE_ID = 0x00;

	private final Settings settings;
	private boolean handshakeSeen;
	/**
	 * A length prefix written on its own. Proxies (Velocity) write a frame as two buffers,
	 * the length and then the packet, so the length is held until the packet arrives.
	 */
	private ByteBuf pendingLength;
	private ChannelPromise pendingPromise;

	/** Supplies the current {@code swoop} JSON (it can change on /swoop reload). */
	public interface Settings {
		String swoopJson();
	}

	public StatusRewriter(Settings settings) {
		this.settings = settings;
	}

	@Override
	public void channelRead(ChannelHandlerContext ctx, Object msg) throws Exception {
		boolean done = false;
		if (!handshakeSeen && msg instanceof ByteBuf) {
			handshakeSeen = true;
			done = nextState((ByteBuf) msg) != 1;
		}
		ctx.fireChannelRead(msg);
		if (done) {
			ctx.pipeline().remove(this);
		}
	}

	@Override
	public void write(ChannelHandlerContext ctx, Object msg, ChannelPromise promise) throws Exception {
		if (!handshakeSeen || !(msg instanceof ByteBuf)) {
			ctx.write(msg, promise);
			return;
		}
		ByteBuf buf = (ByteBuf) msg;
		if (pendingLength != null) {
			ByteBuf length = pendingLength;
			ChannelPromise lengthPromise = pendingPromise;
			pendingLength = null;
			pendingPromise = null;
			ByteBuf joined = ctx.alloc().buffer(length.readableBytes() + buf.readableBytes());
			joined.writeBytes(length, length.readerIndex(), length.readableBytes());
			joined.writeBytes(buf, buf.readerIndex(), buf.readableBytes());
			ByteBuf rewritten = rewrite(joined, settings.swoopJson());
			joined.release();
			if (rewritten != null) {
				length.release();
				buf.release();
				ChannelPromise both = ctx.newPromise();
				both.addListener(f -> {
					if (f.isSuccess()) {
						lengthPromise.trySuccess();
						promise.trySuccess();
					} else {
						lengthPromise.tryFailure(f.cause());
						promise.tryFailure(f.cause());
					}
				});
				ctx.write(rewritten, both);
				ctx.pipeline().remove(this);
				return;
			}
			ctx.write(length, lengthPromise);
			ctx.write(buf, promise);
			return;
		}
		ByteBuf rewritten = rewrite(buf, settings.swoopJson());
		if (rewritten != null) {
			buf.release();
			ctx.write(rewritten, promise);
			ctx.pipeline().remove(this);
			return;
		}
		if (isLoneLength(buf)) {
			pendingLength = buf;
			pendingPromise = promise;
			return;
		}
		ctx.write(msg, promise);
	}

	@Override
	public void flush(ChannelHandlerContext ctx) throws Exception {
		releasePending(ctx, true);
		ctx.flush();
	}

	@Override
	public void handlerRemoved(ChannelHandlerContext ctx) throws Exception {
		releasePending(ctx, true);
	}

	private void releasePending(ChannelHandlerContext ctx, boolean write) {
		if (pendingLength != null) {
			ByteBuf length = pendingLength;
			ChannelPromise lengthPromise = pendingPromise;
			pendingLength = null;
			pendingPromise = null;
			if (write) {
				ctx.write(length, lengthPromise);
			} else {
				length.release();
			}
		}
	}

	/** A buffer holding nothing but one complete VarInt (a frame's length, written separately). */
	static boolean isLoneLength(ByteBuf buf) {
		int n = buf.readableBytes();
		if (n < 1 || n > 3) {
			return false;
		}
		ByteBuf b = buf.duplicate();
		try {
			int value = readVarInt(b);
			return value > 0 && !b.isReadable();
		} catch (IndexOutOfBoundsException | IllegalStateException e) {
			return false;
		}
	}

	/**
	 * The handshake's "next state" (1 = status, 2 = login), or -1 if this isn't a
	 * modern handshake (e.g. the pre-1.7 0xFE ping) or it arrived split up.
	 * Doesn't consume the buffer.
	 */
	static int nextState(ByteBuf buf) {
		ByteBuf b = buf.duplicate();
		try {
			if (b.readableBytes() > 0 && b.getUnsignedByte(b.readerIndex()) == 0xFE) {
				return -1;
			}
			int length = readVarInt(b);
			if (length <= 0 || b.readableBytes() < length) {
				return -1;
			}
			if (readVarInt(b) != 0x00) {
				return -1;
			}
			readVarInt(b); // protocol version
			int hostLength = readVarInt(b);
			if (hostLength < 0 || hostLength > 1024) {
				return -1;
			}
			b.skipBytes(hostLength + 2); // host + port
			return readVarInt(b);
		} catch (IndexOutOfBoundsException | IllegalStateException e) {
			return -1;
		}
	}

	/**
	 * If {@code frame} is a framed status response, a new frame with
	 * {@code "swoop":<json>} added; otherwise null. Doesn't touch {@code frame}.
	 */
	static ByteBuf rewrite(ByteBuf frame, String swoopJson) {
		ByteBuf b = frame.duplicate();
		try {
			int length = readVarInt(b);
			if (length != b.readableBytes() || readVarInt(b) != STATUS_RESPONSE_ID) {
				return null;
			}
			int jsonLength = readVarInt(b);
			if (jsonLength != b.readableBytes()) {
				return null;
			}
			byte[] bytes = new byte[jsonLength];
			b.readBytes(bytes);
			String json = new String(bytes, UTF8).trim();
			if (!json.startsWith("{") || !json.endsWith("}") || json.contains("\"swoop\":")) {
				return null;
			}
			String body = json.substring(1, json.length() - 1).trim();
			String out = "{" + body + (body.isEmpty() ? "" : ",") + "\"swoop\":" + swoopJson + "}";
			byte[] outBytes = out.getBytes(UTF8);

			ByteBuf payload = frame.alloc().buffer(outBytes.length + 8);
			writeVarInt(payload, STATUS_RESPONSE_ID);
			writeVarInt(payload, outBytes.length);
			payload.writeBytes(outBytes);
			ByteBuf result = frame.alloc().buffer(payload.readableBytes() + 5);
			writeVarInt(result, payload.readableBytes());
			result.writeBytes(payload);
			payload.release();
			return result;
		} catch (IndexOutOfBoundsException | IllegalStateException e) {
			return null;
		}
	}

	static int readVarInt(ByteBuf buf) {
		int value = 0;
		for (int i = 0; i < 5; i++) {
			byte b = buf.readByte();
			value |= (b & 0x7F) << (7 * i);
			if ((b & 0x80) == 0) {
				return value;
			}
		}
		throw new IllegalStateException("VarInt too long");
	}

	static void writeVarInt(ByteBuf buf, int value) {
		while ((value & ~0x7F) != 0) {
			buf.writeByte((value & 0x7F) | 0x80);
			value >>>= 7;
		}
		buf.writeByte(value);
	}
}
