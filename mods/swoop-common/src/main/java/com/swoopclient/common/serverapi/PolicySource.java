package com.swoopclient.common.serverapi;

/** Where a server's "turn this module off" came from. */
public enum PolicySource {
	SWOOP("Swoop server API"),
	BADLION("Badlion mod API"),
	APOLLO("Lunar Apollo");

	private final String label;

	PolicySource(String label) {
		this.label = label;
	}

	/** For settings and logs, e.g. "Disabled by server (Lunar Apollo)". */
	public String label() {
		return label;
	}
}
