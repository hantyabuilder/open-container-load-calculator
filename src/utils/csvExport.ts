import type { PackingResult } from '../engine/types';

function escapeCsvCell(value: string | number | boolean): string {
  const raw = String(value ?? '');
  const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  if (/[",\n\r]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

export function buildPackingListCsv(params: {
  title: string;
  shareCode: string;
  result: PackingResult;
  includeRates: boolean;
}): string {
  const { title, shareCode, result, includeRates } = params;
  const headers = [
    'Plan Title',
    'Share Code',
    'Container #',
    'Container Spec',
    'Loading Step',
    'SKU Code',
    'Item Name',
    'Packaging',
    'Pos X (cm)',
    'Pos Y (cm)',
    'Pos Z (cm)',
    'Oriented Length dx (cm)',
    'Oriented Height dy (cm)',
    'Oriented Width dz (cm)',
    'Orientation',
    'Weight (kg)',
    'Stacking Mode',
    'Unloading Priority',
    ...(includeRates ? ['Container Freight Rate (USD)'] : []),
  ];

  const rows: string[] = [headers.map(escapeCsvCell).join(',')];

  for (const container of result.containers) {
    for (const item of container.placedItems) {
      const row = [
        title,
        shareCode,
        container.containerIndex,
        container.spec.code,
        item.loadingStep,
        item.skuCode,
        item.name,
        item.packagingType,
        item.x,
        item.y,
        item.z,
        item.dx,
        item.dy,
        item.dz,
        item.rotatedLabel,
        item.weightKg,
        item.stackingMode,
        item.unloadingPriority,
        ...(includeRates ? [container.spec.defaultRateUsd] : []),
      ];
      rows.push(row.map(escapeCsvCell).join(','));
    }
  }

  return rows.join('\n');
}

export function triggerFileDownload(content: BlobPart, filename: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
