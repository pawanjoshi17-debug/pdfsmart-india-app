import assert from 'node:assert/strict';
import test from 'node:test';
import {formatBytes, parsePageRangeGroups, stripExtension, validateImageFile} from '../src/lib/fileUtils.ts';
import {sanitizeFileName} from '../src/lib/storage.ts';
import {getVisualPageSize, visualRectToPdfDraw} from '../src/lib/pdfGeometry.ts';
import {TRANSLATIONS} from '../src/i18n/translations.ts';
import {COMPRESSION_RUNGS, parseTargetKb, selectStartRungIndex} from '../src/lib/compression.ts';
import {
  buildIcsContent,
  buildWhatsAppShareUrl,
  extractEventCandidates,
  formatSummaryForWhatsApp,
  parseDateToIso,
} from '../src/lib/aiActions.ts';
import {SCAN_FILTERS, formatDefaultScanDocName, sanitizePdfBaseName} from '../src/lib/scanFilters.ts';

test('formatBytes formats zero, KB, MB cleanly', () => {
  assert.equal(formatBytes(0), '0 B');
  assert.equal(formatBytes(-10), '0 B');
  assert.equal(formatBytes(512), '512 B');
  assert.equal(formatBytes(1024), '1.0 KB');
  assert.equal(formatBytes(1024 * 1024 * 2.5), '2.50 MB');
});

test('parsePageRangeGroups handles valid and invalid inputs', () => {
  assert.deepEqual(parsePageRangeGroups('1-3, 5', 10), {groups: [[1, 2, 3], [5]]});
  assert.equal(parsePageRangeGroups('', 10).error, 'empty');
  assert.equal(parsePageRangeGroups('1-12', 10).error, 'invalid_range:1-12');
  assert.equal(parsePageRangeGroups('5-2', 10).error, 'invalid_range:5-2');
  assert.equal(parsePageRangeGroups('11', 10).error, 'out_of_range:11');
  assert.equal(parsePageRangeGroups('abc', 10).error, 'invalid_syntax:abc');
});

test('stripExtension strips only the final extension', () => {
  assert.equal(stripExtension('report.final.pdf'), 'report.final');
  assert.equal(stripExtension('notes'), 'notes');
});

test('validateImageFile rejects empty and unsupported types', () => {
  const empty = new File([], 'a.png', {type: 'image/png'});
  assert.equal(validateImageFile(empty).errorKey, 'errEmptyFile');

  const bad = new File(['hello'], 'doc.txt', {type: 'text/plain'});
  assert.equal(validateImageFile(bad).errorKey, 'errInvalidImage');

  const ok = new File(['bytes'], 'photo.webp', {type: 'image/webp'});
  assert.equal(validateImageFile(ok).valid, true);
});

test('sanitizeFileName removes invalid path characters and preserves extension', () => {
  assert.equal(sanitizeFileName('my:bad/file?.pdf', 'old.pdf'), 'mybadfile.pdf');
  assert.equal(sanitizeFileName('renamed', 'old.pdf'), 'renamed.pdf');
  assert.equal(sanitizeFileName('   ', 'fallback.pdf'), 'fallback.pdf');
});

test('getVisualPageSize swaps width and height for 90 and 270 degree rotations', () => {
  const mock = (w: number, h: number, angle: number) => ({
    getSize: () => ({width: w, height: h}),
    getRotation: () => ({angle}),
  });
  assert.deepEqual(getVisualPageSize(mock(600, 800, 0)), {width: 600, height: 800, rotation: 0});
  assert.deepEqual(getVisualPageSize(mock(600, 800, 90)), {width: 800, height: 600, rotation: 90});
  assert.deepEqual(getVisualPageSize(mock(600, 800, 180)), {width: 600, height: 800, rotation: 180});
  assert.deepEqual(getVisualPageSize(mock(600, 800, 270)), {width: 800, height: 600, rotation: 270});
});

test('visualRectToPdfDraw maps visual bottom-left origin correctly across rotations', () => {
  const size = {width: 600, height: 800};
  assert.deepEqual(visualRectToPdfDraw({x: 10, y: 20, width: 100, height: 50}, size, 0), {
    x: 10,
    y: 20,
    width: 100,
    height: 50,
    rotateDeg: 0,
  });
  assert.deepEqual(visualRectToPdfDraw({x: 0, y: 0, width: 800, height: 600}, size, 90), {
    x: 600,
    y: 0,
    width: 800,
    height: 600,
    rotateDeg: 90,
  });
  assert.deepEqual(visualRectToPdfDraw({x: 0, y: 0, width: 600, height: 800}, size, 180), {
    x: 600,
    y: 800,
    width: 600,
    height: 800,
    rotateDeg: 180,
  });
  assert.deepEqual(visualRectToPdfDraw({x: 0, y: 0, width: 800, height: 600}, size, 270), {
    x: 0,
    y: 800,
    width: 800,
    height: 600,
    rotateDeg: -90,
  });
});

