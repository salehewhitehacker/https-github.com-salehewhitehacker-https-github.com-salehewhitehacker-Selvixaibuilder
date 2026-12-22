import assert from 'node:assert/strict';
import test from 'node:test';
import {
  estimateAiCostMicroUsd,
  isValidPublicHostname,
  maskIpAddress,
  parseUserAgent,
} from './enterpriseTelemetryService.ts';

test('maskIpAddress masks IPv4 and IPv6 addresses safely', () => {
  assert.equal(maskIpAddress('197.250.34.81'), '197.250.34.xxx');
  assert.equal(maskIpAddress('::ffff:10.0.0.15'), '10.0.0.xxx');
  assert.equal(maskIpAddress('2001:db8:85a3::8a2e:370:7334'), '2001:db8:85a3::xxxx');
  assert.equal(maskIpAddress(null), 'unknown');
  assert.equal(maskIpAddress(''), 'unknown');
});

test('parseUserAgent detects category, OS, and browser', () => {
  const mobile = parseUserAgent(
    'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/126.0.0.0 Mobile Safari/537.36'
  );
  assert.equal(mobile.deviceCategory, 'Mobile');
  assert.equal(mobile.os, 'Android');
  assert.equal(mobile.browser, 'Chrome');

  const desktop = parseUserAgent(
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/17.0 Safari/605.1.15'
  );
  assert.equal(desktop.deviceCategory, 'Desktop');
  assert.equal(desktop.os, 'macOS');
  assert.equal(desktop.browser, 'Safari');
});

test('estimateAiCostMicroUsd calculates micro-USD accurately with custom overrides', () => {
  // Default gemini: $0.30/1M input, $1.20/1M output -> 100k in + 50k out = $0.03 + $0.06 = $0.09 = 90000 microUSD
  assert.equal(estimateAiCostMicroUsd('gemini', 'gemini-4-hydrogen', 100_000, 50_000), 90_000);
  // Custom pricing override
  assert.equal(
    estimateAiCostMicroUsd('deepseek', 'deepseek-chat', 1_000_000, 0, {
      'deepseek-chat': { inputPer1MTokensUsd: 0.5, outputPer1MTokensUsd: 2.0 },
    }),
    500_000
  );
});

test('isValidPublicHostname blocks loopback and private IPs while allowing real domains', () => {
  assert.equal(isValidPublicHostname('selvixtech.online'), true);
  assert.equal(isValidPublicHostname('_acme-challenge.selvixtech.online'), true);
  assert.equal(isValidPublicHostname('localhost'), false);
  assert.equal(isValidPublicHostname('127.0.0.1'), false);
  assert.equal(isValidPublicHostname('192.168.1.1'), false);
  assert.equal(isValidPublicHostname('server.internal'), false);
});
