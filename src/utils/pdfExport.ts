import { PDFDocument, rgb, StandardFonts } from 'pdf-lib';
import type { PackingResult } from '../engine/types';

function hexToRgb01(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return [0.25, 0.45, 0.78];
  const r = parseInt(clean.slice(0, 2), 16) / 255;
  const g = parseInt(clean.slice(2, 4), 16) / 255;
  const b = parseInt(clean.slice(4, 6), 16) / 255;
  return [r, g, b];
}

function safePdfText(input: string): string {
  return input
    .replace(/→/g, '->')
    .replace(/×/g, 'x')
    .replace(/[—–]/g, '-')
    .replace(/[^\x20-\x7E\xA0-\xFF]/g, '?');
}

export async function generateStuffingPlanPdf(params: {
  title: string;
  shareCode: string;
  originPort: string;
  destinationPort: string;
  result: PackingResult;
  includeRates: boolean;
}): Promise<Uint8Array> {
  const { title, shareCode, originPort, destinationPort, result, includeRates } = params;
  const pdfDoc = await PDFDocument.create();
  const fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
  const fontMono = await pdfDoc.embedFont(StandardFonts.Courier);

  for (const container of result.containers) {
    let page = pdfDoc.addPage([595.28, 841.89]); // A4 portrait
    const { width, height } = page.getSize();
    let y = height - 44;

    // Header
    page.drawText('CONTAINER STUFFING PLAN & LOADING DIAGRAM', {
      x: 40,
      y,
      size: 13,
      font: fontBold,
      color: rgb(0.08, 0.14, 0.25),
    });
    y -= 18;
    page.drawText(safePdfText(`${title}  |  Ref: ${shareCode}`), {
      x: 40,
      y,
      size: 10,
      font: fontRegular,
      color: rgb(0.25, 0.32, 0.42),
    });
    y -= 14;
    page.drawText(
      safePdfText(
        `Route: ${originPort} -> ${destinationPort}  |  Unit ${container.containerIndex}/${result.containers.length}: ${container.spec.code} (${container.spec.lengthCm}x${container.spec.widthCm}x${container.spec.heightCm} cm)`,
      ),
      {
        x: 40,
        y,
        size: 8.5,
        font: fontRegular,
        color: rgb(0.35, 0.42, 0.52),
      },
    );
    y -= 18;

    // Summary Box
    page.drawRectangle({
      x: 40,
      y: y - 36,
      width: width - 80,
      height: 36,
      color: rgb(0.95, 0.97, 0.99),
      borderColor: rgb(0.82, 0.86, 0.91),
      borderWidth: 0.75,
    });

    const summaryLine1 = `Volume: ${container.packedVolumeCbm.toFixed(3)} / ${container.containerVolumeCbm.toFixed(3)} CBM (${container.volumeUtilizationPct}%)   |   Weight: ${container.totalWeightKg.toFixed(1)} / ${container.spec.maxPayloadKg} kg (${container.weightUtilizationPct}%)`;
    const summaryLine2 = `Items Packed: ${container.placedItems.length}   |   CoG Balance: ${container.cog.balanceStatus} (X=${container.cog.xCm}cm, Z=${container.cog.zCm}cm)${
      includeRates ? `   |   Est. Freight: $${container.spec.defaultRateUsd.toFixed(2)}` : ''
    }`;
    page.drawText(summaryLine1, { x: 50, y: y - 14, size: 8.5, font: fontBold, color: rgb(0.1, 0.16, 0.28) });
    page.drawText(summaryLine2, { x: 50, y: y - 28, size: 8, font: fontRegular, color: rgb(0.25, 0.32, 0.42) });

    y -= 56;

    // Vector Diagrams: Top-Down Plan View (X-Z) & Side Elevation (X-Y)
    const diagramMaxW = width - 80;
    const scale = Math.min(diagramMaxW / container.spec.lengthCm, 95 / container.spec.heightCm);
    const drawL = container.spec.lengthCm * scale;
    const drawW = container.spec.widthCm * scale;
    const drawH = container.spec.heightCm * scale;

    page.drawText('TOP-DOWN PLAN VIEW (Front Bulkhead Left -> Rear Doors Right)', {
      x: 40,
      y,
      size: 8,
      font: fontBold,
      color: rgb(0.18, 0.24, 0.34),
    });
    y -= 8;
    const topBoxY = y - drawW;
    page.drawRectangle({
      x: 40,
      y: topBoxY,
      width: drawL,
      height: drawW,
      borderColor: rgb(0.15, 0.23, 0.36),
      borderWidth: 1.2,
      color: rgb(0.98, 0.99, 1),
    });

    for (const item of container.placedItems) {
      const [r, g, b] = hexToRgb01(item.color);
      const rx = 40 + item.x * scale;
      const ry = topBoxY + item.z * scale;
      const rw = Math.max(1.5, item.dx * scale);
      const rh = Math.max(1.5, item.dz * scale);
      page.drawRectangle({
        x: rx,
        y: ry,
        width: rw,
        height: rh,
        color: rgb(r, g, b),
        opacity: 0.72,
        borderColor: rgb(0.1, 0.14, 0.2),
        borderWidth: 0.4,
      });
      if (rw > 14 && rh > 10) {
        page.drawText(String(item.loadingStep), {
          x: rx + 2,
          y: ry + 2,
          size: 6,
          font: fontBold,
          color: rgb(1, 1, 1),
        });
      }
    }

    y = topBoxY - 18;
    page.drawText('SIDE ELEVATION VIEW (Floor Bottom -> Roof Top)', {
      x: 40,
      y,
      size: 8,
      font: fontBold,
      color: rgb(0.18, 0.24, 0.34),
    });
    y -= 8;
    const sideBoxY = y - drawH;
    page.drawRectangle({
      x: 40,
      y: sideBoxY,
      width: drawL,
      height: drawH,
      borderColor: rgb(0.15, 0.23, 0.36),
      borderWidth: 1.2,
      color: rgb(0.98, 0.99, 1),
    });

    for (const item of container.placedItems) {
      const [r, g, b] = hexToRgb01(item.color);
      const rx = 40 + item.x * scale;
      const ry = sideBoxY + item.y * scale;
      const rw = Math.max(1.5, item.dx * scale);
      const rh = Math.max(1.5, item.dy * scale);
      page.drawRectangle({
        x: rx,
        y: ry,
        width: rw,
        height: rh,
        color: rgb(r, g, b),
        opacity: 0.72,
        borderColor: rgb(0.1, 0.14, 0.2),
        borderWidth: 0.4,
      });
    }

    y = sideBoxY - 22;

    // Step-by-Step Loading Table Header
    const drawTableHeader = (currPage: typeof page, startY: number) => {
      currPage.drawRectangle({
        x: 40,
        y: startY - 16,
        width: width - 80,
        height: 16,
        color: rgb(0.12, 0.2, 0.34),
      });
      currPage.drawText('STEP', { x: 45, y: startY - 11, size: 7.5, font: fontBold, color: rgb(1, 1, 1) });
      currPage.drawText('SKU / ITEM', { x: 82, y: startY - 11, size: 7.5, font: fontBold, color: rgb(1, 1, 1) });
      currPage.drawText('POS X/Y/Z (cm)', { x: 255, y: startY - 11, size: 7.5, font: fontBold, color: rgb(1, 1, 1) });
      currPage.drawText('SIZE LxHxW (cm)', { x: 360, y: startY - 11, size: 7.5, font: fontBold, color: rgb(1, 1, 1) });
      currPage.drawText('WT (kg)', { x: 465, y: startY - 11, size: 7.5, font: fontBold, color: rgb(1, 1, 1) });
      currPage.drawText('STACK', { x: 515, y: startY - 11, size: 7.5, font: fontBold, color: rgb(1, 1, 1) });
      return startY - 28;
    };

    y = drawTableHeader(page, y);

    for (const item of container.placedItems) {
      if (y < 46) {
        page = pdfDoc.addPage([595.28, 841.89]);
        y = height - 44;
        page.drawText(safePdfText(`${title} - Loading Sequence (Cont.)`), {
          x: 40,
          y,
          size: 10,
          font: fontBold,
          color: rgb(0.15, 0.2, 0.3),
        });
        y = drawTableHeader(page, y - 16);
      }

      page.drawText(String(item.loadingStep).padStart(3, '0'), {
        x: 45,
        y,
        size: 7.5,
        font: fontMono,
        color: rgb(0.1, 0.14, 0.22),
      });
      page.drawText(safePdfText(`${item.skuCode} · ${item.name}`.slice(0, 34)), {
        x: 82,
        y,
        size: 7.5,
        font: fontRegular,
        color: rgb(0.1, 0.14, 0.22),
      });
      page.drawText(`${item.x} / ${item.y} / ${item.z}`, {
        x: 255,
        y,
        size: 7.5,
        font: fontMono,
        color: rgb(0.2, 0.26, 0.36),
      });
      page.drawText(safePdfText(`${item.dx}x${item.dy}x${item.dz}`), {
        x: 360,
        y,
        size: 7.5,
        font: fontMono,
        color: rgb(0.2, 0.26, 0.36),
      });
      page.drawText(item.weightKg.toFixed(1), {
        x: 465,
        y,
        size: 7.5,
        font: fontMono,
        color: rgb(0.1, 0.14, 0.22),
      });
      page.drawText(item.stackingMode === 'STACKABLE' ? 'STACK' : 'NO-STK', {
        x: 515,
        y,
        size: 7,
        font: fontBold,
        color: item.stackingMode === 'STACKABLE' ? rgb(0.05, 0.5, 0.35) : rgb(0.78, 0.22, 0.12),
      });

      page.drawLine({
        start: { x: 40, y: y - 4 },
        end: { x: width - 40, y: y - 4 },
        thickness: 0.4,
        color: rgb(0.88, 0.91, 0.95),
      });

      y -= 14;
    }
  }

  return pdfDoc.save();
}
