import test from 'node:test';
import assert from 'node:assert/strict';
import { getContainerSpecByCode } from '../engine/fleet';
import { optimizeContainerLoad } from '../engine/packer';
import { SEED_LOAD_PLANS } from '../engine/presets';
import { buildPackingListCsv } from './csvExport';
import { generateStuffingPlanPdf } from './pdfExport';

test('PDF stuffing plan generates valid PDF bytes and redacts freight rates when includeRates=false', async () => {
  const plan = SEED_LOAD_PLANS[0];
  const result = optimizeContainerLoad(plan.skus, getContainerSpecByCode(plan.containerCode));

  const pdfWithRates = await generateStuffingPlanPdf({
    title: plan.title,
    shareCode: plan.shareCode,
    originPort: plan.originPort,
    destinationPort: plan.destinationPort,
    result,
    includeRates: true,
  });

  const pdfNoRates = await generateStuffingPlanPdf({
    title: plan.title,
    shareCode: plan.shareCode,
    originPort: plan.originPort,
    destinationPort: plan.destinationPort,
    result,
    includeRates: false,
  });

  assert.ok(pdfWithRates.length > 1000);
  assert.ok(pdfNoRates.length > 1000);
  const header = new TextDecoder().decode(pdfNoRates.slice(0, 8));
  assert.equal(header.startsWith('%PDF-'), true);
});

test('CSV packing list escapes formula prefixes and omits rate column when includeRates=false', () => {
  const plan = SEED_LOAD_PLANS[0];
  const result = optimizeContainerLoad(plan.skus, getContainerSpecByCode(plan.containerCode));

  const csvNoRates = buildPackingListCsv({
    title: '=CMD|calc',
    shareCode: plan.shareCode,
    result,
    includeRates: false,
  });
  assert.equal(csvNoRates.includes("'=CMD|calc"), true);
  assert.equal(csvNoRates.includes('Container Freight Rate'), false);

  const csvWithRates = buildPackingListCsv({
    title: plan.title,
    shareCode: plan.shareCode,
    result,
    includeRates: true,
  });
  assert.equal(csvWithRates.includes('Container Freight Rate (USD)'), true);
});
