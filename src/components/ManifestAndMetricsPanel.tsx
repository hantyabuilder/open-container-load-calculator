import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Save,
  Share2,
} from 'lucide-react';
import type { PackingResult, PlacedItem } from '../engine/types';

interface ManifestAndMetricsPanelProps {
  result: PackingResult;
  activeContainerIndex: number;
  onSelectContainerIndex: (idx: number) => void;
  activeStep: number;
  onSelectStep: (step: number, item: PlacedItem) => void;
  canViewRates: boolean;
  onExportPdf: () => void;
  onExportCsv: () => void;
  onSavePlan?: () => void;
  onCopyShareLink?: () => void;
  saveStatusMessage?: string | null;
  readOnlyShare?: boolean;
}

export function ManifestAndMetricsPanel({
  result,
  activeContainerIndex,
  onSelectContainerIndex,
  activeStep,
  onSelectStep,
  canViewRates,
  onExportPdf,
  onExportCsv,
  onSavePlan,
  onCopyShareLink,
  saveStatusMessage,
  readOnlyShare = false,
}: ManifestAndMetricsPanelProps) {
  const activeContainer =
    result.containers[activeContainerIndex] ?? result.containers[0] ?? null;

  return (
    <section className="w-full lg:w-[370px] xl:w-[400px] shrink-0 bg-white border-l border-slate-200 flex flex-col h-full overflow-y-auto">
      {/* KPI Utilization Strip */}
      <div className="p-4 border-b border-slate-200 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-slate-900">Load Telemetry & Manifest</h2>
          <span className="text-xs font-mono tabular-nums text-slate-600">
            {result.containers.length} {result.containers.length === 1 ? 'Container' : 'Containers'}
          </span>
        </div>

        {/* Multi-container switcher when >1 container */}
        {result.containers.length > 1 && (
          <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-lg overflow-x-auto">
            {result.containers.map((c, idx) => (
              <button
                key={c.containerIndex}
                type="button"
                onClick={() => onSelectContainerIndex(idx)}
                className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
                  idx === activeContainerIndex
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Unit #{c.containerIndex} ({c.volumeUtilizationPct}%)
              </button>
            ))}
          </div>
        )}

        <div className="grid grid-cols-2 gap-2.5 pt-1">
          <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2">
            <div className="text-[11px] text-slate-500">Volume Utilization</div>
            <div
              className="mt-0.5 text-lg font-mono font-semibold tabular-nums text-slate-900"
              data-testid="metric-volume-util"
            >
              {activeContainer ? activeContainer.volumeUtilizationPct.toFixed(1) : '0.0'}%
            </div>
            <div className="text-[11px] font-mono tabular-nums text-slate-500">
              {activeContainer ? activeContainer.packedVolumeCbm.toFixed(2) : '0.00'} /{' '}
              {activeContainer ? activeContainer.containerVolumeCbm.toFixed(2) : '0.00'} m³
            </div>
          </div>

          <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2">
            <div className="text-[11px] text-slate-500">Payload Weight</div>
            <div
              className="mt-0.5 text-lg font-mono font-semibold tabular-nums text-slate-900"
              data-testid="metric-weight-util"
            >
              {activeContainer ? activeContainer.weightUtilizationPct.toFixed(1) : '0.0'}%
            </div>
            <div className="text-[11px] font-mono tabular-nums text-slate-500">
              {activeContainer ? activeContainer.totalWeightKg.toLocaleString() : '0'} /{' '}
              {activeContainer ? activeContainer.spec.maxPayloadKg.toLocaleString() : '0'} kg
            </div>
          </div>

          <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2">
            <div className="text-[11px] text-slate-500">Packed Units</div>
            <div className="mt-0.5 text-base font-mono font-semibold tabular-nums text-slate-900">
              {result.totalItemsPacked} / {result.totalItemsRequested}
            </div>
            <div className="text-[11px] text-slate-500">Total Cargo {result.totalCbm.toFixed(2)} CBM</div>
          </div>

          <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2">
            <div className="text-[11px] text-slate-500">
              {canViewRates ? 'Est. Freight Cost' : 'CoG Balance'}
            </div>
            {canViewRates ? (
              <>
                <div
                  className="mt-0.5 text-base font-mono font-semibold tabular-nums text-slate-900"
                  data-testid="metric-freight-cost"
                >
                  ${result.estimatedTotalFreightUsd.toLocaleString()}
                </div>
                <div className="text-[11px] font-mono tabular-nums text-slate-500">
                  ${result.costPerCbmUsd.toFixed(2)} / CBM
                </div>
              </>
            ) : (
              <>
                <div className="mt-0.5 text-sm font-semibold text-slate-900">
                  {activeContainer?.cog.balanceStatus === 'BALANCED' ? 'Balanced' : 'Offset Warning'}
                </div>
                <div className="text-[11px] font-mono tabular-nums text-slate-500">
                  Lat {activeContainer?.cog.lateralOffsetPct ?? 0}% · Long{' '}
                  {activeContainer?.cog.longitudinalOffsetPct ?? 0}%
                </div>
              </>
            )}
          </div>
        </div>

        {/* Actions */}
        <div className="grid grid-cols-2 gap-2 pt-1">
          <button
            type="button"
            onClick={onExportPdf}
            disabled={result.containers.length === 0}
            className="inline-flex items-center justify-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-50 disabled:opacity-40 whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            Export PDF
          </button>
          <button
            type="button"
            onClick={onExportCsv}
            disabled={result.containers.length === 0}
            className="inline-flex items-center justify-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-50 disabled:opacity-40 whitespace-nowrap"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            Export CSV
          </button>
          {!readOnlyShare && onSavePlan && (
            <button
              type="button"
              onClick={onSavePlan}
              className="inline-flex items-center justify-center gap-1.5 rounded-md bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800 whitespace-nowrap"
            >
              <Save className="w-3.5 h-3.5" />
              Save Load Plan
            </button>
          )}
          {!readOnlyShare && onCopyShareLink && (
            <button
              type="button"
              onClick={onCopyShareLink}
              className="inline-flex items-center justify-center gap-1.5 rounded-md border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-medium text-blue-800 hover:bg-blue-100 whitespace-nowrap"
            >
              <Share2 className="w-3.5 h-3.5" />
              Share 3D Link
            </button>
          )}
        </div>

        {saveStatusMessage && (
          <div className="flex items-center gap-1.5 text-xs text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-md px-2.5 py-1.5">
            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
            <span>{saveStatusMessage}</span>
          </div>
        )}

        {result.unpackedItems.length > 0 && (
          <div
            role="alert"
            className="rounded-lg border border-amber-300 bg-amber-50 p-2.5 text-xs text-amber-900 space-y-1"
          >
            <div className="flex items-center gap-1.5 font-semibold">
              <AlertTriangle className="w-3.5 h-3.5 text-amber-700 shrink-0" />
              <span>Unpacked Cargo Alerts ({result.unpackedItems.length})</span>
            </div>
            {result.unpackedItems.map((u) => (
              <p key={u.skuId} className="text-[11px] leading-snug">
                <span className="font-mono font-semibold">{u.skuCode}</span> (×{u.quantity}): {u.reason}
              </p>
            ))}
          </div>
        )}
      </div>

      {/* Step-by-Step Loading Sequence List */}
      <div className="p-4 flex-1 space-y-2">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-semibold text-slate-800">Step-by-Step Loading Sequence</h3>
          <span className="text-[11px] text-slate-500">Click row to inspect</span>
        </div>

        {!activeContainer || activeContainer.placedItems.length === 0 ? (
          <p className="text-xs text-slate-500 py-6 text-center">No packed placements in this container.</p>
        ) : (
          <div className="border border-slate-200 rounded-lg overflow-hidden">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-medium text-slate-600">
                  <th className="py-1.5 px-2">Step</th>
                  <th className="py-1.5 px-2">SKU</th>
                  <th className="py-1.5 px-2 text-right">Pos (cm)</th>
                  <th className="py-1.5 px-2 text-right">Wt</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {activeContainer.placedItems.map((item) => {
                  const isCurrent = item.loadingStep === activeStep;
                  const isVisible = item.loadingStep <= activeStep;
                  return (
                    <tr
                      key={item.instanceId}
                      onClick={() => onSelectStep(item.loadingStep, item)}
                      className={`cursor-pointer transition-colors ${
                        isCurrent
                          ? 'bg-blue-50 text-blue-950 font-medium'
                          : isVisible
                            ? 'hover:bg-slate-50 text-slate-800'
                            : 'opacity-45 hover:bg-slate-50 text-slate-500'
                      }`}
                    >
                      <td className="py-1.5 px-2 font-mono tabular-nums">
                        <span className="inline-flex items-center gap-1.5">
                          <span
                            className="w-2 h-2 rounded-xs shrink-0"
                            style={{ backgroundColor: item.color }}
                          />
                          #{item.loadingStep}
                        </span>
                      </td>
                      <td className="py-1.5 px-2 font-mono truncate max-w-[125px]">{item.skuCode}</td>
                      <td className="py-1.5 px-2 text-right font-mono tabular-nums text-[11px]">
                        {item.x},{item.y},{item.z}
                      </td>
                      <td className="py-1.5 px-2 text-right font-mono tabular-nums text-[11px]">
                        {item.weightKg}kg
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  );
}
