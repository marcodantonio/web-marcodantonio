import type { Metadata } from "next";
import { absoluteUrl } from "@/content/site";
import { agentCatalog, agentDiscoveryLinks } from "@/lib/agent-discovery";

export const metadata: Metadata = {
  metadataBase: new URL(absoluteUrl("/")),
  title: "API for AI agents - Marco D'Antonio",
  description: "Addresses and browser tools that AI agents can use on the portfolio of Marco D'Antonio.",
  alternates: { canonical: absoluteUrl("/docs/api") },
};

const FILES = [
  { href: agentDiscoveryLinks.apiCatalog, text: "This page as JSON, for programs." },
  { href: agentDiscoveryLinks.sitemap, text: "The pages of the site, for search engines." },
  { href: agentDiscoveryLinks.robotsTxt, text: "What crawlers may do. Search is welcome, AI training is not." },
  { href: agentDiscoveryLinks.securityTxt, text: "Where to report a security problem." },
];

/** One list of names with their meaning. */
function Facts({ items }: { items: readonly { name: string; href?: string; text: string }[] }) {
  return (
    <dl>
      {items.map(({ name, href, text }) => (
        <div key={name}>
          <dt>{href ? <a href={href}><code>{name}</code></a> : <code>{name}</code>}</dt>
          <dd>{text}</dd>
        </div>
      ))}
    </dl>
  );
}

export default function AgentDocsPage() {
  return (
    <main id="content" data-part="page" tabIndex={-1}>
      <h1 data-part="title">API for AI agents</h1>
      <p data-part="copy" data-size="large">AI assistants and scripts can read the CV and use the site without guessing. This page lists what is available.</p>
      <section aria-labelledby="endpoints">
        <h2 id="endpoints">Addresses</h2>
        <Facts items={agentCatalog.endpoints.map(({ method, path, description }) => ({ name: `${method} ${new URL(path).pathname}`, href: method === "GET" ? new URL(path).pathname : undefined, text: description }))} />
      </section>
      <section aria-labelledby="tools">
        <h2 id="tools">Tools in the browser</h2>
        <p data-part="copy">The home page offers these tools through WebMCP. They work only in a browser that supports it.</p>
        <Facts items={agentCatalog.webmcp.map(({ name, description }) => ({ name, text: description }))} />
      </section>
      <section aria-labelledby="files">
        <h2 id="files">Files</h2>
        <Facts items={FILES.map(({ href, text }) => ({ name: href, href, text }))} />
      </section>
    </main>
  );
}
