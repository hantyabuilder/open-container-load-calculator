import Decimal from 'decimal.js';
import type {
  CargoSku,
  CenterOfGravity,
  ContainerSpec,
  PackedContainer,
  PackingResult,
  PlacedItem,
  UnpackedItem,
} from './types';

const EPS = 0.05; // 0.5 mm tolerance for floating-point geometry checks
const MIN_SUPPORT_RATIO = 0.75; // Require 75% bottom face contact when stacked above floor

interface ExtremePoint {
  x: number;
  y: number;
  z: number;
}

interface Orientation {
  dx: number;
  dy: number;
  dz: number;
  label: string;
}

interface InternalBox extends PlacedItem {
  loadAboveKg: number;
}

interface ExpandedUnit {
  instanceId: string;
  sku: CargoSku;
}

function getValidOrientations(sku: CargoSku): Orientation[] {
  const { lengthCm: L, widthCm: W, heightCm: H, keepUpright } = sku;
  const candidates: Orientation[] = keepUpright
    ? [
        { dx: L, dy: H, dz: W, label: '0° (Standard)' },
        { dx: W, dy: H, dz: L, label: '90° Yaw' },
      ]
    : [
        { dx: L, dy: H, dz: W, label: 'L×W×H (Upright)' },
        { dx: W, dy: H, dz: L, label: 'W×L×H (Yaw 90°)' },
        { dx: L, dy: W, dz: H, label: 'L×H×W (Side)' },
        { dx: H, dy: W, dz: L, label: 'H×L×W (Side 90°)' },
        { dx: W, dy: L, dz: H, label: 'W×H×L (Tipped)' },
        { dx: H, dy: L, dz: W, label: 'H×W×L (Tipped 90°)' },
      ];

  const seen = new Set<string>();
  const unique: Orientation[] = [];
  for (const o of candidates) {
    const key = `${o.dx.toFixed(2)}_${o.dy.toFixed(2)}_${o.dz.toFixed(2)}`;
    if (!seen.has(key)) {
      seen.add(key);
      unique.push(o);
    }
  }
  return unique;
}

function boxesOverlap3D(
  ax: number,
  ay: number,
  az: number,
  adx: number,
  ady: number,
  adz: number,
  b: InternalBox,
): boolean {
  return (
    ax < b.x + b.dx - EPS &&
    ax + adx > b.x + EPS &&
    ay < b.y + b.dy - EPS &&
    ay + ady > b.y + EPS &&
    az < b.z + b.dz - EPS &&
    az + adz > b.z + EPS
  );
}

function overlapArea2D(
  ax1: number,
  ax2: number,
  az1: number,
  az2: number,
  bx1: number,
  bx2: number,
  bz1: number,
  bz2: number,
): number {
  const ox = Math.max(0, Math.min(ax2, bx2) - Math.max(ax1, bx1));
  const oz = Math.max(0, Math.min(az2, bz2) - Math.max(az1, bz1));
  return ox * oz;
}

function evaluateSupport(
  x: number,
  y: number,
  z: number,
  dx: number,
  dz: number,
  weightKg: number,
  placed: InternalBox[],
): { valid: boolean; supporters: Array<{ box: InternalBox; shareWeightKg: number }> } {
  if (y <= EPS) {
    return { valid: true, supporters: [] };
  }

  const baseArea = dx * dz;
  if (baseArea <= 0) return { valid: false, supporters: [] };

  let supportedArea = 0;
  const supporters: Array<{ box: InternalBox; area: number }> = [];

  for (const box of placed) {
    const topY = box.y + box.dy;
    if (Math.abs(topY - y) <= EPS) {
      const area = overlapArea2D(x, x + dx, z, z + dz, box.x, box.x + box.dx, box.z, box.z + box.dz);
      if (area > EPS) {
        if (box.stackingMode === 'NON_STACKABLE') {
          return { valid: false, supporters: [] };
        }
        supportedArea += area;
        supporters.push({ box, area });
      }
    }
  }

  if (supportedArea / baseArea < MIN_SUPPORT_RATIO) {
    return { valid: false, supporters: [] };
  }

  const weightedSupporters: Array<{ box: InternalBox; shareWeightKg: number }> = [];
  for (const s of supporters) {
    const shareWeightKg = weightKg * (s.area / supportedArea);
    if (s.box.maxStackWeightKg > 0 && s.box.loadAboveKg + shareWeightKg > s.box.maxStackWeightKg + EPS) {
      return { valid: false, supporters: [] };
    }
    weightedSupporters.push({ box: s.box, shareWeightKg });
  }

  return { valid: true, supporters: weightedSupporters };
}

