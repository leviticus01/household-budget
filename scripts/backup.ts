// Backs up the database, even while the app is running. Run with: npm run backup
import { backUpDatabase, BACKUPS_TO_KEEP } from '../src/lib/server/db/backup.ts';
import { databaseFile, readBackupDir, readDataDir } from '../src/lib/server/settings.ts';

try {
	const { file, transactions, deleted } = await backUpDatabase(
		databaseFile(readDataDir(process.env.DATA_DIR)),
		readBackupDir(process.env.BACKUP_DIR),
		new Date()
	);
	console.log(`Backed up ${transactions} transactions to ${file}`);
	if (deleted.length > 0) {
		console.log(`Deleted ${deleted.length} older, keeping the newest ${BACKUPS_TO_KEEP}.`);
	}
} catch (error) {
	console.error(`Backup failed: ${error instanceof Error ? error.message : String(error)}`);
	process.exitCode = 1;
}
