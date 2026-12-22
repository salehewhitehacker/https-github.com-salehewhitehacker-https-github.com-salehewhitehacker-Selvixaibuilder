import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { buildCustomDomainVerificationToken } from './selvixDeployEngine.ts';
import {
  extractProjectSubdomain,
  generateUniqueSlugCandidates,
  isReservedSubdomain,
  LOCAL_ARTIFACTS_ROOT,
  normalizeCustomDomain,
  normalizeDeploySlug,
  resolveConfinedArtifactDir,
  validateIncomingHostname,
} from './vpsInfrastructure.ts';

test('normalizeDeploySlug produces clean URL-safe subdomains', () => {
  assert.equal(normalizeDeploySlug('My Awesome Shop!!'), 'my-awesome-shop');
  assert.equal(normalizeDeploySlug('---Software  App---'), 'software-app');
  assert.match(normalizeDeploySlug(''), /^selvix-app-/);
  assert.ok(normalizeDeploySlug('a'.repeat(80)).length <= 48);
});

test('reserved platform subdomains are strictly protected', () => {
  for (const name of ['builder', 'api', 'admin', 'www', 'auth', 'supabase', 'mail', 'cdn', 'dev', 'staging']) {
    assert.equal(isReservedSubdomain(name), true, `Expected ${name} to be reserved`);
  }
  assert.equal(isReservedSubdomain('my-bakery'), false);
  assert.equal(isReservedSubdomain('software'), false);
});

test('generateUniqueSlugCandidates resolves duplicate and reserved collisions', () => {
  const res = generateUniqueSlugCandidates('software', ['software', 'software-app'], 4);
  assert.equal(res.suggestedSlug, 'software-web');
  assert.equal(res.alternatives.length, 3);
  assert.ok(!res.alternatives.includes('software'));
  assert.ok(!res.alternatives.includes('software-app'));

  const fromReserved = generateUniqueSlugCandidates('builder', [], 3);
  assert.ok(!isReservedSubdomain(fromReserved.suggestedSlug));
  assert.ok(fromReserved.suggestedSlug.startsWith('builder-'));
});

test('validateIncomingHostname blocks spoofing, traversal, wildcards, and control chars', () => {
  assert.equal(validateIncomingHostname('software.selvixtech.online'), 'software.selvixtech.online');
  assert.equal(validateIncomingHostname('SOFTWARE.SELVIXTECH.ONLINE:443'), 'software.selvixtech.online');
  assert.equal(validateIncomingHostname('evil.com/../../etc/passwd'), null);
  assert.equal(validateIncomingHostname('*.selvixtech.online'), null);
  assert.equal(validateIncomingHostname('user@evil.com'), null);
  assert.equal(validateIncomingHostname('a b.selvixtech.online'), null);
  assert.equal(validateIncomingHostname('..selvixtech.online'), null);
  assert.equal(validateIncomingHostname('host\r\nInjected: true'), null);
});

test('extractProjectSubdomain isolates studio, root, nested, and reserved hosts', () => {
  assert.equal(extractProjectSubdomain('software.selvixtech.online', 'selvixtech.online'), 'software');
  assert.equal(extractProjectSubdomain('builder.selvixtech.online', 'selvixtech.online'), null);
  assert.equal(extractProjectSubdomain('admin.selvixtech.online', 'selvixtech.online'), null);
  assert.equal(extractProjectSubdomain('selvixtech.online', 'selvixtech.online'), null);
  assert.equal(extractProjectSubdomain('a.b.selvixtech.online', 'selvixtech.online'), null);
  assert.equal(extractProjectSubdomain('evil.example.com', 'selvixtech.online'), null);
  assert.equal(
    extractProjectSubdomain('myshop.builder.selvixtech.online', 'builder.selvixtech.online'),
    'myshop'
  );
  assert.equal(
    extractProjectSubdomain('builder.selvixtech.online', 'builder.selvixtech.online'),
    null
  );
  assert.equal(
    extractProjectSubdomain('a.b.builder.selvixtech.online', 'builder.selvixtech.online'),
    null
  );
});

test('normalizeCustomDomain accepts clean FQDNs and rejects unsafe strings', () => {
  assert.equal(normalizeCustomDomain('https://App.MyBrand.co.tz/home'), 'app.mybrand.co.tz');
  assert.equal(normalizeCustomDomain('shop.example.com:8443'), 'shop.example.com');
  assert.equal(normalizeCustomDomain('localhost'), null);
  assert.equal(normalizeCustomDomain('javascript:alert(1)'), null);
});

test('resolveConfinedArtifactDir blocks path traversal outside artifacts root', () => {
  const safe = resolveConfinedArtifactDir('../../etc/passwd', '../run1');
  assert.ok(safe.startsWith(LOCAL_ARTIFACTS_ROOT + path.sep));
  assert.ok(!safe.includes('..'));
});

test('buildCustomDomainVerificationToken is deterministic and scoped per project & domain', () => {
  const t1 = buildCustomDomainVerificationToken('proj-1', 'shop.example.com');
  const t2 = buildCustomDomainVerificationToken('proj-1', 'SHOP.EXAMPLE.COM');
  const t3 = buildCustomDomainVerificationToken('proj-2', 'shop.example.com');
  assert.equal(t1, t2);
  assert.notEqual(t1, t3);
  assert.equal(t1.length, 28);
});

test('wildcard nginx template isolates builder studio and rejects internal paths on tenants', () => {
  const nginxPath = path.resolve(process.cwd(), 'deploy/nginx-selvix-wildcard.conf');
  const conf = fs.readFileSync(nginxPath, 'utf8');
  assert.ok(conf.includes('server_name builder.selvixtech.online;'));
  assert.ok(conf.includes('server_name *.selvixtech.online;'));
  assert.ok(conf.includes('location ~ ^/(api|admin|auth)/'));
  assert.ok(conf.includes('return 403;'));
  assert.ok(!conf.includes('rewrite ^ /app/'));
});
