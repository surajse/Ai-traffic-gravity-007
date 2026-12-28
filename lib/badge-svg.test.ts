import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildBadgeSvgSpec,
  clampBadgeScore,
  escapeXml,
  getBadgePalette,
  renderBadgeSvg,
  sanitizeBadgeDomain,
} from './badge-svg';

test('escapeXml escapes all XML special characters', () => {
  assert.equal(
    escapeXml(`<script>"x"&'y'</script>`),
    '&lt;script&gt;&quot;x&quot;&amp;&apos;y&apos;&lt;/script&gt;'
  );
});

test('sanitizeBadgeDomain strips ASCII control characters, trims, caps at 48 chars, and falls back', () => {
  assert.equal(sanitizeBadgeDomain('  \u0000\u0007example.com\r\n\u007f  '), 'example.com');
  assert.equal(sanitizeBadgeDomain('\t\n\u001b'), 'unknown');
  const overlong = 'a'.repeat(70);
  assert.equal(sanitizeBadgeDomain(overlong).length, 48);
});

test('buildBadgeSvgSpec prevents XSS injection and keeps entities intact after capping', () => {
  const payload = `"><script>alert(1)</script>&'test.com`;
  const spec = buildBadgeSvgSpec(payload, 92);

  assert.equal(spec.svg.includes('<script>'), false);
  assert.equal(spec.svg.includes('&lt;script&gt;'), true);
  assert.equal(spec.svg.includes('&quot;'), true);
  assert.equal(spec.svg.includes('&amp;'), true);
  assert.equal(spec.svg.includes('&apos;'), true);

  // Entity splitting check: capping occurs on raw text before XML escaping.
  const entityEdge = `${'x'.repeat(47)}&evil`;
  const edgeSpec = buildBadgeSvgSpec(entityEdge, 88);
  assert.equal(edgeSpec.safeDomain.length, 48);
  assert.equal(edgeSpec.svg.includes('x&amp;'), true);
});

test('clampBadgeScore bounds values to 0..100 and defaults NaN to 84', () => {
  assert.equal(clampBadgeScore(-5), 0);
  assert.equal(clampBadgeScore(150), 100);
  assert.equal(clampBadgeScore(Number.NaN), 84);
  assert.equal(clampBadgeScore('not-a-number'), 84);
  assert.equal(clampBadgeScore(null), 84);
  assert.equal(clampBadgeScore('73'), 73);
  assert.equal(clampBadgeScore(0), 0);
  assert.equal(clampBadgeScore(100), 100);
});

test('getBadgePalette maps semantic emerald, amber, and red thresholds', () => {
  assert.deepEqual(getBadgePalette(100), { accent: '#059669', softBg: '#ECFDF5' });
  assert.deepEqual(getBadgePalette(80), { accent: '#059669', softBg: '#ECFDF5' });
  assert.deepEqual(getBadgePalette(79), { accent: '#D97706', softBg: '#FFFBEB' });
  assert.deepEqual(getBadgePalette(55), { accent: '#D97706', softBg: '#FFFBEB' });
  assert.deepEqual(getBadgePalette(54), { accent: '#DC2626', softBg: '#FEF2F2' });
  assert.deepEqual(getBadgePalette(0), { accent: '#DC2626', softBg: '#FEF2F2' });
});

test('dynamic width prevents label-to-pill overlap at max 48-char domains', () => {
  const shortSpec = buildBadgeSvgSpec('a.co', 92);
  const longSpec = buildBadgeSvgSpec('very-long-subdomain-name.marketing.example.com', 41);
  const widestSpec = buildBadgeSvgSpec('W'.repeat(48), 100);

  for (const spec of [shortSpec, longSpec, widestSpec]) {
    const labelEndX = spec.labelPaddingLeft + spec.estimatedLabelWidth;
    assert.ok(
      spec.pillX >= labelEndX + spec.labelPillGap,
      `Expected pillX (${spec.pillX}) >= labelEndX (${labelEndX}) + gap (${spec.labelPillGap}) for ${spec.safeDomain}`
    );
    assert.equal(spec.svg.startsWith('<svg '), true);
    assert.equal(spec.svg.endsWith('</svg>'), true);
    assert.equal(spec.svg.includes(`width="${spec.width}"`), true);
    assert.equal(spec.svg.includes(`viewBox="0 0 ${spec.width} ${spec.height}"`), true);
  }

  assert.ok(widestSpec.width > longSpec.width);
  assert.ok(longSpec.width > shortSpec.width);
  assert.equal(renderBadgeSvg('example.com', 92).includes('92/100'), true);
});
