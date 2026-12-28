export type ContainerCategory = 'ISO_DRY' | 'ISO_REEFER' | 'BOX_TRUCK';

export interface ContainerSpec {
  id: string;
  code: string;
  name: string;
  category: ContainerCategory;
  lengthCm: number;
  widthCm: number;
  heightCm: number;
  doorWidthCm: number;
  doorHeightCm: number;
  tareWeightKg: number;
  maxPayloadKg: number;
  defaultRateUsd: number;
}

export type StackingMode = 'STACKABLE' | 'NON_STACKABLE';
export type PackagingType = 'CARTON' | 'PALLET' | 'CRATE';

export interface CargoSku {
  id: string;
  skuCode: string;
  name: string;
  lengthCm: number;
  widthCm: number;
  heightCm: number;
  weightKg: number;
  quantity: number;
  color: string;
  stackingMode: StackingMode;
  keepUpright: boolean;
  maxStackWeightKg: number;
  unloadingPriority: number; // 1 = unload first (placed near rear doors), higher = deeper in container
  packagingType: PackagingType;
}

export interface PlacedItem {
  instanceId: string;
  skuId: string;
  skuCode: string;
  name: string;
  color: string;
  packagingType: PackagingType;
  stackingMode: StackingMode;
  maxStackWeightKg: number;
  unloadingPriority: number;
  containerIndex: number;
  loadingStep: number;
  x: number; // cm from front bulkhead (0) toward rear doors (lengthCm)
  y: number; // cm from floor (0) upward (heightCm)
  z: number; // cm from left wall (0) to right wall (widthCm)
  dx: number; // oriented length along X (cm)
  dy: number; // oriented height along Y (cm)
  dz: number; // oriented width along Z (cm)
  weightKg: number;
  rotatedLabel: string;
}

export interface CenterOfGravity {
  xCm: number;
  yCm: number;
  zCm: number;
  longitudinalOffsetPct: number; // -50% (front) to +50% (rear), 0 = centered
  lateralOffsetPct: number; // -50% (left) to +50% (right), 0 = centered
  balanceStatus: 'BALANCED' | 'FRONT_HEAVY' | 'REAR_HEAVY' | 'LATERAL_IMBALANCE';
}

export interface PackedContainer {
  containerIndex: number;
  spec: ContainerSpec;
  placedItems: PlacedItem[];
  totalWeightKg: number;
  weightUtilizationPct: number;
  packedVolumeCbm: number;
  containerVolumeCbm: number;
  volumeUtilizationPct: number;
  cog: CenterOfGravity;
}

export interface UnpackedItem {
  skuId: string;
  skuCode: string;
  name: string;
  quantity: number;
  reason: string;
}

export interface PackingResult {
  containers: PackedContainer[];
  unpackedItems: UnpackedItem[];
  totalItemsRequested: number;
  totalItemsPacked: number;
  totalCbm: number;
  totalWeightKg: number;
  overallVolumeUtilizationPct: number;
  overallWeightUtilizationPct: number;
  estimatedTotalFreightUsd: number;
  costPerCbmUsd: number;
  computedAtIso: string;
}

export interface FleetComparisonRow {
  spec: ContainerSpec;
  containersNeeded: number;
  totalItemsPacked: number;
  totalItemsRequested: number;
  unpackedCount: number;
  totalCargoCbm: number;
  totalCapacityCbm: number;
  volumeUtilizationPct: number;
  weightUtilizationPct: number;
  estimatedTotalCostUsd: number;
  costPerCbmUsd: number;
  isFeasible: boolean;
  recommendedTag?: 'BEST_VALUE' | 'HIGHEST_UTILIZATION';
}

export type UserRole = 'ADMIN' | 'LOAD_PLANNER' | 'FINANCE';

export interface LoadPlanRecord {
  id: string;
  shareCode: string;
  title: string;
  originPort: string;
  destinationPort: string;
  containerCode: string;
  skus: CargoSku[];
  totalCbm: number;
  totalWeightKg: number;
  containerCount: number;
  volumeUtilizationPct: number;
  estimatedCostUsd?: number;
  ownerId: string;
  ownerEmail: string;
  createdAt: string;
  updatedAt: string;
}

export interface AuditLogEntry {
  id: string;
  planId: string;
  planTitle: string;
  action: 'CREATED' | 'UPDATED' | 'OPTIMIZED' | 'EXPORTED_PDF' | 'EXPORTED_CSV' | 'SHARED';
  actorEmail: string;
  actorRole: UserRole;
  summary: string;
  timestamp: string;
}
