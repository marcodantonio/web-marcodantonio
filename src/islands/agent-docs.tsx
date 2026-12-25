import AgentDocs from "@/components/agent-docs";
import SiteShell from "@/components/site-shell";
import { agentDiscoveryLinks } from "@/lib/agent-discovery";

export default function AgentDocsIsland() {
  return <SiteShell lang="en" path={agentDiscoveryLinks.serviceDoc} translated={false} page={AgentDocs} />;
}
