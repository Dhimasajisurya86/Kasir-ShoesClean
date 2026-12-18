import process from 'node:process';
import { prisma } from '../src/lib/prisma';
import { ensureInitialData } from '../src/lib/bootstrap';

async function main() {
  await ensureInitialData();
  console.log('Seed master data & default admin completed successfully!');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
