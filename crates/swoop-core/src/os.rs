//! Host platform, in the names Mojang's metadata uses.

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Os {
    Windows,
    Mac,
    Linux,
}

pub const fn current() -> Os {
    if cfg!(target_os = "windows") {
        Os::Windows
    } else if cfg!(target_os = "macos") {
        Os::Mac
    } else {
        Os::Linux
    }
}

impl Os {
    /// Name used in Mojang version JSON rules and `natives` maps.
    pub fn mojang_name(self) -> &'static str {
        match self {
            Os::Windows => "windows",
            Os::Mac => "osx",
            Os::Linux => "linux",
        }
    }

    pub fn classpath_separator(self) -> &'static str {
        if self == Os::Windows { ";" } else { ":" }
    }
}

pub const fn is_arm64() -> bool {
    cfg!(target_arch = "aarch64")
}

/// "64" or "32", for the `${arch}` placeholder in old native classifiers.
pub const fn bitness() -> &'static str {
    if cfg!(target_pointer_width = "64") {
        "64"
    } else {
        "32"
    }
}
