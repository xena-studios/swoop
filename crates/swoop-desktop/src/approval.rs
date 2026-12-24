//! The player's OK before an instance runs commands of its own (a wrapper, before launch,
//! after exit). They come with some imported instances, so Swoop asks the first time and
//! whenever they change. The question is the system's own dialog, asked from here, so
//! nothing in the web view can answer it. What was allowed is kept by swoop-core's `settings`.

use crate::{Res, err};
use swoop_core::instance::Instance;
use swoop_core::{Dirs, settings};
use tauri::AppHandle;

const ALLOW: &str = "Allow";

/// The longest command the dialog shows whole.
const SHOWN: usize = 400;

/// Whether the instance may run its commands, asking when the player hasn't said yet.
pub(crate) async fn allowed(app: &AppHandle, dirs: &Dirs, inst: &Instance) -> Res<bool> {
    if settings::commands_approved(dirs, inst) {
        return Ok(true);
    }
    if !ask(
        app,
        format!("Let {} run commands?", inst.name),
        question(inst),
    )
    .await
    {
        return Ok(false);
    }
    settings::approve_commands(dirs, inst).map_err(err)?;
    Ok(true)
}

/// Show the dialog. No answer (it couldn't open) is a no.
async fn ask(app: &AppHandle, title: String, text: String) -> bool {
    let (shown, dialog) = tokio::sync::oneshot::channel();
    // Dialogs are made on the main thread; the answer is waited for here.
    let made = app.run_on_main_thread(move || {
        let dialog = rfd::AsyncMessageDialog::new()
            .set_level(rfd::MessageLevel::Warning)
            .set_title(title)
            .set_description(text)
            .set_buttons(rfd::MessageButtons::OkCancelCustom(
                ALLOW.into(),
                "Don't Allow".into(),
            ))
            .show();
        let _ = shown.send(dialog);
    });
    if made.is_err() {
        return false;
    }
    match dialog.await {
        // Linux answers Ok where the others name the button.
        Ok(dialog) => match dialog.await {
            rfd::MessageDialogResult::Ok => true,
            rfd::MessageDialogResult::Custom(button) => button == ALLOW,
            _ => false,
        },
        Err(_) => false,
    }
}

fn question(inst: &Instance) -> String {
    let mut text = String::from(
        "These run on your computer with your permissions. Allow them only if you know what \
         they do. Swoop asks again if they change.",
    );
    for (what, command) in settings::commands(inst) {
        text.push_str(&format!("\n\n{what}:\n{}", shown(command)));
    }
    text
}

/// A command as the dialog shows it: on one line, so blank lines or spaces can't push part
/// of it out of sight, and saying so when it's too long to show whole.
fn shown(command: &str) -> String {
    let line: String = command
        .split_whitespace()
        .collect::<Vec<_>>()
        .join(" ")
        .chars()
        .map(|c| if hidden(c) { '\u{fffd}' } else { c })
        .collect();
    let rest = line.chars().count().saturating_sub(SHOWN);
    if rest == 0 {
        return line;
    }
    let start: String = line.chars().take(SHOWN).collect();
    format!("{start}…\n({rest} more characters: read the rest in the instance's settings first)")
}

/// Characters that show nothing or change the direction of the text around them.
fn hidden(c: char) -> bool {
    c.is_control()
        || matches!(c, '\u{200b}'..='\u{200f}' | '\u{202a}'..='\u{202e}' | '\u{2060}'..='\u{2069}' | '\u{feff}')
}

#[cfg(test)]
mod tests {
    use super::{SHOWN, question, shown};
    use swoop_core::Loader;
    use swoop_core::instance::Instance;

    #[test]
    fn the_question_shows_every_command() {
        let mut inst = Instance::new("A", "26.4", Loader::Fabric);
        inst.profile.launch.wrapper = Some("gamescope --".into());
        inst.profile.launch.post_exit = Some("sh backup.sh".into());
        let q = question(&inst);
        assert!(q.contains("Runs the game through:\ngamescope --"));
        assert!(q.contains("After the game exits:\nsh backup.sh"));
        assert!(!q.contains("Before launch"));
    }

    #[test]
    fn nothing_in_a_command_is_out_of_sight() {
        assert_eq!(shown("echo hi\n\n\n\n   rm x"), "echo hi rm x");
        assert_eq!(shown("a\u{202e}b"), "a\u{fffd}b");
        let long = "x".repeat(SHOWN + 12);
        assert!(shown(&long).contains("12 more characters"));
        assert_eq!(shown(&"é".repeat(SHOWN)), "é".repeat(SHOWN));
    }
}
