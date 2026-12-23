package com.swoopclient.beacon;

import io.netty.bootstrap.ServerBootstrap;
import io.netty.channel.Channel;
import io.netty.channel.ChannelInitializer;
import io.netty.channel.nio.NioEventLoopGroup;
import io.netty.channel.socket.nio.NioServerSocketChannel;
import org.junit.jupiter.api.Test;

import java.nio.charset.StandardCharsets;
import java.util.Arrays;
import java.util.Collections;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

class BeaconConfigTest {
	@Test
	void parsesEverything() {
		BeaconConfig c = BeaconConfig.parse("{\"game\":\"1.8.9\",\"loader\":\"legacy-fabric\","
				+ "\"modules\":{\"disabled\":[\"zoom\",\"Bad Id\",\"fullbright\"]},"
				+ "\"waypoints\":[{\"id\":\"spawn\",\"name\":\"Spawn\",\"x\":0,\"y\":64.5,\"z\":-3,\"color\":\"#f5a524\"},{\"name\":\"no id\"}],"
				+ "\"servers\":{\"pvp\":{\"modules\":{\"disabled\":[\"hitboxes\",\"zoom\"]}},"
				+ "\"creative\":{\"modules\":{\"disabled\":[]},\"replace\":true}}}");
		assertEquals("{\"v\":1,\"game\":\"1.8.9\",\"loader\":\"legacy-fabric\"}", c.info.json);
		assertEquals(Arrays.asList("zoom", "fullbright"), c.disabled);
		assertEquals(Arrays.asList("zoom", "fullbright", "hitboxes"), c.disabledFor("pvp"));
		assertEquals(Collections.<String>emptyList(), c.disabledFor("creative"));
		assertEquals(c.disabled, c.disabledFor("lobby"));
		assertEquals(c.disabled, c.disabledFor(null));
		assertEquals(1, c.waypoints.size());
		assertEquals("{\"v\":1,\"type\":\"waypoint.add\",\"id\":\"spawn\",\"name\":\"Spawn\",\"x\":0,\"y\":64.5,\"z\":-3,\"color\":\"#F5A524\"}",
				new String(c.waypoints.get(0).message(), StandardCharsets.UTF_8));
		assertTrue(c.warnings.contains("Bad Id"));
		assertTrue(c.warnings.contains("waypoint"));
	}

	@Test
	void badJsonFallsBackToDefaults() {
		BeaconConfig c = BeaconConfig.parse("{not json");
		assertEquals("{\"v\":1}", c.info.json);
		assertTrue(c.disabled.isEmpty());
		assertFalse(c.warnings.isEmpty());
	}

	@Test
	void defaultConfigsParseCleanly() {
		assertEquals("", BeaconConfig.parse(BeaconConfig.defaultJson(false)).warnings);
		BeaconConfig proxy = BeaconConfig.parse(BeaconConfig.defaultJson(true));
		assertEquals("", proxy.warnings);
		assertTrue(proxy.servers.containsKey("_example"));
	}

	@Test
	void waypointMessages() {
		assertEquals("{\"v\":1,\"type\":\"waypoint.remove\",\"id\":\"spawn\"}",
				new String(ServerMessages.waypointRemove("spawn"), StandardCharsets.UTF_8));
		assertEquals("{\"v\":1,\"type\":\"waypoint.clear\"}", new String(ServerMessages.waypointClear(), StandardCharsets.UTF_8));
	}

	/** A stand-in for a proxy: listeners held in a map inside a field, the way Velocity keeps them. */
	static final class FakeProxy {
		final Map<String, Object> endpoints;

		FakeProxy(Channel listener) {
			this.endpoints = Collections.<String, Object>singletonMap("0.0.0.0:25577", new Endpoint(listener));
		}
	}

	static final class Endpoint {
		final Channel channel;

		Endpoint(Channel channel) {
			this.channel = channel;
		}
	}

	@Test
	void findsServerChannelsInsideAProxy() throws Exception {
		NioEventLoopGroup group = new NioEventLoopGroup(1);
		try {
			Channel listener = new ServerBootstrap().group(group).channel(NioServerSocketChannel.class)
					.childHandler(new ChannelInitializer<Channel>() {
						@Override
						protected void initChannel(Channel ch) {
						}
					}).bind("127.0.0.1", 0).sync().channel();
			List<Channel> found = ChannelInjector.findServerChannels(new FakeProxy(listener), "com.swoopclient.");
			assertEquals(Collections.singletonList(listener), found);
			assertTrue(ChannelInjector.findServerChannels(new FakeProxy(listener), "com.example.").isEmpty());
			listener.close().sync();
		} finally {
			group.shutdownGracefully().sync();
		}
	}
}
