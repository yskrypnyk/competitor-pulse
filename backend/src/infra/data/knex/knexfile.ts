import { readDatabaseUrl } from '../../config/config';
import { buildKnexConfig } from './knex-config';

// The Knex command line reads this file. It needs only `DATABASE_URL`.
export default buildKnexConfig(readDatabaseUrl(process.env));
