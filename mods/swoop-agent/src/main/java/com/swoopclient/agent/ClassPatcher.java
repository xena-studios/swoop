package com.swoopclient.agent;

import java.io.ByteArrayOutputStream;
import java.io.DataOutputStream;
import java.io.IOException;
import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;

/**
 * Rewrites a class file so every non-native method with a given name that returns void does
 * nothing: its Code attribute becomes a single {@code return}. Everything else is copied byte for
 * byte. Small enough not to need ASM.
 */
final class ClassPatcher {
	private ClassPatcher() {}

	/** The patched class, or null when it has no such method. */
	static byte[] emptyVoidMethods(byte[] cls, String methodName) {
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
		in.position(in.position() + 6); // access, this, super
		int interfaces = in.getShort() & 0xFFFF;
		in.position(in.position() + 2 * interfaces);
		skipMembers(in); // fields

		int methodsStart = in.position();
		ByteArrayOutputStream bytes = new ByteArrayOutputStream(cls.length);
		bytes.write(cls, 0, methodsStart);
		DataOutputStream out = new DataOutputStream(bytes);
		boolean changed = false;
		try {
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
						&& utf8[desc].endsWith(")V");
				for (int a = 0; a < attrs; a++) {
					int attrName = in.getShort() & 0xFFFF;
					int len = in.getInt();
					int start = in.position();
					if (target && "Code".equals(utf8[attrName])) {
						in.getShort(); // max_stack
						int maxLocals = in.getShort() & 0xFFFF;
						out.writeShort(attrName);
						out.writeInt(13); // max_stack 2, max_locals 2, code_length 4, code 1, two counts 2+2
						out.writeShort(0);
						out.writeShort(maxLocals);
						out.writeInt(1);
						out.writeByte(0xB1); // return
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
