package com.swoopclient.beacon;

import io.netty.channel.Channel;
import io.netty.channel.ChannelFuture;
import io.netty.channel.ChannelHandler;
import io.netty.channel.ChannelHandlerContext;
import io.netty.channel.ChannelInboundHandlerAdapter;
import io.netty.channel.ServerChannel;

import java.lang.reflect.Field;
import java.lang.reflect.Modifier;
import java.util.ArrayList;
import java.util.Collection;
import java.util.Collections;
import java.util.IdentityHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;

/**
 * Adds a {@link StatusRewriter} to every new connection. Finds the listening Netty
 * channels by what the server object holds, not by class or field names, so no
 * version-specific names are needed:
 * <ul>
 *   <li>Minecraft servers (Paper, Fabric): the list of {@link ChannelFuture}s the
 *   server's connection listener keeps ({@link #inject(Object)}).</li>
 *   <li>Proxies (Velocity, BungeeCord): any {@link ServerChannel} reachable from the
 *   proxy object ({@link #findServerChannels}).</li>
 * </ul>
 */
public final class ChannelInjector {
	private static final String ACCEPTOR = "swoop_beacon_acceptor";
	/** Collection types that aren't java.util ones (Velocity keeps its listeners in a Guava Multimap). */
	private static final String[] COLLECTION_LIBRARIES = {"com.google.common.collect.", "it.unimi.dsi.fastutil."};

	private final StatusRewriter.Settings settings;
	private final List<Channel> injected = new ArrayList<Channel>();

	public ChannelInjector(StatusRewriter.Settings settings) {
		this.settings = settings;
	}

	/** Hooks a Minecraft server's listeners (pass the MinecraftServer object). Returns how many are hooked. */
	public int inject(Object minecraftServer) {
		List<Channel> channels = new ArrayList<Channel>();
		for (ChannelFuture future : findListeners(minecraftServer)) {
			channels.add(future.channel());
		}
		return inject(channels);
	}

	/** Hooks these listening channels (skipping ones already hooked). Returns how many are hooked in total. */
	public synchronized int inject(Collection<Channel> listening) {
		Acceptor acceptor = new Acceptor();
		for (Channel channel : listening) {
			if (channel.isOpen() && channel.pipeline().get(ACCEPTOR) == null) {
				channel.pipeline().addFirst(ACCEPTOR, acceptor);
				injected.add(channel);
			}
		}
		return injected.size();
	}

	/**
	 * Every open {@link ServerChannel} reachable from {@code root} through fields, collections
	 * and maps, following only objects whose class name starts with one of {@code packages}.
	 * Used on proxies, whose listener fields differ by version.
	 */
	public static List<Channel> findServerChannels(Object root, String... packages) {
		// Breadth-first, so every object is reached by its shortest path and the depth limit
		// can't hide a listener that a longer path happened to reach first.
		List<Channel> found = new ArrayList<Channel>();
		Set<Object> seen = Collections.newSetFromMap(new IdentityHashMap<Object, Boolean>());
		List<Object> level = new ArrayList<Object>();
		level.add(root);
		for (int depth = 0; depth <= 6 && !level.isEmpty(); depth++) {
			List<Object> next = new ArrayList<Object>();
			for (Object value : level) {
				if (value == null || !seen.add(value)) {
					continue;
				}
				if (value instanceof ServerChannel) {
					if (((Channel) value).isOpen()) {
						found.add((Channel) value);
					}
				} else if (value instanceof ChannelFuture) {
					next.add(((ChannelFuture) value).channel());
				} else if (value instanceof Collection) {
					next.addAll(snapshot((Collection<?>) value));
				} else if (value instanceof Map) {
					next.addAll(snapshot(((Map<?, ?>) value).values()));
				} else if (inPackages(value.getClass().getName(), packages)
						|| inPackages(value.getClass().getName(), COLLECTION_LIBRARIES)) {
					next.addAll(instanceFields(value));
				}
			}
			level = next;
		}
		return found;
	}