function canFitInEmptyContainer(sku: CargoSku, spec: ContainerSpec): { ok: boolean; reason?: string } {
  if (sku.weightKg > spec.maxPayloadKg) {
    return {
      ok: false,
      reason: `Unit weight (${sku.weightKg} kg) exceeds container max payload (${spec.maxPayloadKg} kg).`,
    };
  }
  const orientations = getValidOrientations(sku);
  const fitsDim = orientations.some(
    (o) =>
      o.dx <= spec.lengthCm + EPS &&
      o.dy <= spec.heightCm + EPS &&
      o.dz <= spec.widthCm + EPS,
  );
  if (!fitsDim) {
    return {
      ok: false,
      reason: `Dimensions (${sku.lengthCm}×${sku.widthCm}×${sku.heightCm} cm) exceed ${spec.code} internal bounds (${spec.lengthCm}×${spec.widthCm}×${spec.heightCm} cm)${sku.keepUpright ? ' with Keep Upright locked' : ''}.`,
    };
  }
  return { ok: true };
}

function computeCenterOfGravity(placed: PlacedItem[], spec: ContainerSpec): CenterOfGravity {
  if (placed.length === 0) {
    return {
      xCm: spec.lengthCm / 2,
      yCm: 0,
      zCm: spec.widthCm / 2,
      longitudinalOffsetPct: 0,
      lateralOffsetPct: 0,
      balanceStatus: 'BALANCED',
    };
  }

  let totalWeight = new Decimal(0);
  let sumWX = new Decimal(0);
  let sumWY = new Decimal(0);
  let sumWZ = new Decimal(0);

  for (const item of placed) {
    const w = new Decimal(item.weightKg);
    totalWeight = totalWeight.plus(w);
    sumWX = sumWX.plus(w.times(item.x + item.dx / 2));
    sumWY = sumWY.plus(w.times(item.y + item.dy / 2));
    sumWZ = sumWZ.plus(w.times(item.z + item.dz / 2));
  }

  if (totalWeight.lte(0)) {
    return {
      xCm: spec.lengthCm / 2,
      yCm: 0,
      zCm: spec.widthCm / 2,
      longitudinalOffsetPct: 0,
      lateralOffsetPct: 0,
      balanceStatus: 'BALANCED',
    };
  }

  const xCm = sumWX.div(totalWeight).toDecimalPlaces(1).toNumber();
  const yCm = sumWY.div(totalWeight).toDecimalPlaces(1).toNumber();
  const zCm = sumWZ.div(totalWeight).toDecimalPlaces(1).toNumber();

  const longOffset = new Decimal(xCm)
    .minus(spec.lengthCm / 2)
    .div(spec.lengthCm)
    .times(100)
    .toDecimalPlaces(1)
    .toNumber();
  const latOffset = new Decimal(zCm)
    .minus(spec.widthCm / 2)
    .div(spec.widthCm)
    .times(100)
    .toDecimalPlaces(1)
    .toNumber();

  let balanceStatus: CenterOfGravity['balanceStatus'] = 'BALANCED';
  if (Math.abs(latOffset) > 10) {
    balanceStatus = 'LATERAL_IMBALANCE';
  } else if (longOffset < -12) {
    balanceStatus = 'FRONT_HEAVY';
  } else if (longOffset > 12) {
    balanceStatus = 'REAR_HEAVY';
  }

  return {
    xCm,
    yCm,
    zCm,
    longitudinalOffsetPct: longOffset,
    lateralOffsetPct: latOffset,
    balanceStatus,
  };
}

