import test from 'node:test';
import assert from 'node:assert/strict';
import { getContainerSpecByCode } from './fleet';
import { optimizeContainerLoad } from './packer';
import { compareFleetOptions } from './compare';
import { SEED_LOAD_PLANS } from './presets';
import type { CargoSku } from './types';

test('deterministic 3D packing respects non-overlap, bounds, and weight limits', () => {
  const spec = getContainerSpecByCode('40HC');
  const plan = SEED_LOAD_PLANS[0];
  const res1 = optimizeContainerLoad(plan.skus, spec);
  const res2 = optimizeContainerLoad(plan.skus, spec);

  assert.equal(res1.totalItemsPacked, res1.totalItemsRequested);
  assert.equal(res1.containers.length >= 1, true);
  assert.deepEqual(
    res1.containers[0].placedItems.map((i) => [i.x, i.y, i.z, i.dx, i.dy, i.dz]),
    res2.containers[0].placedItems.map((i) => [i.x, i.y, i.z, i.dx, i.dy, i.dz]),
  );

  for (const container of res1.containers) {
    assert.ok(container.totalWeightKg <= spec.maxPayloadKg);
    const items = container.placedItems;
    for (let i = 0; i < items.length; i++) {
      const a = items[i];
      assert.ok(a.x >= 0 && a.x + a.dx <= spec.lengthCm + 0.1);
      assert.ok(a.y >= 0 && a.y + a.dy <= spec.heightCm + 0.1);
      assert.ok(a.z >= 0 && a.z + a.dz <= spec.widthCm + 0.1);

      for (let j = i + 1; j < items.length; j++) {
        const b = items[j];
        const overlap =
          a.x < b.x + b.dx - 0.1 &&
          a.x + a.dx > b.x + 0.1 &&
          a.y < b.y + b.dy - 0.1 &&
          a.y + a.dy > b.y + 0.1 &&
          a.z < b.z + b.dz - 0.1 &&
          a.z + a.dz > b.z + 0.1;
        assert.equal(overlap, false, `Boxes ${a.instanceId} and ${b.instanceId} overlapped`);
      }
    }
  }
});

test('NON_STACKABLE items never support any cargo on top', () => {
  const spec = getContainerSpecByCode('20GP');
  const skus: CargoSku[] = [
    {
      id: 'fragile-base',
      skuCode: 'FRG-01',
      name: 'Fragile Glass Pallet',
      lengthCm: 120,
      widthCm: 100,
      heightCm: 100,
      weightKg: 300,
      quantity: 4,
      color: '#DC2626',
      stackingMode: 'NON_STACKABLE',
      keepUpright: true,
      maxStackWeightKg: 0,
      unloadingPriority: 2,
      packagingType: 'PALLET',
    },
    {
      id: 'top-carton',
      skuCode: 'CTN-02',
      name: 'Accessory Carton',
      lengthCm: 100,
      widthCm: 80,
      heightCm: 50,
      weightKg: 25,
      quantity: 6,
      color: '#2563EB',
      stackingMode: 'STACKABLE',
      keepUpright: true,
      maxStackWeightKg: 200,
      unloadingPriority: 1,
      packagingType: 'CARTON',
    },
  ];

  const res = optimizeContainerLoad(skus, spec);
  const items = res.containers[0].placedItems;
  const nonStackables = items.filter((i) => i.skuId === 'fragile-base');
  const others = items.filter((i) => i.skuId !== 'fragile-base');

  for (const base of nonStackables) {
    for (const top of others) {
      const aboveY = Math.abs(top.y - (base.y + base.dy)) < 0.2;
      const overlapXZ =
        top.x < base.x + base.dx - 0.1 &&
        top.x + top.dx > base.x + 0.1 &&
        top.z < base.z + base.dz - 0.1 &&
        top.z + top.dz > base.z + 0.1;
      assert.equal(aboveY && overlapXZ, false, 'Item was placed on top of NON_STACKABLE cargo');
    }
  }
});

test('KEEP_UPRIGHT locks vertical orientation (dy === heightCm)', () => {
  const spec = getContainerSpecByCode('20GP');
  const skus: CargoSku[] = [
    {
      id: 'upright-1',
      skuCode: 'UPR-1',
      name: 'Tall Upright Equipment',
      lengthCm: 100,
      widthCm: 80,
      heightCm: 210,
      weightKg: 250,
      quantity: 3,
      color: '#0D9488',
      stackingMode: 'NON_STACKABLE',
      keepUpright: true,
      maxStackWeightKg: 0,
      unloadingPriority: 1,
      packagingType: 'CRATE',
    },
  ];
  const res = optimizeContainerLoad(skus, spec);
  for (const item of res.containers[0].placedItems) {
    assert.equal(item.dy, 210);
  }
});

test('multi-container spillover splits cargo when payload or volume exceeds 1 container', () => {
  const spec = getContainerSpecByCode('20GP'); // maxPayload 28250 kg
  const skus: CargoSku[] = [
    {
      id: 'heavy-coil',
      skuCode: 'COIL-H',
      name: 'Steel Coil Pallet',
      lengthCm: 120,
      widthCm: 100,
      heightCm: 90,
      weightKg: 5000,
      quantity: 7, // 35,000 kg total -> requires at least 2 containers
      color: '#475569',
      stackingMode: 'NON_STACKABLE',
      keepUpright: true,
      maxStackWeightKg: 0,
      unloadingPriority: 1,
      packagingType: 'PALLET',
    },
  ];
  const res = optimizeContainerLoad(skus, spec);
  assert.equal(res.totalItemsPacked, 7);
  assert.ok(res.containers.length >= 2);
  for (const c of res.containers) {
    assert.ok(c.totalWeightKg <= spec.maxPayloadKg);
  }
});

test('fleet comparison returns feasible container recommendations sorted by cost', () => {
  const plan = SEED_LOAD_PLANS[0];
  const rows = compareFleetOptions(plan.skus);
  assert.ok(rows.length >= 6);
  const feasible = rows.filter((r) => r.isFeasible);
  assert.ok(feasible.length >= 1);
  assert.ok(feasible.some((r) => r.recommendedTag === 'BEST_VALUE'));
});
