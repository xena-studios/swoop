import { useEffect, useRef, useState } from "react";
import { useJoin } from "@/components/join";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { call, type JoinLink, on } from "@/lib/swoop";

/** `swoop://join/…` links (friends' invites). Any web page can open one, so the player sees
 *  the address and says yes before Swoop contacts the server at all, and sees where its pack
 *  comes from before that is downloaded (useJoin). */
export function JoinLinks() {
  const join = useJoin();
  const [link, setLink] = useState<JoinLink | null>(null);
  // Kept while the dialog closes, so its text doesn't go blank.
  const shown = useRef<JoinLink | null>(null);
  if (link) shown.current = link;

  useEffect(() => {
    // The event only says a link is waiting; Rust hands each one over once.
    const take = () => void call("take_join_link").then((l) => l && setLink(l));
    let stopped = false;
    let stop: (() => void) | undefined;
    void on("join-link", take).then((u) => {
      if (stopped) return u();
      stop = u;
      // Then the one that opened Swoop or this window, if any.
      take();
    });
    return () => {
      stopped = true;
      stop?.();
    };
  }, []);

  return (
    <>
      <Dialog open={link !== null} onOpenChange={(open) => !open && setLink(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Join this server?</DialogTitle>
            <DialogDescription>
              A link asked Swoop to join it. Swoop hasn't contacted the server yet. Only join
              servers you trust.
            </DialogDescription>
          </DialogHeader>
          <p className="selectable rounded-lg bg-sunken p-4 font-mono text-sm break-all">
            {shown.current?.address}
          </p>
          <DialogFooter>
            <Button variant="secondary" onClick={() => setLink(null)}>
              Cancel
            </Button>
            <Button
              onClick={() => {
                if (link) join.start(link.address, link.pack, true);
                setLink(null);
              }}
            >
              Join
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      {join.confirm}
    </>
  );
}
