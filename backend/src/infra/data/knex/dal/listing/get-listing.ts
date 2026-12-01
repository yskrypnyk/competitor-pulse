import type { Knex } from 'knex';
import type { StoredListing } from '../../../../../domain/entities/stored-listing.entity';
import { toStoredListing } from '../../../mappers/listing.mapper';
import { TableName } from '../../knex.tables';

/** Reads a stored listing. Gives `null` if no listing has this id. */
export async function getListing(
  services: { knex: Knex },
  params: { id: string },
): Promise<StoredListing | null> {
  const row = await services.knex(TableName.LISTINGS).where({ id: params.id }).first();
  return row === undefined ? null : toStoredListing(row);
}
