import 'dotenv/config';
import { ensureSeeded, getDbMode } from './data/store.js';
import { reindexAll } from './services/searchService.js';

ensureSeeded()
  .then(async () => {
    const idxResult = await reindexAll().catch(() => null);
    console.log(
      `[Jobify Seed] Completed successfully (db: ${getDbMode()}${
        idxResult ? `, search: ${idxResult.engine}, jobs: ${idxResult.indexedJobs}, candidates: ${idxResult.indexedCandidates}` : ''
      })`
    );
    process.exit(0);
  })
  .catch(err => {
    console.error('[Jobify Seed] Failed:', err);
    process.exit(1);
  });