	private static List<Object> instanceFields(Object owner) {
		List<Object> values = new ArrayList<Object>();
		for (Class<?> c = owner.getClass(); c != null && c != Object.class; c = c.getSuperclass()) {
			for (Field field : c.getDeclaredFields()) {
				if (Modifier.isStatic(field.getModifiers()) || field.getType().isPrimitive() || field.getType() == String.class) {
					continue;
				}
				try {
					field.setAccessible(true);
					Object v = field.get(owner);
					if (v != null) {
						values.add(v);
					}
				} catch (Exception ignored) {
					// Inaccessible (JDK internals on newer Java): not a listener.
				} catch (LinkageError ignored) {
					// Field type missing at runtime.
				}
			}
		}
		return values;
	}

	private static List<Object> snapshot(Collection<?> c) {
		try {
			synchronized (c) {
				return new ArrayList<Object>(c);
			}
		} catch (RuntimeException e) {
			return Collections.emptyList();
		}
	}

	private static boolean inPackages(String name, String[] packages) {
		for (String p : packages) {
			if (name.startsWith(p)) {
				return true;
			}
		}
		return false;
	}

	public synchronized void uninject() {
		for (Channel channel : injected) {
			try {
				if (channel.pipeline().get(ACCEPTOR) != null) {
					channel.pipeline().remove(ACCEPTOR);
				}
			} catch (RuntimeException ignored) {
				// Channel already closed.
			}
		}
		injected.clear();
	}

	/** MinecraftServer -> its connection listener -> List<ChannelFuture>. */
	private static List<ChannelFuture> findListeners(Object minecraftServer) {
		for (Object candidate : minecraftFieldValues(minecraftServer)) {
			for (Object value : minecraftFieldValues(candidate)) {
				List<ChannelFuture> futures = asChannelFutures(value);
				if (futures != null) {
					return futures;
				}
			}
			List<ChannelFuture> direct = asChannelFutures(candidate);
			if (direct != null) {
				return direct;
			}
		}
		throw new IllegalStateException("couldn't find the server's network listener");
	}

	/** Values of all instance fields, following only Minecraft/Bukkit objects and lists. */
	private static List<Object> minecraftFieldValues(Object owner) {
		List<Object> values = new ArrayList<Object>();
		for (Class<?> c = owner.getClass(); c != null && c != Object.class; c = c.getSuperclass()) {
			for (Field field : c.getDeclaredFields()) {
				if (Modifier.isStatic(field.getModifiers()) || field.getType().isPrimitive()) {
					continue;
				}
				try {
					field.setAccessible(true);
					Object value = field.get(owner);
					if (value instanceof List || (value != null && isServerClass(value.getClass()))) {
						values.add(value);
					}
				} catch (Exception ignored) {
					// Inaccessible (e.g. JDK internals on newer Java): not what we're looking for.
				} catch (LinkageError ignored) {
					// Field type missing at runtime.
				}
			}
		}
		return values;
	}

	private static boolean isServerClass(Class<?> c) {
		String name = c.getName();
		return name.startsWith("net.minecraft.") || name.startsWith("org.bukkit.") || name.startsWith("io.papermc.")
				|| name.startsWith("com.mojang.");
	}

	@SuppressWarnings("unchecked")
	private static List<ChannelFuture> asChannelFutures(Object value) {
		if (!(value instanceof List)) {
			return null;
		}
		List<?> list = (List<?>) value;
		synchronized (list) {
			if (list.isEmpty() || !(list.get(0) instanceof ChannelFuture)) {
				return null;
			}
			return new ArrayList<ChannelFuture>((List<ChannelFuture>) list);
		}
	}

	/** On the listening channel: each new connection arrives here as a Channel. */
	@ChannelHandler.Sharable
	private final class Acceptor extends ChannelInboundHandlerAdapter {
		@Override
		public void channelRead(ChannelHandlerContext ctx, Object msg) throws Exception {
			if (msg instanceof Channel) {
				try {
					((Channel) msg).pipeline().addFirst(StatusRewriter.NAME, new StatusRewriter(settings));
				} catch (RuntimeException ignored) {
					// Never let the beacon break a connection.
				}
			}
			ctx.fireChannelRead(msg);
		}
	}
}
