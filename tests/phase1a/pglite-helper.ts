import type { PGlite } from '@electric-sql/pglite';
import type { DbExecutor } from '../../src/db/pool.ts';

export function createPgLiteExecutor(pg: PGlite): DbExecutor {
  return {
    async query<T extends Record<string, unknown>>(sql: string, params?: unknown[]) {
      if (!params || params.length === 0) {
        const results = await pg.exec(sql);
        const last = results[results.length - 1];
        return {
          rows: ((last?.rows || []) as T[]),
          rowCount: last?.affectedRows ?? last?.rows?.length ?? 0,
        };
      }
      const res = await pg.query<T>(sql, params);
      return {
        rows: res.rows,
        rowCount: res.affectedRows ?? res.rows.length,
      };
    },
  };
}
