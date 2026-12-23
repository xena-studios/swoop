//! Files from the web view as the raw request body. A file sent as a JSON array of numbers
//! (a 150 MB modpack) can freeze the window while it's built and parsed, so the launcher's
//! `invokeBytes` (web/apps/app/src/lib/swoop.ts) sends the bytes as they are and the
//! other arguments as URI-encoded JSON in a `swoop-args` header.

use crate::Res;
use serde::de::DeserializeOwned;
use tauri::ipc::{InvokeBody, Request};

/// The file's bytes (when sent raw) and the other arguments. A plain JSON call (no file,
/// such as a skin update that only renames) gives `None` and its arguments.
pub fn read<'a, A: DeserializeOwned>(request: &'a Request<'_>) -> Res<(Option<&'a [u8]>, A)> {
    match request.body() {
        InvokeBody::Raw(bytes) => {
            let header = request
                .headers()
                .get("swoop-args")
                .and_then(|v| v.to_str().ok())
                .unwrap_or("%7B%7D");
            let json = crate::power::unpercent(header)?;
            let args = serde_json::from_str(&json).map_err(|e| format!("bad arguments: {e}"))?;
            Ok((Some(bytes.as_slice()), args))
        }
        InvokeBody::Json(v) => {
            let args =
                serde_json::from_value(v.clone()).map_err(|e| format!("bad arguments: {e}"))?;
            Ok((None, args))
        }
    }
}

/// [`read`] for a command that always takes a file.
pub fn file<'a, A: DeserializeOwned>(request: &'a Request<'_>) -> Res<(&'a [u8], A)> {
    match read(request)? {
        (Some(bytes), args) => Ok((bytes, args)),
        (None, _) => Err("expected the file's bytes".into()),
    }
}

/// No arguments besides the file.
#[derive(serde::Deserialize)]
pub struct NoArgs {}
