import 'dotenv/config';
import { getById, getDbMode, upsert } from '../data/store.js';
import { SEED_SKILL_ASSESSMENTS } from '../data/seedData.js';

// Loads the skill-test question bank only. No demo users, jobs or companies.
async function main() {
  let added = 0;
  for (const assessment of SEED_SKILL_ASSESSMENTS) {
    if (!(await getById('skill_assessments', assessment.id))) {
      await upsert('skill_assessments', assessment.id, assessment);
      added++;
    }
  }
  console.log(`Skill tests ready (${added} added, database: ${getDbMode()}).`);
}

main().then(() => process.exit(0)).catch(err => {
  console.error(`[seed:content] ${err.message}`);
  process.exit(1);
});
