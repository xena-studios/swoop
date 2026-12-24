//! Turns game output into readable lines. Old versions (1.7 to 1.11) print
//! log4j XML because of Mojang's Log4Shell config; this pulls the text out. Lines go on in
//! batches: a game that prints thousands a second would keep the window busy otherwise.

use std::time::Duration;
use tokio::io::{AsyncBufReadExt, AsyncRead, BufReader};
use tokio::time::{Instant, timeout_at};

/// How long a line waits for others to go with it.
const BATCH_FOR: Duration = Duration::from_millis(75);
/// A batch this long goes at once.
const BATCH_LINES: usize = 500;

/// Read a game's output until it closes, handing over its lines in batches.
pub async fn batches(stream: impl AsyncRead + Unpin, mut on_lines: impl FnMut(Vec<String>)) {
    let mut parser = LogParser::default();
    // Split by bytes: a line that isn't UTF-8 (some mods, old Windows code pages) mustn't end
    // the reading, which would leave the game writing to nobody.
    let mut raw = BufReader::new(stream).split(b'\n');
    let mut batch: Vec<String> = Vec::new();
    let mut due = Instant::now();
    loop {
        let next = if batch.is_empty() {
            raw.next_segment().await
        } else {
            match timeout_at(due, raw.next_segment()).await {
                Ok(next) => next,
                Err(_) => {
                    on_lines(std::mem::take(&mut batch));
                    continue;
                }
            }
        };
        let Ok(Some(line)) = next else { break };
        if batch.is_empty() {
            due = Instant::now() + BATCH_FOR;
        }
        batch.extend(parser.feed(&String::from_utf8_lossy(&line)));
        // Output that never pauses is always ready before the timeout is looked at.
        if batch.len() >= BATCH_LINES || (!batch.is_empty() && Instant::now() >= due) {
            on_lines(std::mem::take(&mut batch));
        }
    }
    if !batch.is_empty() {
        on_lines(batch);
    }
}

#[derive(Default)]
pub struct LogParser {
    level: Option<String>,
    /// Inside a multi-line CDATA block (stack traces).
    in_cdata: bool,
}

impl LogParser {
    /// Returns the display lines for one raw output line (zero or more).
    pub fn feed(&mut self, raw: &str) -> Vec<String> {
        let line = raw.trim_end();
        if self.in_cdata {
            return match line.find("]]>") {
                Some(end) => {
                    self.in_cdata = false;
                    non_empty(&line[..end])
                }
                None => vec![line.to_string()],
            };
        }

        let trimmed = line.trim_start();
        if trimmed.starts_with("<log4j:Event") {
            self.level = attr(trimmed, "level");
            return vec![];
        }
        if let Some(start) = trimmed.find("<![CDATA[") {
            let body = &trimmed[start + 9..];
            let prefix = match &self.level {
                Some(l) if trimmed.starts_with("<log4j:Message") => format!("[{l}] "),
                _ => String::new(),
            };
            return match body.find("]]>") {
                Some(end) => non_empty(&format!("{prefix}{}", &body[..end])),
                None => {
                    self.in_cdata = true;
                    non_empty(&format!("{prefix}{body}"))
                }
            };
        }
        if trimmed.starts_with("</log4j:") || trimmed.starts_with("<log4j:") {
            return vec![];
        }
        non_empty(line)
    }
}

fn non_empty(s: &str) -> Vec<String> {
    if s.trim().is_empty() {
        vec![]
    } else {
        vec![s.to_string()]
    }
}

fn attr(tag: &str, name: &str) -> Option<String> {
    let key = format!("{name}=\"");
    let start = tag.find(&key)? + key.len();
    let len = tag[start..].find('"')?;
    Some(tag[start..start + len].to_string())
}

#[cfg(test)]
mod tests {
    use super::{BATCH_LINES, LogParser, batches};
    use tokio::io::AsyncWriteExt;

    #[tokio::test]
    async fn lines_arrive_in_batches_and_none_is_lost() {
        let (mut game, out) = tokio::io::duplex(1 << 16);
        let (tx, mut rx) = tokio::sync::mpsc::unbounded_channel();
        let reading = tokio::spawn(batches(out, move |lines| {
            let _ = tx.send(lines);
        }));
        // Two lines that come together arrive together, without waiting for more.
        game.write_all(b"one\r\ntwo\n").await.unwrap();
        assert_eq!(rx.recv().await.unwrap(), ["one", "two"]);
        // Not UTF-8: shown as well as it can be, and the reading goes on.
        game.write_all(b"caf\xe9\n").await.unwrap();
        assert_eq!(rx.recv().await.unwrap(), ["caf\u{fffd}"]);
        let many = BATCH_LINES * 3 + 1;
        let burst: String = (0..many).map(|i| format!("{i}\n")).collect();
        game.write_all(burst.as_bytes()).await.unwrap();
        // The last line has no line end: the game went away.
        game.write_all(b"bye").await.unwrap();
        drop(game);
        reading.await.unwrap();
        let (mut lines, mut sends) = (Vec::new(), 0);
        while let Some(l) = rx.recv().await {
            lines.extend(l);
            sends += 1;
        }
        assert_eq!(lines.len(), many + 1);
        assert_eq!(lines.last().unwrap(), "bye");
        assert!(sends < many / 10, "{sends} sends for {many} lines");
    }

    #[test]
    fn xml_events() {
        let mut p = LogParser::default();
        let mut out = Vec::new();
        for l in [
            r#"<log4j:Event logger="net.minecraft.client.Minecraft" timestamp="1" level="INFO" thread="Client thread">"#,
            "  <log4j:Message><![CDATA[Setting user: AppTest]]></log4j:Message>",
            "</log4j:Event>",
            r#"<log4j:Event logger="x" timestamp="2" level="ERROR" thread="main">"#,
            "  <log4j:Message><![CDATA[Boom]]></log4j:Message>",
            "  <log4j:Throwable><![CDATA[java.lang.RuntimeException: bad",
            "\tat Foo.bar(Foo.java:1)",
            "]]></log4j:Throwable>",
            "</log4j:Event>",
            "[LWJGL] plain line",
        ] {
            out.extend(p.feed(l));
        }
        assert_eq!(
            out,
            [
                "[INFO] Setting user: AppTest",
                "[ERROR] Boom",
                "java.lang.RuntimeException: bad",
                "\tat Foo.bar(Foo.java:1)",
                "[LWJGL] plain line",
            ]
        );
    }

    #[test]
    fn plain_logs_pass_through() {
        let mut p = LogParser::default();
        assert_eq!(
            p.feed("[12:00:00] [Render thread/INFO]: hi"),
            ["[12:00:00] [Render thread/INFO]: hi"]
        );
        assert!(p.feed("   ").is_empty());
    }
}