test('English and Hindi translation dictionaries share matching top-level keys', () => {
  const enKeys = Object.keys(TRANSLATIONS.en).sort();
  const hiKeys = Object.keys(TRANSLATIONS.hi).sort();
  assert.deepEqual(enKeys, hiKeys);
});

test('parseTargetKb validates and rounds KB targets within bounds', () => {
  assert.equal(parseTargetKb('50'), 50);
  assert.equal(parseTargetKb(' 199.6 '), 200);
  assert.equal(parseTargetKb('15'), 15);
  assert.equal(parseTargetKb('20000'), 20000);
  assert.equal(parseTargetKb(''), null);
  assert.equal(parseTargetKb('abc'), null);
  assert.equal(parseTargetKb('10'), null);
  assert.equal(parseTargetKb('25000'), null);
});

test('COMPRESSION_RUNGS shrink monotonically and selectStartRungIndex scales with page budget', () => {
  for (let i = 1; i < COMPRESSION_RUNGS.length; i++) {
    assert.ok(COMPRESSION_RUNGS[i].scale < COMPRESSION_RUNGS[i - 1].scale);
    assert.ok(COMPRESSION_RUNGS[i].initialQuality < COMPRESSION_RUNGS[i - 1].initialQuality);
  }
  assert.equal(selectStartRungIndex(500 * 1024, 1), 0);
  assert.equal(selectStartRungIndex(200 * 1024, 2), 1);
  assert.equal(selectStartRungIndex(100 * 1024, 2), 2);
  assert.equal(selectStartRungIndex(100 * 1024, 4), 3);
  assert.equal(selectStartRungIndex(50 * 1024, 4), 4);
  assert.equal(selectStartRungIndex(50 * 1024, 10), 5);
});

test('parseDateToIso and extractEventCandidates parse Indian and named dates', () => {
  assert.equal(parseDateToIso('2027-01-21'), '2027-01-21');
  assert.equal(parseDateToIso('21/01/2027'), '2027-01-21');
  assert.equal(parseDateToIso('Thu, 21 Jan 2027'), '2027-01-21');
  assert.equal(parseDateToIso('Jan 21, 2027'), '2027-01-21');
  assert.equal(parseDateToIso('31/02/2027'), null);
  assert.equal(parseDateToIso('no date here'), null);

  const candidates = extractEventCandidates({
    documentType: 'Ticket',
    title: 'IndiGo Flight',
    summary: 'Confirmed booking',
    keyPoints: [],
    importantInfo: [
      {label: 'Departure', value: '21 Jan 2027'},
      {label: 'Return', value: '25/01/2027'},
      {label: 'PNR', value: 'AB12CD'},
    ],
    keywords: [],
  });
  assert.equal(candidates.length, 2);
  assert.equal(candidates[0].dateIso, '2027-01-21');
  assert.equal(candidates[1].dateIso, '2027-01-25');
});

test('buildIcsContent produces valid RFC 5545 all-day event with escaped text', () => {
  const ics = buildIcsContent({
    title: 'Flight, DEL; DED',
    dateIso: '2027-01-31',
    description: 'Line 1\nLine 2',
  });
  assert.ok(ics.includes('BEGIN:VCALENDAR\r\n'));
  assert.ok(ics.includes('DTSTART;VALUE=DATE:20270131\r\n'));
  assert.ok(ics.includes('DTEND;VALUE=DATE:20270201\r\n'));
  assert.ok(ics.includes('SUMMARY:Flight\\, DEL\\; DED\r\n'));
  assert.ok(ics.includes('DESCRIPTION:Line 1\\nLine 2\r\n'));
  assert.ok(ics.includes('END:VCALENDAR\r\n'));
});

test('formatSummaryForWhatsApp and buildWhatsAppShareUrl format EN and HI messages cleanly', () => {
  const report = {
    documentType: 'Invoice',
    title: 'Electricity Bill',
    summary: 'Monthly bill due soon.',
    keyPoints: ['Pay before due date'],
    importantInfo: [{label: 'Amount', value: 'Rs 1,250'}],
    keywords: ['bill'],
  };
  const hiText = formatSummaryForWhatsApp(report, 'bill.pdf', 'hi');
  assert.ok(hiText.includes('*Electricity Bill*'));
  assert.ok(hiText.includes('मुख्य बिंदु:'));
  assert.ok(hiText.includes('PDFSmart India AI से तैयार'));
  const waUrl = buildWhatsAppShareUrl(hiText);
  assert.ok(waUrl.startsWith('https://wa.me/?text='));
});

test('scanFilters defines all 6 presets and formats/sanitizes default scan doc names', () => {
  const ids = SCAN_FILTERS.map((f) => f.id);
  assert.deepEqual(ids, ['no_shadow', 'original', 'lighten', 'magic_color', 'grayscale', 'bw']);
  assert.equal(formatDefaultScanDocName(new Date(2027, 1, 1, 21, 49)), 'New Doc 01-02-2027 21.49');
  assert.equal(sanitizePdfBaseName('  My/Scan:Doc*2027  '), 'MyScanDoc2027');
  assert.ok(sanitizePdfBaseName('   ').startsWith('New Doc '));
});
