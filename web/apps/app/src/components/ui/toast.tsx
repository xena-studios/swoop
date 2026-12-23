import { Toast } from "@base-ui/react/toast";
import { CircleAlert, CircleCheck, X } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

// Toasts: a short confirmation that something was done (or failed), in the
// corner, gone after a while (toastTimeout). The manager is global so any code can
// raise one: toast.success("Moved to the trash").
const manager = Toast.createToastManager();

type Kind = "success" | "error";

/** How long a toast stays, in ms (0: until it's dismissed). Confirmations go after a few
 *  seconds. Errors stay longer, since they're worth reading; an error with more than text
 *  in it (a fix button, say) stays until it's dismissed, so the button can still be used.
 *  Exported for tests. */
export function toastTimeout(type: Kind, description?: ReactNode): number {
  if (type === "success") return 4000;
  const plain = description == null || typeof description === "string";
  return plain ? 12_000 : 0;
}

function add(type: Kind, title: ReactNode, description?: ReactNode) {
  manager.add({
    type,
    title,
    description,
    priority: type === "error" ? "high" : "low",
    timeout: toastTimeout(type, description),
  });
}

export const toast = {
  success: (title: ReactNode, description?: ReactNode) => add("success", title, description),
  error: (title: ReactNode, description?: ReactNode) => add("error", title, description),
};

export function ToastProvider({ children }: { children: ReactNode }) {
  return (
    <Toast.Provider toastManager={manager} timeout={4000} limit={4}>
      {children}
      <Toast.Portal>
        <Toast.Viewport className="fixed right-4 bottom-4 z-50 flex w-[min(24rem,calc(100vw-2rem))] flex-col-reverse gap-2 outline-none">
          <Toasts />
        </Toast.Viewport>
      </Toast.Portal>
    </Toast.Provider>
  );
}

function Toasts() {
  const { toasts } = Toast.useToastManager();
  return toasts.map((t) => {
    const Icon = t.type === "error" ? CircleAlert : CircleCheck;
    return (
      <Toast.Root
        key={t.id}
        toast={t}
        className={cn(
          // Chunky like every other surface; slides in from the edge it lives on. Transitions,
          // not keyframes, so a toast dismissed while arriving turns around where it is.
          "flex items-start gap-3 rounded-lg bg-raised p-3.5 text-sm text-popover-foreground shadow-[0_5px_0_var(--color-edge),0_18px_40px_rgb(0_0_0/0.45)] outline-none",
          "transition-[opacity,translate,scale] duration-[400ms] ease-[var(--ease-out)] data-ending-style:translate-x-6 data-ending-style:opacity-0 data-ending-style:duration-200 data-starting-style:translate-x-10 data-starting-style:scale-[0.97] data-starting-style:opacity-0 data-limited:hidden",
        )}
      >
        <Icon
          className={cn(
            "mt-0.5 size-4 shrink-0",
            t.type === "error" ? "text-destructive" : "text-ok",
          )}
        />
        <Toast.Content className="min-w-0 flex-1">
          <Toast.Title className="font-extrabold" />
          <Toast.Description className="text-muted-foreground" />
        </Toast.Content>
        <Toast.Close
          aria-label="Dismiss"
          // Base UI hides it from screen readers until the toasts are hovered or focused, for
          // stacked toasts that cover each other. These don't: the button always shows.
          aria-hidden={false}
          className="-m-1 grid size-6 shrink-0 place-items-center rounded-sm text-muted-foreground transition-colors hover:bg-muted hover:text-foreground coarse:-m-2 coarse:size-9"
        >
          <X className="size-3.5" />
        </Toast.Close>
      </Toast.Root>
    );
  });
}
