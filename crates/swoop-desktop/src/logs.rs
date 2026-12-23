//! Turns game output into readable lines. Old versions (1.7 to 1.11) print
//! log4j XML because of Mojang's Log4Shell config; this pulls the text out.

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
    use super::LogParser;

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
