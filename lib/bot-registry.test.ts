import test from 'node:test';
import assert from 'node:assert/strict';
import {
  aggregateIntoHourlyRollups,
  classifyAiReferrer,
  classifyUserAgent,
  toStatusClass,
} from './bot-registry';
import type { RawTelemetryEvent } from './types';

test('bot registry classifies verified AI crawlers and AI referrers', () => {
  assert.equal(classifyUserAgent('compatible; OAI-SearchBot/1.0').engine, 'openai');
  assert.equal(classifyUserAgent('compatible; ClaudeBot/1.0').botName, 'ClaudeBot');
  assert.equal(classifyUserAgent('compatible; PerplexityBot/1.0').engine, 'perplexity');
  assert.equal(classifyUserAgent('Mozilla/5.0 Chrome/131.0').bot, null);

  assert.equal(classifyAiReferrer('https://chatgpt.com/c/123').isAiReferral, true);
  assert.equal(classifyAiReferrer('https://www.perplexity.ai/search?q=test').engine, 'perplexity');
  assert.equal(classifyAiReferrer('https://google.com/').isAiReferral, false);
  assert.equal(toStatusClass(402), '402');
  assert.equal(toStatusClass(503), '5xx');
});

test('hourly rollup aggregation compacts repeated bot hits into one D1 row', () => {
  const sample: RawTelemetryEvent[] = [
    {
      id: '1',
      domainId: 'dom_a',
      timestamp: '2026-12-27T14:05:00Z',
      actorType: 'crawler',
      engine: 'openai',
      botName: 'GPTBot',
      botVerified: true,
      verificationMethod: 'IP',
      path: '/pricing',
      statusCode: 200,
      statusClass: '2xx',
      latencyMs: 100,
      userAgent: 'GPTBot',
      referrer: null,
    },
    {
      id: '2',
      domainId: 'dom_a',
      timestamp: '2026-12-27T14:52:00Z',
      actorType: 'crawler',
      engine: 'openai',
      botName: 'GPTBot',
      botVerified: true,
      verificationMethod: 'IP',
      path: '/pricing',
      statusCode: 200,
      statusClass: '2xx',
      latencyMs: 160,
      userAgent: 'GPTBot',
      referrer: null,
    },
  ];

  const rollups = aggregateIntoHourlyRollups(sample);
  assert.equal(rollups.length, 1);
  assert.equal(rollups[0].hour_bucket, '2026-12-27T14:00:00Z');
  assert.equal(rollups[0].hit_count, 2);
  assert.equal(rollups[0].total_latency_ms, 260);
});
