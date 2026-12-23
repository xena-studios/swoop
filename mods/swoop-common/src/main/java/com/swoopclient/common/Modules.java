package com.swoopclient.common;

import java.util.ArrayList;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/** All registered modules, in registration order. */
public final class Modules {
	private final Map<String, Module> byId = new LinkedHashMap<String, Module>();
	private ServerPolicy policy = ServerPolicy.NONE;
	private final List<RegistrationHook> hooks = new ArrayList<RegistrationHook>();

	/** Runs for every module registered from now on (e.g. to apply its saved settings). */
	public interface RegistrationHook {
		void registered(Module module);

		/** A setting added to an already registered module. */
		void settingAdded(Module module, com.swoopclient.common.settings.Setting<?> setting);
	}

	void settingAdded(Module module, com.swoopclient.common.settings.Setting<?> setting) {
		for (RegistrationHook h : hooks) {
			h.settingAdded(module, setting);
		}
	}

	public void onRegister(RegistrationHook hook) {
		hooks.add(hook);
	}

	public <M extends Module> M register(M module) {
		if (byId.containsKey(module.id())) {
			throw new IllegalArgumentException("duplicate module id: " + module.id());
		}
		byId.put(module.id(), module);
		module.owner = this;
		module.setBlockedByServer(policy.isDisabled(module.id()));
		for (RegistrationHook h : hooks) {
			h.registered(module);
		}
		return module;
	}

	public Module get(String id) {
		return byId.get(id);
	}

	public List<Module> all() {
		return Collections.unmodifiableList(new ArrayList<Module>(byId.values()));
	}

	/** Apply a server's policy (call with {@link ServerPolicy#NONE} on disconnect). */
	public void applyPolicy(ServerPolicy policy) {
		this.policy = policy;
		for (Module m : byId.values()) {
			m.setBlockedByServer(policy.isDisabled(m.id()));
		}
	}

	/** Modules in one category, in registration order. */
	public List<Module> in(Category category) {
		List<Module> out = new ArrayList<Module>();
		for (Module m : byId.values()) {
			if (m.category() == category) {
				out.add(m);
			}
		}
		return out;
	}

	public ServerPolicy policy() {
		return policy;
	}
}
