package com.swoopclient.common;

import java.util.Collection;
import java.util.Collections;
import java.util.HashSet;
import java.util.Set;

/**
 * What the current server allows. Built from Swoop's own server API and,
 * later, from Lunar Apollo / Badlion messages; the strictest rule wins.
 */
public final class ServerPolicy {
	public static final ServerPolicy NONE = new ServerPolicy(Collections.<String>emptySet());

	private final Set<String> disabled;

	public ServerPolicy(Collection<String> disabledModuleIds) {
		this.disabled = Collections.unmodifiableSet(new HashSet<String>(disabledModuleIds));
	}

	public boolean isDisabled(String moduleId) {
		return disabled.contains(moduleId);
	}

	public Set<String> disabled() {
		return disabled;
	}

	/** Combine two policies: anything either one disables stays disabled. */
	public ServerPolicy merge(ServerPolicy other) {
		Set<String> all = new HashSet<String>(disabled);
		all.addAll(other.disabled);
		return new ServerPolicy(all);
	}
}
