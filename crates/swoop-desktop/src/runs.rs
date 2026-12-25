//! What each instance is doing: installing (or updating, or getting ready to start) or
//! playing, and the way to stop it. Every install goes through [`Work`], so the player can
//! cancel it, and one that ends any way at all, even by a panic, frees its instance.

use crate::{AppState, Res, emit_state, runtime};
use std::collections::HashMap;
use std::future::Future;
use std::sync::{Arc, Mutex};
use tauri::{AppHandle, Manager};
use tokio::sync::oneshot;

/// A game that's up.
#[derive(Clone, Copy)]
pub(crate) struct Game {
    /// Its process; `None` if it ended at once.
    pub(crate) pid: Option<u32>,
    /// Unix seconds.
    pub(crate) started: u64,
}

struct Run {
    /// The game, once it's up; before that it's installing or starting.
    game: Option<Game>,
    /// Ends the game or cancels the install; taken once used.
    stop: Option<oneshot::Sender<()>>,
}

/// The instances doing something, by name.
#[derive(Clone, Default)]
pub(crate) struct Runs(Arc<Mutex<HashMap<String, Run>>>);

impl Runs {
    /// Take `name` for an install or a start.
    fn claim(&self, name: &str) -> Res<Claim> {
        let mut runs = self.0.lock().unwrap();
        if let Some(run) = runs.get(name) {
            let doing = if run.game.is_some() {
                "running"
            } else {
                "installing"
            };
            return Err(format!("{name} is already {doing}"));
        }
        let (stop, stopped) = oneshot::channel();
        let run = Run {
            game: None,
            stop: Some(stop),
        };
        runs.insert(name.to_string(), run);
        Ok(Claim {
            runs: self.clone(),
            name: name.to_string(),
            stopped,
            handed_over: false,
        })
    }

    /// The game is up: from now on Stop ends it.
    pub(crate) fn playing(&self, name: &str, game: Game) -> oneshot::Receiver<()> {
        let (stop, stopped) = oneshot::channel();
        let run = Run {
            game: Some(game),
            stop: Some(stop),
        };
        self.0.lock().unwrap().insert(name.to_string(), run);
        stopped
    }

    /// Stop the game or cancel the install. False when `name` is doing nothing.
    pub(crate) fn stop(&self, name: &str) -> bool {
        match self.0.lock().unwrap().get_mut(name) {
            Some(run) => {
                if let Some(stop) = run.stop.take() {
                    let _ = stop.send(());
                }
                true
            }
            None => false,
        }
    }

    pub(crate) fn remove(&self, name: &str) {
        self.0.lock().unwrap().remove(name);
    }

    pub(crate) fn contains(&self, name: &str) -> bool {
        self.0.lock().unwrap().contains_key(name)
    }

    /// The instance's game, if it's up.
    pub(crate) fn game(&self, name: &str) -> Option<Game> {
        self.0.lock().unwrap().get(name)?.game
    }

    pub(crate) fn len(&self) -> usize {
        self.0.lock().unwrap().len()
    }

    pub(crate) fn is_empty(&self) -> bool {
        self.len() == 0
    }

    /// Whether any game is up (installs don't count).
    pub(crate) fn any_playing(&self) -> bool {
        self.0
            .lock()
            .unwrap()
            .values()
            .any(|run| run.game.is_some())
    }

    /// Every busy instance, and its game if that's up.
    pub(crate) fn all(&self) -> Vec<(String, Option<Game>)> {
        let runs = self.0.lock().unwrap();
        runs.iter()
            .map(|(name, run)| (name.clone(), run.game))
            .collect()
    }
}

/// An instance taken for an install or a start; dropping it frees the instance.
struct Claim {
    runs: Runs,
    name: String,
    /// Hears Stop.
    stopped: oneshot::Receiver<()>,
    /// The game took over.
    handed_over: bool,
}

impl Claim {
    /// Run `work` until it ends or the player stops it (`Err(None)`; the work is dropped).
    async fn run<T>(&mut self, work: impl Future<Output = Res<T>>) -> Result<T, Option<String>> {
        tokio::select! {
            done = work => done.map_err(Some),
            Ok(()) = &mut self.stopped => Err(None),
        }
    }
}

impl Drop for Claim {
    fn drop(&mut self) {
        if !self.handed_over {
            self.runs.remove(&self.name);
        }
    }
}

/// What the window shows when an install ends without saying how (it panicked).
const BROKE_OFF: &str = "Something went wrong in Swoop, so this didn't finish. Try again.";

