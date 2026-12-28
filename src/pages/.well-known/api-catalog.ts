import type { APIRoute } from 'astro'
import { agentCatalog, agentDiscoveryLinks } from '../../lib/agent-discovery'
import { apiCatalogResponse } from '../../lib/api-catalog'

/** Build this endpoint with the static site. */
export const prerender = true

/** Keep the portfolio endpoint inventory alongside the service documentation links. */
export const GET: APIRoute = ({ site }) =>
  apiCatalogResponse({ site, documents: [agentDiscoveryLinks.serviceDoc], metadata: agentCatalog })
