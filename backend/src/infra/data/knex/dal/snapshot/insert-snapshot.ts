import type { Knex } from 'knex';
import type { NewSnapshot } from '../../../../../domain/value-objects/new-snapshot.value-object';
import { toSnapshotInsert } from '../../../mappers/snapshot.mapper';
import { TableName } from '../../knex.tables';

/** Stores the snapshot of one poll. Gives its id. */
export async function insertSnapshot(
  services: { knex: Knex },
  params: { snapshot: NewSnapshot },
): Promise<string> {
  const [row] = await services
    .knex(TableName.SNAPSHOTS)
    .insert(toSnapshotInsert(params.snapshot))
    .returning('id');
  if (row === undefined) {
    throw new Error('The insert of a snapshot returned no row');
  }
  return row.id;
}