function deduplicateExtremePoints(points: ExtremePoint[], spec: ContainerSpec, placed: InternalBox[]): ExtremePoint[] {
  const map = new Map<string, ExtremePoint>();
  for (const pt of points) {
    if (pt.x < -EPS || pt.y < -EPS || pt.z < -EPS) continue;
    if (pt.x >= spec.lengthCm - EPS || pt.y >= spec.heightCm - EPS || pt.z >= spec.widthCm - EPS) continue;

    // Skip points strictly inside an existing box
    let inside = false;
    for (const b of placed) {
      if (
        pt.x >= b.x + EPS &&
        pt.x < b.x + b.dx - EPS &&
        pt.y >= b.y + EPS &&
        pt.y < b.y + b.dy - EPS &&
        pt.z >= b.z + EPS &&
        pt.z < b.z + b.dz - EPS
      ) {
        inside = true;
        break;
      }
    }
    if (inside) continue;

    const rx = Math.max(0, Math.round(pt.x * 10) / 10);
    const ry = Math.max(0, Math.round(pt.y * 10) / 10);
    const rz = Math.max(0, Math.round(pt.z * 10) / 10);
    const key = `${rx}_${ry}_${rz}`;
    if (!map.has(key)) {
      map.set(key, { x: rx, y: ry, z: rz });
    }
  }
  return Array.from(map.values()).sort((a, b) => a.x - b.x || a.y - b.y || a.z - b.z);
}

