import { useEffect, useRef } from "react";
import { useJoin } from "@/components/join";
import { call, type JoinLink, on } from "@/lib/swoop";

/** `swoop://join/…` links (friends' invites): the link that opened Swoop, and any that
 *  arrive while it runs, go through the join flow, always with a confirmation first. */
export function JoinLinks() {
  const join = useJoin({ alwaysConfirm: true });
  const start = useRef(join.start);
  start.current = join.start;

  useEffect(() => {
    const open = (link: JoinLink) => start.current(link.address, link.pack);
    void call("take_join_link").then((link) => link && open(link));
    let stopped = false;
    let stop: (() => void) | undefined;
    void on("join-link", (link) => {
      // Taken here, so it isn't offered again at the next start.
      void call("take_join_link");
      open(link);
    }).then((u) => {
      if (stopped) u();
      else stop = u;
    });
    return () => {
      stopped = true;
      stop?.();
    };
  }, []);

  return join.confirm;
}
