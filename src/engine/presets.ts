import type { CargoSku, LoadPlanRecord } from './types';

export const SKU_COLOR_PALETTE = [
  '#2563EB', // Maritime Cobalt
  '#D97706', // Freight Amber
  '#0D9488', // Port Teal
  '#B45309', // Corrugated Kraft
  '#4F46E5', // Indigo Pallet
  '#059669', // Export Sage
  '#DC2626', // Hazmat/Priority Red
  '#475569', // Steel Crate
];

export interface SeedPlanPreset {
  id: string;
  shareCode: string;
  title: string;
  originPort: string;
  destinationPort: string;
  containerCode: string;
  skus: CargoSku[];
}

export const SEED_LOAD_PLANS: SeedPlanPreset[] = [
  {
    id: 'plan-szx-rtm-solar',
    shareCode: 'SZX-RTM-40HC',
    title: 'Shenzhen → Rotterdam Solar & Storage Export',
    originPort: 'CN-SZX (Yantian)',
    destinationPort: 'NL-RTM (Rotterdam)',
    containerCode: '40HC',
    skus: [
      {
        id: 'sku-inv-50kw',
        skuCode: 'INV-50K-EUR',
        name: '50kW String Inverter Pallet',
        lengthCm: 120,
        widthCm: 100,
        heightCm: 115,
        weightKg: 485,
        quantity: 8,
        color: '#2563EB',
        stackingMode: 'NON_STACKABLE',
        keepUpright: true,
        maxStackWeightKg: 0,
        unloadingPriority: 3,
        packagingType: 'PALLET',
      },
      {
        id: 'sku-bess-rack',
        skuCode: 'LFP-RACK-48V',
        name: 'LiFePO4 Battery Module Crate',
        lengthCm: 110,
        widthCm: 90,
        heightCm: 95,
        weightKg: 340,
        quantity: 10,
        color: '#D97706',
        stackingMode: 'STACKABLE',
        keepUpright: true,
        maxStackWeightKg: 750,
        unloadingPriority: 2,
        packagingType: 'CRATE',
      },
      {
        id: 'sku-meter-box',
        skuCode: 'SM-3PH-CTN',
        name: 'Smart Energy Meter Master Carton',
        lengthCm: 58,
        widthCm: 44,
        heightCm: 42,
        weightKg: 18.5,
        quantity: 48,
        color: '#0D9488',
        stackingMode: 'STACKABLE',
        keepUpright: false,
        maxStackWeightKg: 120,
        unloadingPriority: 1,
        packagingType: 'CARTON',
      },
      {
        id: 'sku-rail-kit',
        skuCode: 'ALU-RAIL-240',
        name: 'Anodized Roof Rail Bundle',
        lengthCm: 240,
        widthCm: 45,
        heightCm: 38,
        weightKg: 72,
        quantity: 12,
        color: '#475569',
        stackingMode: 'STACKABLE',
        keepUpright: true,
        maxStackWeightKg: 500,
        unloadingPriority: 3,
        packagingType: 'CRATE',
      },
    ],
  },
  {
    id: 'plan-ham-ord-cnc',
    shareCode: 'HAM-ORD-40GP',
    title: 'Hamburg → Chicago Precision CNC & Valves',
    originPort: 'DE-HAM (Hamburg)',
    destinationPort: 'US-ORD (Chicago)',
    containerCode: '40GP',
    skus: [
      {
        id: 'sku-cnc-spindle',
        skuCode: 'CNC-SPD-900',
        name: 'CNC Spindle Assembly Crate',
        lengthCm: 140,
        widthCm: 110,
        heightCm: 118,
        weightKg: 780,
        quantity: 6,
        color: '#DC2626',
        stackingMode: 'NON_STACKABLE',
        keepUpright: true,
        maxStackWeightKg: 0,
        unloadingPriority: 3,
        packagingType: 'CRATE',
      },
      {
        id: 'sku-hyd-valve',
        skuCode: 'HYD-VLV-200',
        name: 'Hydraulic Manifold Box',
        lengthCm: 60,
        widthCm: 50,
        heightCm: 45,
        weightKg: 34,
        quantity: 36,
        color: '#B45309',
        stackingMode: 'STACKABLE',
        keepUpright: true,
        maxStackWeightKg: 260,
        unloadingPriority: 2,
        packagingType: 'CARTON',
      },
      {
        id: 'sku-fastener-eu',
        skuCode: 'DIN-FST-EUR',
        name: 'Stainless Fastener Euro Pallet',
        lengthCm: 120,
        widthCm: 80,
        heightCm: 90,
        weightKg: 620,
        quantity: 8,
        color: '#4F46E5',
        stackingMode: 'STACKABLE',
        keepUpright: true,
        maxStackWeightKg: 700,
        unloadingPriority: 1,
        packagingType: 'PALLET',
      },
    ],
  },
  {
    id: 'plan-sgn-lax-reefer',
    shareCode: 'SGN-LAX-40RF',
    title: 'Ho Chi Minh → Los Angeles Cold-Chain Cargo',
    originPort: 'VN-SGN (Cat Lai)',
    destinationPort: 'US-LAX (Los Angeles)',
    containerCode: '40RF',
    skus: [
      {
        id: 'sku-shrimp-ctn',
        skuCode: 'FRZ-SHP-10K',
        name: 'IQF Frozen Shrimp Master Carton',
        lengthCm: 55,
        widthCm: 38,
        heightCm: 32,
        weightKg: 14,
        quantity: 120,
        color: '#0D9488',
        stackingMode: 'STACKABLE',
        keepUpright: true,
        maxStackWeightKg: 140,
        unloadingPriority: 2,
        packagingType: 'CARTON',
      },
      {
        id: 'sku-produce-plt',
        skuCode: 'VENT-DFR-PLT',
        name: 'Ventilated Cold Produce Pallet',
        lengthCm: 120,
        widthCm: 100,
        heightCm: 135,
        weightKg: 410,
        quantity: 8,
        color: '#059669',
        stackingMode: 'NON_STACKABLE',
        keepUpright: true,
        maxStackWeightKg: 0,
        unloadingPriority: 1,
        packagingType: 'PALLET',
      },
    ],
  },
];

export function buildSeedLoadPlanRecords(ownerId = 'seed-admin', ownerEmail = 'admin@example.com'): LoadPlanRecord[] {
  const now = '2026-12-27T08:00:00.000Z';
  return SEED_LOAD_PLANS.map((p) => ({
    ...p,
    totalCbm: 0,
    totalWeightKg: 0,
    containerCount: 1,
    volumeUtilizationPct: 0,
    estimatedCostUsd: 0,
    ownerId,
    ownerEmail,
    createdAt: now,
    updatedAt: now,
  }));
}
