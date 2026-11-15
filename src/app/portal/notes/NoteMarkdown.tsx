"use client";
import ReactMarkdown, { defaultUrlTransform } from "react-markdown";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import rehypeKatex from "rehype-katex";

/**
 * Renders a private note. Images are stored as `personal:{path}` and replaced by
 * short-lived signed links; raw HTML is never rendered.
 */
export function NoteMarkdown({ body, links }: { body: string; links: Record<string, string> }) {
  return (
    <div className="prose-spetion">
      <ReactMarkdown remarkPlugins={[remarkGfm, remarkMath]} rehypePlugins={[rehypeKatex]}
        urlTransform={(url) => (url.startsWith("personal:") ? links[url.slice(9)] ?? "" : defaultUrlTransform(url))}>
        {body}
      </ReactMarkdown>
    </div>
  );
}
