import { useMemo } from 'react';
import { ArrowRight, CheckCircle2, Lock } from 'lucide-react';
import { compareFleetOptions } from '../engine/compare';
import type { CargoSku, UserRole } from '../engine/types';

interface FleetCompareViewProps {
  skus: CargoSku[];
  activeContainerCode: string;
  userRole: UserRole;
  onSelectContainer: (code: string) => void;
}

export function FleetCompareView({
  skus,
  activeContainerCode,
  userRole,
  onSelectContainer,
}: FleetCompareViewProps) {
  const canViewRates = userRole === 'ADMIN' || userRole === 'FINANCE';
  const rows = useMemo(() => compareFleetOptions(skus), [skus]);

  return (
    <div className="max-w-6xl mx-auto w-full px-6 py-8 space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-200 pb-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
            Container & Fleet Cost Comparison
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Deterministic multi-container simulation across ISO dry, reefer, and box truck equipment using exact decimal precision.
          </p>
        </div>

        {!canViewRates && (
          <div className="inline-flex items-center gap-2 text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-md px-3 py-1.5">
            <Lock className="w-3.5 h-3.5" />
            <span>Freight rates hidden for Load Planner role</span>
          </div>
        )}
      </div>

      {skus.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-10 text-center">
          <p className="text-sm font-medium text-slate-800">No cargo SKUs in current manifest</p>
          <p className="mt-1 text-xs text-slate-500">
            Add items in the Workbench tab to compare container combinations.
          </p>
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-700">
                  <th className="py-3 px-4">Equipment</th>
                  <th className="py-3 px-4">Internal L×W×H (cm)</th>
                  <th className="py-3 px-4 text-right">Units Needed</th>
                  <th className="py-3 px-4 text-right">Cargo CBM</th>
                  <th className="py-3 px-4 text-right">Vol Util %</th>
                  <th className="py-3 px-4 text-right">Weight Util %</th>
                  {canViewRates && (
                    <>
                      <th className="py-3 px-4 text-right">Est. Freight</th>
                      <th className="py-3 px-4 text-right">Cost / CBM</th>
                    </>
                  )}
                  <th className="py-3 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-sm">
                {rows.map((row) => {
                  const isActive = row.spec.code === activeContainerCode;
                  return (
                    <tr
                      key={row.spec.code}
                      className={isActive ? 'bg-blue-50/50' : 'hover:bg-slate-50'}
                    >
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-2">
                          <span className="font-mono font-semibold text-slate-900">
                            {row.spec.code}
                          </span>
                          {row.recommendedTag === 'BEST_VALUE' && canViewRates && (
                            <span className="text-xs font-medium text-emerald-700">
                              · Best Cost
                            </span>
                          )}
                          {row.recommendedTag === 'HIGHEST_UTILIZATION' && (
                            <span className="text-xs font-medium text-blue-700">
                              · Best Fit
                            </span>
                          )}
                        </div>
                        <div className="text-xs text-slate-500">{row.spec.name}</div>
                      </td>
                      <td className="py-3 px-4 font-mono tabular-nums text-xs text-slate-700">
                        {row.spec.lengthCm}×{row.spec.widthCm}×{row.spec.heightCm}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-slate-900">
                        {row.isFeasible ? `${row.containersNeeded}×` : 'Oversize'}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700">
                        {row.totalCargoCbm.toFixed(2)} m³
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-slate-900">
                        {row.volumeUtilizationPct.toFixed(1)}%
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700">
                        {row.weightUtilizationPct.toFixed(1)}%
                      </td>
                      {canViewRates && (
                        <>
                          <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-slate-900">
                            {row.isFeasible
                              ? `$${row.estimatedTotalCostUsd.toLocaleString()}`
                              : '—'}
                          </td>
                          <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-600">
                            {row.isFeasible ? `$${row.costPerCbmUsd.toFixed(2)}` : '—'}
                          </td>
                        </>
                      )}
                      <td className="py-3 px-4 text-right">
                        {isActive ? (
                          <span className="inline-flex items-center gap-1 text-xs font-semibold text-blue-700">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            Active
                          </span>
                        ) : (
                          <button
                            type="button"
                            disabled={!row.isFeasible}
                            onClick={() => onSelectContainer(row.spec.code)}
                            className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-800 hover:bg-slate-100 disabled:opacity-40 whitespace-nowrap"
                          >
                            Apply
                            <ArrowRight className="w-3 h-3" />
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
