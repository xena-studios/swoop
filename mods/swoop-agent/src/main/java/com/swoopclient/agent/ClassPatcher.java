package com.swoopclient.agent;

import java.io.ByteArrayOutputStream;
import java.io.DataOutputStream;
import java.io.IOException;
import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;

/**
 * Rewrites one method of a class file and copies everything else byte for byte: makes it do
 * nothing, or call a method of ours instead. Small enough not to need ASM.
 */
final class ClassPatcher {
	private ClassPatcher() {}

	/**
	 * Every non-native method called {@code methodName} that returns void does nothing. The patched
	 * class, or null when it has no such method.
	 */
	static byte[] emptyVoidMethods(byte[] cls, String methodName) {
		return patch(cls, methodName, null, null);
	}

	/**
	 * A static void method taking one argument, {@code desc}, makes a {@code handler} and passes it
	 * the class it's in and the argument, and does nothing else. The patched class, or null when it
	 * has no such method.
	 *
	 * @param handler a {@link java.util.function.BiConsumer} in the boot class loader, with a
	 *     constructor taking nothing. It's asked for there by name: a mod loader's class loader can
	 *     refuse to find it.
	 */
	static byte[] callInstead(byte[] cls, String methodName, String desc, String handler) {
		return patch(cls, methodName, desc, handler);
	}

	private static byte[] patch(byte[] cls, String methodName, String methodDesc, String handler) {
		ByteBuffer in = ByteBuffer.wrap(cls);
		if (in.getInt() != 0xCAFEBABE) {
			throw new IllegalArgumentException("not a class file");
		}
		in.getShort(); // minor
		in.getShort(); // major
		int cpCount = in.getShort() & 0xFFFF;
		String[] utf8 = new String[cpCount];
		for (int i = 1; i < cpCount; i++) {
			int tag = in.get() & 0xFF;
			switch (tag) {
				case 1: {
					int len = in.getShort() & 0xFFFF;
					byte[] b = new byte[len];
					in.get(b);
					// Modified UTF-8; method names and descriptors here are plain ASCII.
					utf8[i] = new String(b, StandardCharsets.UTF_8);
					break;
				}
				case 3: case 4: in.position(in.position() + 4); break;
				case 5: case 6: in.position(in.position() + 8); i++; break;
				case 7: case 8: case 16: case 19: case 20: in.position(in.position() + 2); break;
				case 9: case 10: case 11: case 12: case 17: case 18: in.position(in.position() + 4); break;
				case 15: in.position(in.position() + 3); break;
				default: throw new IllegalArgumentException("unknown constant pool tag " + tag);
			}
		}
		int poolEnd = in.position();
		in.getShort(); // access
		int thisClass = in.getShort() & 0xFFFF;
		in.getShort(); // super
		int interfaces = in.getShort() & 0xFFFF;
		in.position(in.position() + 2 * interfaces);
		skipMembers(in); // fields

		int methodsStart = in.position();
		ByteArrayOutputStream bytes = new ByteArrayOutputStream(cls.length);
		DataOutputStream out = new DataOutputStream(bytes);
		boolean changed = false;
		try {
			byte[] body = {(byte) 0xB1}; // return
			Pool pool = new Pool(cpCount);
			if (handler != null) {
				body = callHandler(pool, handler, thisClass, methodDesc.equals("(Z)V"));
			}
			out.write(cls, 0, 8);
			out.writeShort(pool.count);
			out.write(cls, 10, poolEnd - 10);
			pool.bytes.writeTo(out);
			out.write(cls, poolEnd, methodsStart - poolEnd);
			int methods = in.getShort() & 0xFFFF;
			out.writeShort(methods);
			for (int m = 0; m < methods; m++) {
				int access = in.getShort() & 0xFFFF;
				int name = in.getShort() & 0xFFFF;
				int desc = in.getShort() & 0xFFFF;
				int attrs = in.getShort() & 0xFFFF;
				out.writeShort(access);
				out.writeShort(name);
				out.writeShort(desc);
				out.writeShort(attrs);
				boolean target = methodName.equals(utf8[name]) && utf8[desc] != null
						&& (methodDesc == null ? utf8[desc].endsWith(")V") : methodDesc.equals(utf8[desc]));
				for (int a = 0; a < attrs; a++) {
					int attrName = in.getShort() & 0xFFFF;
					int len = in.getInt();
					int start = in.position();
					if (target && "Code".equals(utf8[attrName])) {
						in.getShort(); // max_stack
						int maxLocals = in.getShort() & 0xFFFF;
						out.writeShort(attrName);
						out.writeInt(12 + body.length);
						out.writeShort(3);
						out.writeShort(maxLocals);
						out.writeInt(body.length);
						out.write(body);
						out.writeShort(0); // exception table
						out.writeShort(0); // attributes (line numbers, stack map: not needed)
						changed = true;
					} else {
						out.writeShort(attrName);
						out.writeInt(len);
						out.write(cls, start, len);
					}
					in.position(start + len);
				}
			}
			out.write(cls, in.position(), cls.length - in.position()); // class attributes
			out.flush();
		} catch (IOException e) {
			throw new IllegalStateException(e);
		}
		return changed ? bytes.toByteArray() : null;
	}

