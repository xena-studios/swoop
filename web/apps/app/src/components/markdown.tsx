import DOMPurify from "dompurify";
import { marked } from "marked";
import { type MouseEvent, useMemo } from "react";
import { cn } from "@/lib/cn";
import { openLink } from "@/lib/discover";

/** Markdown from Modrinth authors to safe HTML: no scripts, styles, frames or forms, and
 *  only https links and images (the app only loads https images, and only opens https
 *  links). Plain http ones are moved to https. Exported for tests. */
export function renderMarkdown(source: string): string {
  const html = marked.parse(source, { async: false, gfm: true, breaks: false });
  const upgrade = (
    _node: Element,
    data: { attrName: string; attrValue: string; keepAttr: boolean },
  ) => {
    if (data.attrName !== "href" && data.attrName !== "src") return;
    const value = data.attrValue.trim();
    data.attrValue = value.replace(/^http:\/\//i, "https://");
    // Not even data: images, which DOMPurify would otherwise keep.
    if (!/^https:\/\//i.test(data.attrValue)) data.keepAttr = false;
  };
  DOMPurify.addHook("uponSanitizeAttribute", upgrade);
  try {
    return sanitize(html);
  } finally {
    DOMPurify.removeHook("uponSanitizeAttribute");
  }
}

function sanitize(html: string): string {
  return DOMPurify.sanitize(html, {
    FORBID_TAGS: [
      "style",
      "iframe",
      "form",
      "input",
      "button",
      "textarea",
      "select",
      "object",
      "embed",
    ],
    FORBID_ATTR: ["style", "class", "id"],
    ALLOWED_URI_REGEXP: /^https:\/\//i,
  });
}

/** A project's description. Links open in the browser, not inside the launcher. */
export function Markdown({ source, className }: { source: string; className?: string }) {
  const html = useMemo(() => renderMarkdown(source), [source]);
  const onClick = (e: MouseEvent<HTMLDivElement>) => {
    const a = (e.target as HTMLElement).closest("a");
    if (!a) return;
    e.preventDefault();
    const href = a.getAttribute("href");
    if (href && /^https:\/\//i.test(href)) openLink(href);
  };
  return (
    // biome-ignore lint/a11y/useKeyWithClickEvents lint/a11y/noStaticElementInteractions: delegates clicks on the links inside, which are keyboard-reachable themselves
    <div
      onClick={onClick}
      className={cn(
        "markdown selectable text-sm leading-relaxed text-foreground/90",
        "[&_a]:font-semibold [&_a]:text-brand [&_a:hover]:underline",
        "[&_h1]:mt-6 [&_h1]:mb-2 [&_h1]:text-xl [&_h1]:font-extrabold [&_h2]:mt-5 [&_h2]:mb-2 [&_h2]:text-lg [&_h2]:font-extrabold [&_h3]:mt-4 [&_h3]:mb-1.5 [&_h3]:font-bold",
        "[&_p]:my-2.5 [&_ul]:my-2.5 [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:my-2.5 [&_ol]:list-decimal [&_ol]:pl-5 [&_li]:my-1",
        "[&_img]:my-3 [&_img]:inline-block [&_img]:h-auto [&_img]:max-w-full [&_img]:rounded-md",
        "[&_code]:rounded [&_code]:bg-sunken [&_code]:px-1.5 [&_code]:py-0.5 [&_code]:font-mono [&_code]:text-[0.8125rem]",
        "[&_pre]:my-3 [&_pre]:overflow-x-auto [&_pre]:rounded-md [&_pre]:bg-sunken [&_pre]:p-3",
        "[&_blockquote]:my-3 [&_blockquote]:border-l-2 [&_blockquote]:border-rule [&_blockquote]:pl-3 [&_blockquote]:text-muted-foreground",
        "[&_hr]:my-5 [&_hr]:border-rule [&_table]:my-3 [&_td]:border [&_td]:border-rule [&_td]:px-2 [&_td]:py-1 [&_th]:border [&_th]:border-rule [&_th]:px-2 [&_th]:py-1",
        "break-words",
        className,
      )}
      // biome-ignore lint/security/noDangerouslySetInnerHtml: sanitised by DOMPurify in renderMarkdown
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}
