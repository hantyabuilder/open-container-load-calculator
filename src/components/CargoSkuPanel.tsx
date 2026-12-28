import { useState, type FormEvent } from 'react';
import { Layers, Plus, Trash2, Package } from 'lucide-react';
import { CONTAINER_FLEET } from '../engine/fleet';
import { SEED_LOAD_PLANS, SKU_COLOR_PALETTE } from '../engine/presets';
import type { CargoSku, PackagingType, StackingMode } from '../engine/types';

interface CargoSkuPanelProps {
  title: string;
  onTitleChange: (val: string) => void;
  originPort: string;
  onOriginPortChange: (val: string) => void;
  destinationPort: string;
  onDestinationPortChange: (val: string) => void;
  containerCode: string;
  onContainerCodeChange: (code: string) => void;
  skus: CargoSku[];
  onAddSku: (sku: CargoSku) => void;
  onUpdateSkuQuantity: (id: string, qty: number) => void;
  onRemoveSku: (id: string) => void;
  onLoadPreset: (presetId: string) => void;
  onOptimize: () => void;
}

export function CargoSkuPanel({
  title,
  onTitleChange,
  originPort,
  onOriginPortChange,
  destinationPort,
  onDestinationPortChange,
  containerCode,
  onContainerCodeChange,
  skus,
  onAddSku,
  onUpdateSkuQuantity,
  onRemoveSku,
  onLoadPreset,
  onOptimize,
}: CargoSkuPanelProps) {
  const [skuCode, setSkuCode] = useState('BAT-LFP-100');
  const [name, setName] = useState('Lithium Battery Pallet');
  const [lengthCm, setLengthCm] = useState('120');
  const [widthCm, setWidthCm] = useState('100');
  const [heightCm, setHeightCm] = useState('110');
  const [weightKg, setWeightKg] = useState('420');
  const [quantity, setQuantity] = useState('4');
  const [packagingType, setPackagingType] = useState<PackagingType>('PALLET');
  const [stackingMode, setStackingMode] = useState<StackingMode>('NON_STACKABLE');
  const [keepUpright, setKeepUpright] = useState(true);
  const [maxStackWeightKg, setMaxStackWeightKg] = useState('500');
  const [unloadingPriority, setUnloadingPriority] = useState('1');
  const [color, setColor] = useState(SKU_COLOR_PALETTE[0]);
  const [formError, setFormError] = useState<string | null>(null);

  const selectedSpec = CONTAINER_FLEET.find((c) => c.code === containerCode) ?? CONTAINER_FLEET[2];

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const l = Number(lengthCm);
    const w = Number(widthCm);
    const h = Number(heightCm);
    const wt = Number(weightKg);
    const qty = Math.floor(Number(quantity));
    const maxStk = stackingMode === 'NON_STACKABLE' ? 0 : Math.max(0, Number(maxStackWeightKg) || 0);
    const prio = Math.max(1, Math.min(10, Math.floor(Number(unloadingPriority) || 1)));

    if (!skuCode.trim() || !name.trim()) {
      setFormError('SKU code and item name are required.');
      return;
    }
    if (!Number.isFinite(l) || l <= 0 || !Number.isFinite(w) || w <= 0 || !Number.isFinite(h) || h <= 0) {
      setFormError('Dimensions (L, W, H) must be positive numbers in cm.');
      return;
    }
    if (!Number.isFinite(wt) || wt <= 0) {
      setFormError('Unit weight must be greater than 0 kg.');
      return;
    }
    if (!Number.isFinite(qty) || qty < 1) {
      setFormError('Quantity must be at least 1.');
      return;
    }

    onAddSku({
      id: `sku-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      skuCode: skuCode.trim().toUpperCase(),
      name: name.trim(),
      lengthCm: l,
      widthCm: w,
      heightCm: h,
      weightKg: wt,
      quantity: qty,
      color,
      stackingMode,
      keepUpright,
      maxStackWeightKg: maxStk,
      unloadingPriority: prio,
      packagingType,
    });

    const nextIdx = (SKU_COLOR_PALETTE.indexOf(color) + 1) % SKU_COLOR_PALETTE.length;
    setColor(SKU_COLOR_PALETTE[nextIdx]);
  };

  return (
    <aside className="w-full lg:w-[370px] xl:w-[390px] shrink-0 bg-white border-r border-slate-200 flex flex-col h-full overflow-y-auto">
      {/* Preset & Container Fleet Selector */}
      <div className="p-4 border-b border-slate-200 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-slate-900">Load Plan & Container</h2>
          <select
            aria-label="Load sample export preset"
            defaultValue=""
            onChange={(e) => {
              if (e.target.value) onLoadPreset(e.target.value);
            }}
            className="text-xs border border-slate-200 rounded-md px-2 py-1 text-slate-700 bg-slate-50 hover:bg-slate-100 max-w-[165px]"
          >
            <option value="" disabled>
              Load Sample Preset…
            </option>
            {SEED_LOAD_PLANS.map((p) => (
              <option key={p.id} value={p.id}>
                {p.shareCode} ({p.containerCode})
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="plan-title" className="block text-xs font-medium text-slate-600 mb-1">
            Shipment Title
          </label>
          <input
            id="plan-title"
            type="text"
            value={title}
            onChange={(e) => onTitleChange(e.target.value)}
            className="w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
          />
        </div>

        <div className="grid grid-cols-2 gap-2">
          <div>
            <label htmlFor="origin-port" className="block text-xs font-medium text-slate-600 mb-1">
              Origin Port
            </label>
            <input
              id="origin-port"
              type="text"
              value={originPort}
              onChange={(e) => onOriginPortChange(e.target.value)}
              className="w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>
          <div>
            <label htmlFor="dest-port" className="block text-xs font-medium text-slate-600 mb-1">
              Destination Port
            </label>
            <input
              id="dest-port"
              type="text"
              value={destinationPort}
              onChange={(e) => onDestinationPortChange(e.target.value)}
              className="w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>
        </div>

        <div>
          <label htmlFor="container-spec" className="block text-xs font-medium text-slate-600 mb-1">
            Container / Truck Equipment
          </label>
          <select
            id="container-spec"
            value={containerCode}
            onChange={(e) => onContainerCodeChange(e.target.value)}
            className="w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-sm font-medium text-slate-900 bg-white focus:outline-none focus:ring-2 focus:ring-blue-600"
          >
            {CONTAINER_FLEET.map((spec) => (
              <option key={spec.code} value={spec.code}>
                {spec.code} — {spec.name}
              </option>
            ))}
          </select>
          <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500 font-mono tabular-nums">
            <span className="whitespace-nowrap">
              {selectedSpec.lengthCm}×{selectedSpec.widthCm}×{selectedSpec.heightCm} cm
            </span>
            <span aria-hidden="true">·</span>
            <span className="whitespace-nowrap">Max {selectedSpec.maxPayloadKg.toLocaleString()} kg</span>
            <span aria-hidden="true">·</span>
            <span className="whitespace-nowrap">Tare {selectedSpec.tareWeightKg.toLocaleString()} kg</span>
          </div>
        </div>

        <button
          type="button"
          onClick={onOptimize}
          className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-800 transition-colors shadow-sm"
        >
          <Layers className="w-4 h-4" />
          Optimize 3D Load
        </button>
      </div>

      {/* Add Cargo SKU Form */}
      <form noValidate onSubmit={handleSubmit} className="p-4 border-b border-slate-200 space-y-2.5 bg-slate-50/70">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-semibold text-slate-800">Add Cargo SKU / Pallet</h3>
          <div className="flex items-center gap-1">
            {SKU_COLOR_PALETTE.map((hex) => (
              <button
                key={hex}
                type="button"
                aria-label={`Select color ${hex}`}
                onClick={() => setColor(hex)}
                className={`w-4 h-4 rounded-sm border ${
                  color === hex ? 'border-slate-900 ring-1 ring-slate-900 scale-110' : 'border-white'
                }`}
                style={{ backgroundColor: hex }}
              />
            ))}
          </div>
        </div>

        <div className="grid grid-cols-3 gap-2">
          <div>
            <label htmlFor="sku-code" className="block text-[11px] font-medium text-slate-600 mb-0.5">
              SKU Code
            </label>
            <input
              id="sku-code"
              type="text"
              value={skuCode}
              onChange={(e) => setSkuCode(e.target.value)}
              className="w-full rounded border border-slate-300 bg-white px-2 py-1 text-xs font-mono text-slate-900"
            />
          </div>
          <div className="col-span-2">
            <label htmlFor="sku-name" className="block text-[11px] font-medium text-slate-600 mb-0.5">
              Item Description
            </label>
            <input
              id="sku-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full rounded border border-slate-300 bg-white px-2 py-1 text-xs text-slate-900"
            />
          </div>
        </div>

        <div className="grid grid-cols-5 gap-1.5">
          <div>
            <label htmlFor="sku-l" className="block text-[11px] text-slate-600 mb-0.5">L (cm)</label>
            <input
              id="sku-l"
              type="number"
              min="1"
              step="any"
              value={lengthCm}
              onChange={(e) => setLengthCm(e.target.value)}
              className="w-full rounded border border-slate-300 bg-white px-1.5 py-1 text-xs font-mono tabular-nums"
            />
          </div>
          <div>
            <label htmlFor="sku-w" className="block text-[11px] text-slate-600 mb-0.5">W (cm)</label>
            <input
              id="sku-w"
              type="number"
              min="1"
              step="any"
              value={widthCm}
              onChange={(e) => setWidthCm(e.target.value)}
              className="w-full rounded border border-slate-300 bg-white px-1.5 py-1 text-xs font-mono tabular-nums"
            />
          </div>
          <div>
            <label htmlFor="sku-h" className="block text-[11px] text-slate-600 mb-0.5">H (cm)</label>
            <input
              id="sku-h"
              type="number"
              min="1"
              step="any"
              value={heightCm}
              onChange={(e) => setHeightCm(e.target.value)}
              className="w-full rounded border border-slate-300 bg-white px-1.5 py-1 text-xs font-mono tabular-nums"
            />
          </div>
          <div>
            <label htmlFor="sku-wt" className="block text-[11px] text-slate-600 mb-0.5">Wt (kg)</label>
            <input
              id="sku-wt"
              type="number"
              min="0.1"
              step="any"
              value={weightKg}
              onChange={(e) => setWeightKg(e.target.value)}
              className="w-full rounded border border-slate-300 bg-white px-1.5 py-1 text-xs font-mono tabular-nums"
            />
          </div>
          <div>
            <label htmlFor="sku-qty" className="block text-[11px] text-slate-600 mb-0.5">Qty</label>
            <input
              id="sku-qty"
              type="number"
              min="1"
              step="1"
              value={quantity}
              onChange={(e) => setQuantity(e.target.value)}
              className="w-full rounded border border-slate-300 bg-white px-1.5 py-1 text-xs font-mono tabular-nums"
            />
          </div>
        </div>

        <div className="grid grid-cols-[1fr_1.35fr_0.9fr] gap-2">
          <div>
            <label htmlFor="sku-pkg" className="block text-[11px] text-slate-600 mb-0.5">Packaging</label>
            <select
              id="sku-pkg"
              value={packagingType}
              onChange={(e) => setPackagingType(e.target.value as PackagingType)}
              className="w-full rounded border border-slate-300 bg-white px-1.5 py-1 text-xs"
            >
              <option value="CARTON">Carton</option>
              <option value="PALLET">Pallet</option>
              <option value="CRATE">Crate</option>
            </select>
          </div>
          <div>
            <label htmlFor="sku-stack" className="block text-[11px] text-slate-600 mb-0.5">Stacking</label>
            <select
              id="sku-stack"
              value={stackingMode}
              onChange={(e) => setStackingMode(e.target.value as StackingMode)}
              className="w-full rounded border border-slate-300 bg-white px-1.5 py-1 text-xs"
            >
              <option value="STACKABLE">Stackable</option>
              <option value="NON_STACKABLE">Non-Stack</option>
            </select>
          </div>
          <div>
            <label htmlFor="sku-prio" className="block text-[11px] text-slate-600 mb-0.5">Unload Order</label>
            <input
              id="sku-prio"
              type="number"
              min="1"
              max="10"
              value={unloadingPriority}
              onChange={(e) => setUnloadingPriority(e.target.value)}
              title="1 = unload first (placed near doors), higher = loaded deeper"
              className="w-full rounded border border-slate-300 bg-white px-2 py-1 text-xs font-mono tabular-nums"
            />
          </div>
        </div>

        <div className="flex items-center justify-between gap-2 pt-0.5">
          <label className="inline-flex items-center gap-1.5 text-xs text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={keepUpright}
              onChange={(e) => setKeepUpright(e.target.checked)}
              className="rounded border-slate-300 accent-blue-700"
            />
            Keep Upright
          </label>
          {stackingMode === 'STACKABLE' && (
            <div className="flex items-center gap-1.5">
              <label htmlFor="sku-max-stack" className="text-[11px] text-slate-600 whitespace-nowrap">
                Max Top (kg):
              </label>
              <input
                id="sku-max-stack"
                type="number"
                min="0"
                value={maxStackWeightKg}
                onChange={(e) => setMaxStackWeightKg(e.target.value)}
                className="w-16 rounded border border-slate-300 bg-white px-1.5 py-0.5 text-xs font-mono tabular-nums"
              />
            </div>
          )}
        </div>

        {formError && (
          <p role="alert" className="text-xs text-red-700 bg-red-50 border border-red-200 rounded px-2 py-1.5">
            {formError}
          </p>
        )}

        <button
          type="submit"
          className="w-full inline-flex items-center justify-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-100 transition-colors"
        >
          <Plus className="w-3.5 h-3.5" />
          Add Cargo Item
        </button>
      </form>

      {/* Active Cargo List */}
      <div className="p-4 space-y-2 flex-1">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-semibold text-slate-800">Cargo Manifest ({skus.length} SKUs)</h3>
          <span className="text-xs font-mono tabular-nums text-slate-500">
            {skus.reduce((s, k) => s + k.quantity, 0)} units
          </span>
        </div>

        {skus.length === 0 ? (
          <div className="rounded-lg border border-dashed border-slate-300 p-5 text-center text-xs text-slate-500">
            <Package className="w-5 h-5 mx-auto mb-1.5 text-slate-400" />
            No cargo items yet. Add an SKU above or load a sample preset.
          </div>
        ) : (
          <ul className="divide-y divide-slate-200 border border-slate-200 rounded-lg bg-white">
            {skus.map((sku) => (
              <li key={sku.id} className="p-2.5 flex items-start justify-between gap-2 hover:bg-slate-50">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span
                      className="w-2.5 h-2.5 rounded-sm shrink-0"
                      style={{ backgroundColor: sku.color }}
                    />
                    <span className="text-xs font-mono font-semibold text-slate-900 truncate">
                      {sku.skuCode}
                    </span>
                    <span className="text-[11px] text-slate-500 truncate">{sku.packagingType}</span>
                  </div>
                  <p className="text-xs text-slate-700 truncate mt-0.5">{sku.name}</p>
                  <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] font-mono tabular-nums text-slate-500">
                    <span>
                      {sku.lengthCm}×{sku.widthCm}×{sku.heightCm} cm
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{sku.weightKg} kg</span>
                    <span aria-hidden="true">·</span>
                    <span>{sku.stackingMode === 'STACKABLE' ? 'Stack' : 'No-Stack'}</span>
                    {sku.keepUpright && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>Upright</span>
                      </>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <input
                    type="number"
                    min="1"
                    aria-label={`Quantity for ${sku.skuCode}`}
                    value={sku.quantity}
                    onChange={(e) => {
                      const next = Math.max(1, Math.floor(Number(e.target.value) || 1));
                      onUpdateSkuQuantity(sku.id, next);
                    }}
                    className="w-12 rounded border border-slate-300 px-1.5 py-1 text-xs font-mono tabular-nums text-center"
                  />
                  <button
                    type="button"
                    aria-label={`Delete ${sku.skuCode}`}
                    onClick={() => onRemoveSku(sku.id)}
                    className="p-1.5 rounded text-slate-400 hover:text-red-600 hover:bg-red-50 transition-colors"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </aside>
  );
}
