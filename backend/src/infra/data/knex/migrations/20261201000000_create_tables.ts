import type { Knex } from 'knex';

/**
 * The four tables of plan section 4.
 *
 * - Time columns are `timestamptz`. They have no default: the backend sets each time from its clock.
 * - Enum-like columns are `text` with a `CHECK` constraint.
 * - The removal of a competitor removes its listings and its snapshots (`ON DELETE CASCADE`).
 *   `llm_usage` has no reference to a competitor, so its rows stay (R11.8).
 *
 * The value lists are written here and are not imported from `domain`. A migration must not
 * change when the code changes.
 */

const POLL_STATUSES = ['OK', 'INCOMPLETE', 'NOT_LISTED', 'FAILED'];

export async function up(knex: Knex): Promise<void> {
  const timestamptz = { useTz: true };

  await knex.schema.createTable('competitors', (table) => {
    table.uuid('id').primary().defaultTo(knex.fn.uuid());
    table.text('public_id').notNullable().unique({ indexName: 'competitors_public_id_unique' });
    table.text('state').notNullable().checkIn(['ACTIVE', 'PAUSED'], 'competitors_state_check');
    table.timestamp('created_at', timestamptz).notNullable();
    table.timestamp('due_at', timestamptz).notNullable();
    // The reference to `listings` comes after that table exists.
    table.bigInteger('last_listing_id');
    table.boolean('listed');
    table.timestamp('last_polled_at', timestamptz);
    table.text('last_status').checkIn(POLL_STATUSES, 'competitors_last_status_check');
    table.timestamp('last_changed_at', timestamptz);

    // The scheduler: due competitors in the order of their due times (R2.2, R2.3).
    table.index(['due_at'], 'competitors_due_at_active_idx', {
      predicate: knex.whereRaw("state = 'ACTIVE'"),
    });
    // The retention job: is a listing the last listing of a competitor?
    table.index(['last_listing_id'], 'competitors_last_listing_id_idx');
  });

  await knex.schema.createTable('listings', (table) => {
    table.bigIncrements('id');
    table
      .uuid('competitor_id')
      .notNullable()
      .references('id')
      .inTable('competitors')
      .onDelete('CASCADE');
    table.text('title').notNullable();
    table.text('tagline').notNullable();
    table.text('description').notNullable();
    table.text('price_original_text').notNullable();
    table.integer('price_amount_cents');
    table.specificType('price_currency', 'char(3)');
    table
      .text('price_period')
      .checkIn(['MONTH', 'YEAR', 'SEAT_MONTH', 'SEAT_YEAR'], 'listings_price_period_check');
    table.timestamp('created_at', timestamptz).notNullable();

    table.check("?? ~ '^[A-Z]{3}$'", ['price_currency'], 'listings_price_currency_check');
  });

  // The two tables refer to each other, so this reference comes after the two tables.
  // It has no cascade. When a competitor goes, its row and its listings go in one statement.
  await knex.schema.alterTable('competitors', (table) => {
    table.foreign('last_listing_id').references('id').inTable('listings');
  });

  await knex.schema.createTable('snapshots', (table) => {
    table.bigIncrements('id');
    table
      .uuid('competitor_id')
      .notNullable()
      .references('id')
      .inTable('competitors')
      .onDelete('CASCADE');
    table.timestamp('fetched_at', timestamptz).notNullable();
    table.text('status').notNullable().checkIn(POLL_STATUSES, 'snapshots_status_check');
    table
      .text('error')
      .checkIn(['TIMEOUT', 'NETWORK', 'HTTP_ERROR', 'INVALID_BODY'], 'snapshots_error_check');
    table.bigInteger('listing_id').references('id').inTable('listings');
    table.jsonb('partial_listing');
    table.boolean('changed').notNullable();
    table.boolean('first_listing').notNullable();
    table.jsonb('changes').notNullable();
    table.text('summary');
    table
      .text('summary_status')
      .notNullable()
      .checkIn(
        ['NOT_NEEDED', 'PENDING', 'READY', 'FAILED', 'CAP_REACHED', 'CAP_EXPIRED'],
        'snapshots_summary_status_check',
      );
    table
      .text('summary_error')
      .checkIn(['TIMEOUT', 'ERROR', 'INVALID_RESPONSE'], 'snapshots_summary_error_check');
    table.integer('summary_attempts').notNullable().defaultTo(0);
    table.timestamp('summary_retry_at', timestamptz);

    // The summary worker. Only snapshots that wait for a summary are in this index.
    table.index(['fetched_at'], 'snapshots_summary_waiting_idx', {
      predicate: knex.whereRaw("summary_status IN ('PENDING', 'CAP_REACHED')"),
    });
    // The retention job: snapshots older than the limit (R7.2).
    table.index(['fetched_at'], 'snapshots_fetched_at_idx');
    // The retention job: does a snapshot use a listing?
    table.index(['listing_id'], 'snapshots_listing_id_idx');
  });

  // The timeline and its pages (R8.5, R8.6). The schema builder has no option for the
  // order of an index column, so this one index is SQL text.
  await knex.schema.raw(
    'CREATE INDEX snapshots_competitor_id_fetched_at_idx ON snapshots (competitor_id, fetched_at DESC)',
  );

  await knex.schema.createTable('llm_usage', (table) => {
    table.bigIncrements('id');
    table.timestamp('called_at', timestamptz).notNullable();
    table.text('operation').notNullable().checkIn(['CHANGE_SUMMARY'], 'llm_usage_operation_check');
    table.text('model').notNullable();
    table
      .text('result')
      .checkIn(['OK', 'TIMEOUT', 'ERROR', 'INVALID_RESPONSE'], 'llm_usage_result_check');
    table.integer('item_count').notNullable();
    table.integer('duration_ms');
    table.integer('prompt_tokens');
    table.integer('completion_tokens');

    // The daily count (R6.10) and the retention job (R11.9).
    table.index(['called_at'], 'llm_usage_called_at_idx');
  });
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.dropTable('snapshots');
  await knex.schema.alterTable('competitors', (table) => {
    table.dropForeign('last_listing_id');
  });
  await knex.schema.dropTable('listings');
  await knex.schema.dropTable('competitors');
  await knex.schema.dropTable('llm_usage');
}
