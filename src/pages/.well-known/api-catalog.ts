import { agentCatalog } from "@/lib/agent-discovery";

export const GET = () => Response.json(agentCatalog);