	/** {@code ((BiConsumer) Class.forName(handler, true, null).newInstance()).accept(thisClass, argument)} */
	private static byte[] callHandler(Pool pool, String handler, int thisClass, boolean isBoolean)
			throws IOException {
		ByteArrayOutputStream bytes = new ByteArrayOutputStream();
		DataOutputStream code = new DataOutputStream(bytes);
		code.writeByte(0x13); // ldc_w
		code.writeShort(pool.string(handler));
		code.writeByte(0x04); // iconst_1
		code.writeByte(0x01); // aconst_null: the boot loader
		code.writeByte(0xB8); // invokestatic
		code.writeShort(pool.method(10, "java/lang/Class", "forName",
				"(Ljava/lang/String;ZLjava/lang/ClassLoader;)Ljava/lang/Class;"));
		code.writeByte(0xB6); // invokevirtual
		code.writeShort(pool.method(10, "java/lang/Class", "newInstance", "()Ljava/lang/Object;"));
		code.writeByte(0xC0); // checkcast
		code.writeShort(pool.cls("java/util/function/BiConsumer"));
		code.writeByte(0x13); // ldc_w
		code.writeShort(thisClass);
		if (isBoolean) {
			code.writeByte(0x1A); // iload_0
			code.writeByte(0xB8); // invokestatic
			code.writeShort(pool.method(10, "java/lang/Boolean", "valueOf", "(Z)Ljava/lang/Boolean;"));
		} else {
			code.writeByte(0x2A); // aload_0
		}
		code.writeByte(0xB9); // invokeinterface
		code.writeShort(pool.method(11, "java/util/function/BiConsumer", "accept",
				"(Ljava/lang/Object;Ljava/lang/Object;)V"));
		code.writeByte(3);
		code.writeByte(0);
		code.writeByte(0xB1); // return
		return bytes.toByteArray();
	}

	/** Entries to add after a class's own constant pool. Each method returns the entry's index. */
	private static final class Pool {
		final ByteArrayOutputStream bytes = new ByteArrayOutputStream();
		private final DataOutputStream out = new DataOutputStream(bytes);
		int count;

		Pool(int count) {
			this.count = count;
		}

		int utf8(String text) throws IOException {
			out.writeByte(1);
			out.writeUTF(text);
			return count++;
		}

		int string(String text) throws IOException {
			return entry(8, utf8(text));
		}

		int cls(String name) throws IOException {
			return entry(7, utf8(name));
		}

		/** Tag 10 for a class's method, 11 for an interface's. */
		int method(int tag, String owner, String name, String desc) throws IOException {
			return entry(tag, cls(owner), entry(12, utf8(name), utf8(desc)));
		}

		private int entry(int tag, int... parts) throws IOException {
			out.writeByte(tag);
			for (int part : parts) {
				out.writeShort(part);
			}
			return count++;
		}
	}

	private static void skipMembers(ByteBuffer in) {
		int count = in.getShort() & 0xFFFF;
		for (int i = 0; i < count; i++) {
			in.position(in.position() + 6);
			int attrs = in.getShort() & 0xFFFF;
			for (int a = 0; a < attrs; a++) {
				in.getShort();
				int len = in.getInt();
				in.position(in.position() + len);
			}
		}
	}
}