/// An instance's install, update or start. Dropping it frees the instance and tells the
/// window, so no way out leaves it "installing".
pub(crate) struct Work {
    app: AppHandle,
    /// Let go on drop.
    claim: Option<Claim>,
    name: String,
    /// The window was told, so it's told when this ends too.
    shown: bool,
    error: Option<String>,
}

impl Work {
    /// Take the instance, or say what it's busy with.
    pub(crate) fn claim(app: &AppHandle, name: &str) -> Res<Self> {
        let claim = app.state::<AppState>().runs.claim(name)?;
        Ok(Self {
            app: app.clone(),
            claim: Some(claim),
            name: name.to_string(),
            shown: false,
            error: Some(BROKE_OFF.into()),
        })
    }

    /// Show the instance as installing.
    pub(crate) fn show(&mut self) {
        self.shown = true;
        emit_state(&self.app, &self.name, "installing", None, None);
    }

    /// Run an install the player can cancel (`Err(None)`). The instance stays taken until
    /// [`Work::finish`], or until this is dropped.
    pub(crate) async fn run<T>(
        &mut self,
        work: impl Future<Output = Res<T>>,
    ) -> Result<T, Option<String>> {
        let claim = self.claim.as_mut().expect("held until drop");
        let result = claim.run(work).await;
        self.error = result.as_ref().err().cloned().flatten();
        result
    }

    /// The install is over: free the instance and say how it went.
    pub(crate) fn finish(self) {}

    /// Install and start a game. Once it's up, the game holds the instance.
    pub(crate) async fn start(
        mut self,
        start: impl Future<Output = Res<()>>,
    ) -> Result<(), Option<String>> {
        let result = self.run(start).await;
        if result.is_ok()
            && let Some(claim) = &mut self.claim
        {
            claim.handed_over = true;
            self.shown = false;
        }
        result
    }
}

impl Drop for Work {
    fn drop(&mut self) {
        drop(self.claim.take());
        if self.shown {
            let error = self.error.take();
            let failed = error.is_some();
            emit_state(&self.app, &self.name, "stopped", None, error);
            runtime::work_finished(&self.app, failed);
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const GAME: Game = Game {
        pid: None,
        started: 0,
    };

    #[test]
    fn one_thing_at_a_time_per_instance() {
        let runs = Runs::default();
        let held = runs.claim("A").unwrap();
        assert!(runs.claim("A").is_err_and(|e| e.contains("installing")));
        assert!(runs.claim("B").is_ok());
        assert_eq!(runs.len(), 1, "B was let go at once");
        assert!(!runs.any_playing());
        drop(held);
        let _stop = runs.playing("A", GAME);
        assert!(runs.any_playing());
        assert!(runs.claim("A").is_err_and(|e| e.contains("running")));
        runs.remove("A");
        assert!(runs.is_empty());
    }

    #[tokio::test]
    async fn stop_cancels_an_install_and_ends_a_game() {
        let runs = Runs::default();
        assert!(!runs.stop("A"), "nothing to stop");
        let mut claim = runs.claim("A").unwrap();
        assert!(runs.stop("A"));
        let forever = std::future::pending::<Res<()>>();
        assert_eq!(claim.run(forever).await, Err(None));
        assert!(runs.stop("A"), "a second press is fine");
        drop(claim);
        assert!(!runs.contains("A"));

        let stopped = runs.playing("A", GAME);
        assert!(runs.stop("A"));
        assert!(stopped.await.is_ok());
    }

    #[tokio::test]
    async fn an_install_that_panics_frees_its_instance() {
        let runs = Runs::default();
        let mut claim = runs.claim("A").unwrap();
        async fn broken() -> Res<()> {
            panic!("a bug mid-install")
        }
        let install = tokio::spawn(async move { claim.run(broken()).await });
        assert!(install.await.is_err_and(|e| e.is_panic()));
        assert!(!runs.contains("A"));
    }

    #[tokio::test]
    async fn a_started_game_keeps_its_instance() {
        let runs = Runs::default();
        let mut claim = runs.claim("A").unwrap();
        let game = runs.clone();
        let started = claim.run(async move {
            // Dropping the receiver here would end nothing: only `remove` frees a game.
            let _stop = game.playing("A", GAME);
            Ok(())
        });
        assert_eq!(started.await, Ok(()));
        claim.handed_over = true;
        drop(claim);
        assert!(runs.contains("A"));
    }
}
