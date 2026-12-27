import type { PoolClient } from "pg";

import { pool } from "../config/database";

/** Something that can run queries: the pool, or one client inside a transaction. */
export type Db = Pick<PoolClient, "query">;

/** Runs the work as one unit: everything is saved, or nothing. */
export async function inTransaction<T>(work: (client: PoolClient) => Promise<T>): Promise<T> {
    const client = await pool.connect();

    try {
        await client.query("BEGIN");
        const result = await work(client);
        await client.query("COMMIT");
        return result;
    } catch (error) {
        await client.query("ROLLBACK");
        throw error;
    } finally {
        client.release();
    }
}
