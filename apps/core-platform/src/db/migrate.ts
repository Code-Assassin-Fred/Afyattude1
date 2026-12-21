import { DatabaseService } from './database.service.js';

async function main() {
  const db = new DatabaseService({ autoMigrate: false });
  await db.init();
  const applied = await db.runMigrations();
  console.log(`Migrations complete (${db.getMode()}): applied ${applied.length} file(s).`);
  for (const file of applied) {
    console.log(`  + ${file}`);
  }
  await db.close();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