export function optimizeContainerLoad(
  skus: CargoSku[],
  spec: ContainerSpec,
  options: { maxContainers?: number } = {},
): PackingResult {
  const maxContainers = options.maxContainers ?? 20;
  const unpackedMap = new Map<string, UnpackedItem>();
  const packableUnits: ExpandedUnit[] = [];
  let totalItemsRequested = 0;

  for (const sku of skus) {
    if (sku.quantity <= 0) continue;
    totalItemsRequested += sku.quantity;
    const check = canFitInEmptyContainer(sku, spec);
    if (!check.ok) {
      unpackedMap.set(sku.id, {
        skuId: sku.id,
        skuCode: sku.skuCode,
        name: sku.name,
        quantity: sku.quantity,
        reason: check.reason ?? 'Exceeds container limits',
      });
      continue;
    }
    for (let i = 0; i < sku.quantity; i++) {
      packableUnits.push({
        instanceId: `${sku.id}#${i + 1}`,
        sku,
      });
    }
  }

  // Deterministic ordering:
  // 1. Unloading priority descending (higher = unloaded last -> goes deepest at front x=0)
  // 2. Heavy & non-stackable items or larger footprint first so base tiers are solid
  // 3. Volume descending, then SKU ID for strict determinism
  packableUnits.sort((a, b) => {
    if (b.sku.unloadingPriority !== a.sku.unloadingPriority) {
      return b.sku.unloadingPriority - a.sku.unloadingPriority;
    }
    if (a.sku.stackingMode !== b.sku.stackingMode) {
      // Stackable sturdy items first if same priority? Actually heavy items first, and non-stackable placed on top or dedicated floor slots
      return b.sku.weightKg - a.sku.weightKg;
    }
    const volA = a.sku.lengthCm * a.sku.widthCm * a.sku.heightCm;
    const volB = b.sku.lengthCm * b.sku.widthCm * b.sku.heightCm;
    if (volB !== volA) return volB - volA;
    if (b.sku.weightKg !== a.sku.weightKg) return b.sku.weightKg - a.sku.weightKg;
    return a.instanceId.localeCompare(b.instanceId);
  });

  const containers: PackedContainer[] = [];
  let remainingUnits = [...packableUnits];
  const containerVolCbm = new Decimal(spec.lengthCm)
    .times(spec.widthCm)
    .times(spec.heightCm)
    .div(1_000_000);

  while (remainingUnits.length > 0 && containers.length < maxContainers) {
    const containerIndex = containers.length + 1;
    const placed: InternalBox[] = [];
    let extremePoints: ExtremePoint[] = [{ x: 0, y: 0, z: 0 }];
    let currentWeightKg = 0;
    let currentMomentZ = 0; // for lateral CoG balancing
    const nextRemaining: ExpandedUnit[] = [];

    for (const unit of remainingUnits) {
      if (currentWeightKg + unit.sku.weightKg > spec.maxPayloadKg + EPS) {
        nextRemaining.push(unit);
        continue;
      }

      const orientations = getValidOrientations(unit.sku);
      let bestCandidate: {
        x: number;
        y: number;
        z: number;
        o: Orientation;
        supporters: Array<{ box: InternalBox; shareWeightKg: number }>;
        score: number;
      } | null = null;

      for (const ep of extremePoints) {
        for (const o of orientations) {
          if (
            ep.x + o.dx > spec.lengthCm + EPS ||
            ep.y + o.dy > spec.heightCm + EPS ||
            ep.z + o.dz > spec.widthCm + EPS
          ) {
            continue;
          }

          let collides = false;
          for (const b of placed) {
            if (boxesOverlap3D(ep.x, ep.y, ep.z, o.dx, o.dy, o.dz, b)) {
              collides = true;
              break;
            }
          }
          if (collides) continue;

          const support = evaluateSupport(ep.x, ep.y, ep.z, o.dx, o.dz, unit.sku.weightKg, placed);
          if (!support.valid) continue;

          // Score balances back-to-front packing (low x), gravity (low y), and lateral CoG balance
          const newTotalW = currentWeightKg + unit.sku.weightKg;
          const newCogZ =
            newTotalW > 0
              ? (currentMomentZ + unit.sku.weightKg * (ep.z + o.dz / 2)) / newTotalW
              : spec.widthCm / 2;
          const lateralDeviation = Math.abs(newCogZ - spec.widthCm / 2);

          // Also reward snug fit with container walls or existing boxes (minimal wasted gap)
          const nonStackableFloorPenalty =
            unit.sku.stackingMode === 'NON_STACKABLE' && ep.y < EPS ? 15 : 0;

          const score =
            ep.x * 100 +
            ep.y * 22 +
            lateralDeviation * 8 +
            ep.z * 0.5 +
            nonStackableFloorPenalty;

          if (!bestCandidate || score < bestCandidate.score) {
            bestCandidate = {
              x: ep.x,
              y: ep.y,
              z: ep.z,
              o,
              supporters: support.supporters,
              score,
            };
          }
        }
      }

      if (bestCandidate) {
        const { x, y, z, o, supporters } = bestCandidate;
        for (const s of supporters) {
          s.box.loadAboveKg += s.shareWeightKg;
        }

        const box: InternalBox = {
          instanceId: unit.instanceId,
          skuId: unit.sku.id,
          skuCode: unit.sku.skuCode,
          name: unit.sku.name,
          color: unit.sku.color,
          packagingType: unit.sku.packagingType,
          stackingMode: unit.sku.stackingMode,
          maxStackWeightKg: unit.sku.maxStackWeightKg,
          unloadingPriority: unit.sku.unloadingPriority,
          containerIndex,
          loadingStep: placed.length + 1,
          x: Math.round(x * 10) / 10,
          y: Math.round(y * 10) / 10,
          z: Math.round(z * 10) / 10,
          dx: o.dx,
          dy: o.dy,
          dz: o.dz,
          weightKg: unit.sku.weightKg,
          rotatedLabel: o.label,
          loadAboveKg: 0,
        };

        placed.push(box);
        currentWeightKg += unit.sku.weightKg;
        currentMomentZ += unit.sku.weightKg * (z + o.dz / 2);

        // Generate candidate extreme points from the newly placed item
        extremePoints.push(
          { x: x + o.dx, y, z },
          { x, y: y + o.dy, z },
          { x, y, z: z + o.dz },
          { x: x + o.dx, y: 0, z: 0 },
          { x, y: 0, z: z + o.dz },
        );

        // Project onto neighboring boxes for tight corner packing
        for (const other of placed) {
          if (other === box) continue;
          if (other.x + other.dx <= x + o.dx && other.y <= y) {
            extremePoints.push({ x: x + o.dx, y: other.y, z });
          }
          if (other.z + other.dz <= z + o.dz && other.y <= y) {
            extremePoints.push({ x, y: other.y, z: z + o.dz });
          }
        }

        extremePoints = deduplicateExtremePoints(extremePoints, spec, placed);
      } else {
        nextRemaining.push(unit);
      }
    }

    if (placed.length === 0) {
      // Safety break if nothing could be placed into an empty container
      for (const rem of nextRemaining) {
        const existing = unpackedMap.get(rem.sku.id);
        if (existing) {
          existing.quantity += 1;
        } else {
          unpackedMap.set(rem.sku.id, {
            skuId: rem.sku.id,
            skuCode: rem.sku.skuCode,
            name: rem.sku.name,
            quantity: 1,
            reason: 'Could not fit within container bounds/constraints.',
          });
        }
      }
      break;
    }

    // Re-number loading steps strictly in physical loading order:
    // deepest X first -> lowest Y first -> left-to-right Z first
    const orderedPlaced = [...placed]
      .sort((a, b) => a.x - b.x || a.y - b.y || a.z - b.z)
      .map((item, idx) => {
        const { loadAboveKg: _ignored, ...cleanItem } = item;
        return {
          ...cleanItem,
          loadingStep: idx + 1,
        };
      });

    let packedVol = new Decimal(0);
    let weightSum = new Decimal(0);
    for (const item of orderedPlaced) {
      packedVol = packedVol.plus(
        new Decimal(item.dx).times(item.dy).times(item.dz).div(1_000_000),
      );
      weightSum = weightSum.plus(item.weightKg);
    }

    const volUtil = containerVolCbm.gt(0)
      ? packedVol.div(containerVolCbm).times(100).toDecimalPlaces(2).toNumber()
      : 0;
    const weightUtil = new Decimal(spec.maxPayloadKg).gt(0)
      ? weightSum.div(spec.maxPayloadKg).times(100).toDecimalPlaces(2).toNumber()
      : 0;

    containers.push({
      containerIndex,
      spec,
      placedItems: orderedPlaced,
      totalWeightKg: weightSum.toDecimalPlaces(2).toNumber(),
      weightUtilizationPct: weightUtil,
      packedVolumeCbm: packedVol.toDecimalPlaces(3).toNumber(),
      containerVolumeCbm: containerVolCbm.toDecimalPlaces(3).toNumber(),
      volumeUtilizationPct: volUtil,
      cog: computeCenterOfGravity(orderedPlaced, spec),
    });

    remainingUnits = nextRemaining;
  }

  // Any leftover units after maxContainers
  for (const rem of remainingUnits) {
    const existing = unpackedMap.get(rem.sku.id);
    if (existing) {
      existing.quantity += 1;
    } else {
      unpackedMap.set(rem.sku.id, {
        skuId: rem.sku.id,
        skuCode: rem.sku.skuCode,
        name: rem.sku.name,
        quantity: 1,
        reason: `Exceeded max container fleet limit (${maxContainers}).`,
      });
    }
  }

  let totalPacked = 0;
  let totalCbmDec = new Decimal(0);
  let totalWeightDec = new Decimal(0);
  let totalCapCbmDec = new Decimal(0);
  let totalMaxWeightDec = new Decimal(0);

  for (const c of containers) {
    totalPacked += c.placedItems.length;
    totalCbmDec = totalCbmDec.plus(c.packedVolumeCbm);
    totalWeightDec = totalWeightDec.plus(c.totalWeightKg);
    totalCapCbmDec = totalCapCbmDec.plus(c.containerVolumeCbm);
    totalMaxWeightDec = totalMaxWeightDec.plus(c.spec.maxPayloadKg);
  }

  const totalCostDec = new Decimal(containers.length).times(spec.defaultRateUsd);
  const costPerCbmDec = totalCbmDec.gt(0) ? totalCostDec.div(totalCbmDec) : new Decimal(0);

  return {
    containers,
    unpackedItems: Array.from(unpackedMap.values()),
    totalItemsRequested,
    totalItemsPacked: totalPacked,
    totalCbm: totalCbmDec.toDecimalPlaces(3).toNumber(),
    totalWeightKg: totalWeightDec.toDecimalPlaces(2).toNumber(),
    overallVolumeUtilizationPct: totalCapCbmDec.gt(0)
      ? totalCbmDec.div(totalCapCbmDec).times(100).toDecimalPlaces(2).toNumber()
      : 0,
    overallWeightUtilizationPct: totalMaxWeightDec.gt(0)
      ? totalWeightDec.div(totalMaxWeightDec).times(100).toDecimalPlaces(2).toNumber()
      : 0,
    estimatedTotalFreightUsd: totalCostDec.toDecimalPlaces(2).toNumber(),
    costPerCbmUsd: costPerCbmDec.toDecimalPlaces(2).toNumber(),
    computedAtIso: new Date().toISOString(),
  };
}
