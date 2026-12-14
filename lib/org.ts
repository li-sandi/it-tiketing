/**
 * Tenant (organization) helpers.
 *
 * Until tenant routing lands (subdomain or slug per organization), every
 * request belongs to the default organization created by migration 0034.
 * Data functions already take an `orgId`, so switching to a resolved org later
 * only changes the callers, not the queries.
 */
export const FALLBACK_ORG_ID = "00000000-0000-4000-8000-000000000001";

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function getDefaultOrgId(): string {
  const configured = process.env.DEFAULT_ORG_ID?.trim();
  return configured && UUID_PATTERN.test(configured) ? configured : FALLBACK_ORG_ID;
}

/** Cache tag scoped to one organization, e.g. `categories:<org id>`. */
export function orgCacheTag(base: string, orgId: string): string {
  return `${base}:${orgId}`;
}
