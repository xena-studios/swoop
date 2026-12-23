import { type ErrorComponentProps, Link } from "@tanstack/react-router";

export function NotFound() {
  return (
    <div data-tauri-drag-region="deep" className="grid flex-1 place-items-center p-6 text-center">
      <div>
        <p className="display text-3xl">Not found</p>
        <p className="mt-2 text-sm text-muted-foreground">
          That instance isn't here anymore.{" "}
          <Link to="/" className="text-brand underline-offset-4 hover:underline">
            Go home
          </Link>
        </p>
      </div>
    </div>
  );
}

/** Shown when a screen throws: what happened, and a way back. */
export function Crashed({ error }: ErrorComponentProps) {
  return (
    <div data-tauri-drag-region="deep" className="grid flex-1 place-items-center p-8">
      <div className="chunky flex max-w-lg flex-col gap-3 p-8">
        <h1 className="display text-3xl">Something broke</h1>
        <p className="text-sm text-muted-foreground selectable">
          {error instanceof Error ? error.message : String(error)}
        </p>
        <Link to="/" className="font-bold text-brand hover:underline">
          Back to Home
        </Link>
      </div>
    </div>
  );
}
