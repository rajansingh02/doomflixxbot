import { db } from "sdk";
import { sql } from "sdk/db";

export default async function () {
  const test = await db.get(sql`SELECT 1 AS ok`);
  console.log("DATABASE CONNECTION:", test);

  const rows = await db.all(sql`
    SELECT type, name, sql
    FROM sqlite_master
    WHERE name IN (
      'autocaption_sessions',
      'autocaption_files',
      'idx_autocaption_session_episode',
      'cover_sessions'
    )
    ORDER BY type, name
  `);

  console.log("DATABASE CHECK:", rows);
  return { checked: true, connection: test, tables: rows };
}
