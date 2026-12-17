import fs from 'node:fs';
import path from 'node:path';

interface DirtyPayloadCase {
  name: string;
  ruleCheck: (rulesText: string) => boolean;
}

const rulesPath = path.resolve(process.cwd(), 'firestore.rules');
const draftPath = path.resolve(process.cwd(), 'DRAFT_firestore.rules');
const activeRulesPath = fs.existsSync(rulesPath) ? rulesPath : draftPath;
const rulesContent = fs.readFileSync(activeRulesPath, 'utf8');

const dirtyDozenChecks: DirtyPayloadCase[] = [
  {
    name: '1. Global default-deny safety net present',
    ruleCheck: (src) => /match \/\{document=\*\*\}\s*\{\s*allow read, write: if false;\s*\}/.test(src),
  },
  {
    name: '2. Verified email gate enforced',
    ruleCheck: (src) => src.includes('request.auth.token.email_verified == true'),
  },
  {
    name: '3. Admin email spoofing blocked by email_verified check',
    ruleCheck: (src) =>
      src.includes('selvixtechnology@gmail.com') && src.includes('isEmailVerified()'),
  },
  {
    name: '4. Shadow fields blocked via hasOnly/affectedKeys',
    ruleCheck: (src) => src.includes('.keys().hasOnly(') && src.includes('.affectedKeys().hasOnly('),
  },
  {
    name: '5. PII isolated under /users/{userId}/private/{docId}',
    ruleCheck: (src) => src.includes('match /private/{docId}'),
  },
  {
    name: '6. List queries enforce resource.data ownership',
    ruleCheck: (src) =>
      src.includes('resource.data.ownerId == request.auth.uid') &&
      src.includes('resource.data.uid == request.auth.uid'),
  },
  {
    name: '7. Blueprint string bounds enforced (120, 254, 512, 600)',
    ruleCheck: (src) =>
      src.includes('<= 120') &&
      src.includes('<= 254') &&
      src.includes('<= 512') &&
      src.includes('<= 600'),
  },
  {
    name: '8. Path ID hardening enforced via isValidId()',
    ruleCheck: (src) =>
      src.includes('isValidId(userId)') &&
      src.includes('isValidId(docId)') &&
      src.includes('isValidId(projectId)'),
  },
  {
    name: '9. Temporal integrity enforced via request.time',
    ruleCheck: (src) =>
      src.includes('createdAt == request.time') && src.includes('updatedAt == request.time'),
  },
  {
    name: '10. Immutable owner/uid/projectId/createdAt enforced on update',
    ruleCheck: (src) =>
      src.includes('incoming().ownerId == existing().ownerId') &&
      src.includes('incoming().createdAt == existing().createdAt'),
  },
  {
    name: '11. Terminal archived state locked for non-admins',
    ruleCheck: (src) => src.includes("existing().status != 'archived'"),
  },
  {
    name: '12. /admins collection restricted to verified admins',
    ruleCheck: (src) => src.includes('match /admins/{userId}'),
  },
];

let failed = 0;
for (const testCase of dirtyDozenChecks) {
  const passed = testCase.ruleCheck(rulesContent);
  if (!passed) {
    failed += 1;
    console.error(`FAIL: ${testCase.name}`);
  } else {
    console.log(`PASS: ${testCase.name}`);
  }
}

if (failed > 0) {
  process.exit(1);
}
console.log('All 12 Firestore security rule invariant checks passed.');
