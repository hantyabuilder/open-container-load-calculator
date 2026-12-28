import Decimal from 'decimal.js';
import { CONTAINER_FLEET } from './fleet';
import { optimizeContainerLoad } from './packer';
import type { CargoSku, ContainerSpec, FleetComparisonRow } from './types';

export function compareFleetOptions(
  skus: CargoSku[],
  fleet: ContainerSpec[] = CONTAINER_FLEET,
): FleetComparisonRow[] {
  const rows: FleetComparisonRow[] = fleet.map((spec) => {
    const res = optimizeContainerLoad(skus, spec);
    const containersNeeded = res.containers.length;
    const totalCapacityCbm = new Decimal(containersNeeded)
      .times(spec.lengthCm)
      .times(spec.widthCm)
      .times(spec.heightCm)
      .div(1_000_000)
      .toDecimalPlaces(3)
      .toNumber();

    const unpackedCount = res.unpackedItems.reduce((acc, u) => acc + u.quantity, 0);
    const isFeasible = containersNeeded > 0 && unpackedCount === 0;

    return {
      spec,
      containersNeeded,
      totalItemsPacked: res.totalItemsPacked,
      totalItemsRequested: res.totalItemsRequested,
      unpackedCount,
      totalCargoCbm: res.totalCbm,
      totalCapacityCbm,
      volumeUtilizationPct: res.overallVolumeUtilizationPct,
      weightUtilizationPct: res.overallWeightUtilizationPct,
      estimatedTotalCostUsd: res.estimatedTotalFreightUsd,
      costPerCbmUsd: res.costPerCbmUsd,
      isFeasible,
    };
  });

  const feasible = rows.filter((r) => r.isFeasible);
  if (feasible.length > 0) {
    const bestValue = [...feasible].sort(
      (a, b) => a.estimatedTotalCostUsd - b.estimatedTotalCostUsd || b.volumeUtilizationPct - a.volumeUtilizationPct,
    )[0];
    bestValue.recommendedTag = 'BEST_VALUE';

    const bestUtil = [...feasible].sort(
      (a, b) => b.volumeUtilizationPct - a.volumeUtilizationPct || a.estimatedTotalCostUsd - b.estimatedTotalCostUsd,
    )[0];
    if (bestUtil.spec.code !== bestValue.spec.code) {
      bestUtil.recommendedTag = 'HIGHEST_UTILIZATION';
    }
  }

  return rows.sort((a, b) => {
    if (a.isFeasible !== b.isFeasible) return a.isFeasible ? -1 : 1;
    return a.estimatedTotalCostUsd - b.estimatedTotalCostUsd;
  });
}
