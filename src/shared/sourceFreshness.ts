import type { SourceRef } from './types.ts';

// A downloaded page is evidence of retrieval, never a guarantee of current opening or availability.
export function sourceFreshness(source: SourceRef, now = new Date()) {
  const legacyPrague = /^(official_event|official_venue)$/.test(source.provider) && /https:\/\/(?:www\.)?(?:prague\.eu|hrad\.cz|nm\.cz|restaurace-maitrea\.cz|lehkahlava\.cz)\//.test(source.url);
  const curated = source.provider.startsWith('curated_') || legacyPrague;
  const event = /event/.test(source.provider);
  const checked = Date.parse(source.retrievedAt);
  const maxAge = (event ? 7 : 90) * 86400000;
  const expired = !Number.isFinite(checked) || checked > now.getTime() + 300000 || now.getTime() - checked > maxAge;
  return { curated, expired, label: curated ? expired ? 'Curated source — recheck required' : 'Curated source — not refreshed live'
    : expired ? 'Older source — recheck required' : 'Source retrieved — availability unconfirmed',
    checkedAt: Number.isFinite(checked) ? new Date(checked).toISOString() : null,
    expiresAt: Number.isFinite(checked) ? new Date(checked + maxAge).toISOString() : null };
}
