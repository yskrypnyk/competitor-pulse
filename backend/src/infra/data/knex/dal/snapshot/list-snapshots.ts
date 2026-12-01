import type { Knex } from 'knex';
import type { Snapshot } from '../../../../../domain/entities/snapshot.entity';
import { type SnapshotWithListingRow, toSnapshot } from '../../../mappers/snapshot.mapper';
import { TableName } from '../../knex.tables';

/**
 * Gives the snapshots of one competitor, newest first (R8.5), each with the fields of its listing.
 * It uses the index on `(competitor_id, fetched_at DESC)`.
 *
 * @param params.competitorId The internal identity of the competitor.
 * @param params.limit The maximum number of snapshots.
 * @param params.before Only snapshots whose `fetchedAt` is earlier. `null` is no limit of time.
 */
export async function listSnapshots(
  services: { knex: Knex },
  params: { competitorId: string; limit: number; before: Date | null },
): Promise<Snapshot[]> {
  const query = services
    .knex(TableName.SNAPSHOTS)
    .leftJoin(TableName.LISTINGS, 'listings.id', 'snapshots.listing_id')
    .where('snapshots.competitor_id', params.competitorId)
    .orderBy([
      { column: 'snapshots.fetched_at', order: 'desc' },
      { column: 'snapshots.id', order: 'desc' },
    ])
    .limit(params.limit);
  if (params.before !== null) {
    void query.where('snapshots.fetched_at', '<', params.before);
  }

  const rows = await query.select<SnapshotWithListingRow[]>('snapshots.*', {
    listing_title: 'listings.title',
    listing_tagline: 'listings.tagline',
    listing_description: 'listings.description',
    listing_price_original_text: 'listings.price_original_text',
    listing_price_amount_cents: 'listings.price_amount_cents',
    listing_price_currency: 'listings.price_currency',
    listing_price_period: 'listings.price_period',
  });
  return rows.map(toSnapshot);
}
