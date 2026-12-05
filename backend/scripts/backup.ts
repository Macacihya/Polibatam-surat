import "dotenv/config";
import prisma from "../lib/prisma";
import backupRepository from "../app/backup/backup.Repository";

async function runCliBackup() {
  try {
    const result = await backupRepository.exportBackup({ saveToDisk: true });
    console.log(
      `[Backup CLI] Berhasil membuat arsip: ${result.savedPath} (${result.stats.size_bytes} bytes, ${result.stats.files_count} file public)`
    );
    await prisma.$disconnect();
    process.exit(0);
  } catch (error) {
    console.error("[Backup CLI] Gagal melakukan backup:", error);
    await prisma.$disconnect();
    process.exit(1);
  }
}

runCliBackup();
