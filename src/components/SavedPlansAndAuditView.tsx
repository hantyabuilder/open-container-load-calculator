import { ExternalLink, FolderOpen, Shield, Trash2 } from 'lucide-react';
import type { User } from 'firebase/auth';
import type { AuditLogEntry, LoadPlanRecord, UserRole } from '../engine/types';

interface SavedPlansAndAuditViewProps {
  mode: 'plans' | 'audit';
  plans: LoadPlanRecord[];
  auditLogs: AuditLogEntry[];
  userRole: UserRole;
  firebaseUser: User | null;
  onChangePreviewRole: (role: UserRole) => void;
  onLoadPlan: (plan: LoadPlanRecord) => void;
  onDeletePlan: (plan: LoadPlanRecord) => void;
  onOpenShareCode: (shareCode: string) => void;
  onSignIn: () => void;
}

export function SavedPlansAndAuditView({
  mode,
  plans,
  auditLogs,
  userRole,
  firebaseUser,
  onChangePreviewRole,
  onLoadPlan,
  onDeletePlan,
  onOpenShareCode,
  onSignIn,
}: SavedPlansAndAuditViewProps) {
  const canViewRates = userRole === 'ADMIN' || userRole === 'FINANCE';

  return (
    <div className="max-w-6xl mx-auto w-full px-4 sm:px-6 py-6 sm:py-8 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-4">
        <div className="min-w-0">
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
            {mode === 'plans' ? 'Saved Load Plans & Cloud Workspace' : 'Immutable RBAC Audit Trail'}
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            {mode === 'plans'
              ? 'Manage multi-SKU shipment plans, open warehouse share links, or persist changes to Firestore.'
              : 'Append-only operational log tracking plan optimizations, updates, exports, and share links.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 max-w-full">
          {!firebaseUser ? (
            <div className="flex flex-wrap items-center gap-2 bg-white border border-slate-200 rounded-lg px-3 py-1.5 max-w-full">
              <Shield className="w-4 h-4 text-slate-500 shrink-0" />
              <label htmlFor="rbac-preview-role" className="text-xs font-medium text-slate-600 whitespace-nowrap">
                Preview Role:
              </label>
              <select
                id="rbac-preview-role"
                value={userRole}
                onChange={(e) => onChangePreviewRole(e.target.value as UserRole)}
                className="text-xs font-semibold text-slate-900 bg-transparent focus:outline-none min-w-0 max-w-full"
              >
                <option value="ADMIN">ADMIN (Full Access)</option>
                <option value="LOAD_PLANNER">LOAD_PLANNER (Rates Hidden)</option>
                <option value="FINANCE">FINANCE (Cost & Reports)</option>
              </select>
              <button
                type="button"
                onClick={onSignIn}
                className="rounded bg-blue-700 px-2.5 py-1 text-xs font-medium text-white hover:bg-blue-800 whitespace-nowrap"
              >
                Sign In with Google
              </button>
            </div>
          ) : (
            <div className="text-xs text-slate-700 bg-white border border-slate-200 rounded-lg px-3 py-2">
              Signed in as <span className="font-semibold">{firebaseUser.email}</span> · Role:{' '}
              <span className="font-mono font-semibold text-blue-700">{userRole}</span>
            </div>
          )}
        </div>
      </div>

      {mode === 'plans' ? (
        plans.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-xl p-10 text-center">
            <p className="text-sm font-medium text-slate-800">No saved load plans found</p>
            <p className="mt-1 text-xs text-slate-500">
              Optimize a container load in the Workbench and click Save Load Plan.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {plans.map((plan) => (
              <article
                key={plan.id}
                className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col justify-between gap-4 hover:border-slate-300 transition-colors"
              >
                <div>
                  <div className="flex items-center justify-between gap-2 text-xs text-slate-500 font-mono">
                    <span>{plan.containerCode}</span>
                    <span>{plan.shareCode}</span>
                  </div>
                  <h2 className="mt-1.5 text-base font-semibold text-slate-900 leading-snug">
                    {plan.title}
                  </h2>
                  <p className="mt-1 text-xs text-slate-600">
                    {plan.originPort} → {plan.destinationPort}
                  </p>

                  <div className="mt-3 pt-3 border-t border-slate-100 grid grid-cols-2 gap-2 text-xs font-mono tabular-nums text-slate-700">
                    <div>
                      <span className="text-slate-500 block font-sans text-[11px]">SKUs / Volume</span>
                      {plan.skus.length} SKUs · {plan.totalCbm.toFixed(2)} m³
                    </div>
                    <div>
                      <span className="text-slate-500 block font-sans text-[11px]">Utilization</span>
                      {plan.volumeUtilizationPct.toFixed(1)}% ({plan.containerCount}×)
                    </div>
                    <div>
                      <span className="text-slate-500 block font-sans text-[11px]">Gross Cargo</span>
                      {plan.totalWeightKg.toLocaleString()} kg
                    </div>
                    {canViewRates && typeof plan.estimatedCostUsd === 'number' && (
                      <div>
                        <span className="text-slate-500 block font-sans text-[11px]">Est. Freight</span>
                        ${plan.estimatedCostUsd.toLocaleString()}
                      </div>
                    )}
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => onLoadPlan(plan)}
                    className="inline-flex items-center gap-1.5 rounded-md bg-blue-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-800 whitespace-nowrap"
                  >
                    <FolderOpen className="w-3.5 h-3.5" />
                    Open in 3D
                  </button>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => onOpenShareCode(plan.shareCode)}
                      className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      Share View
                    </button>
                    <button
                      type="button"
                      aria-label={`Delete ${plan.title}`}
                      onClick={() => onDeletePlan(plan)}
                      className="p-1.5 rounded-md text-slate-400 hover:text-red-600 hover:bg-red-50"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
          {auditLogs.length === 0 ? (
            <div className="p-10 text-center text-sm text-slate-500">
              No audit log entries recorded yet. Save, optimize, or export a load plan to record immutable entries.
            </div>
          ) : (
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-700">
                  <th className="py-2.5 px-4">Timestamp</th>
                  <th className="py-2.5 px-4">Action</th>
                  <th className="py-2.5 px-4">Plan</th>
                  <th className="py-2.5 px-4">Actor & Role</th>
                  <th className="py-2.5 px-4">Summary</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-xs">
                {auditLogs.map((log) => (
                  <tr key={log.id} className="hover:bg-slate-50">
                    <td className="py-2.5 px-4 font-mono tabular-nums text-slate-500 whitespace-nowrap">
                      {new Date(log.timestamp).toLocaleString()}
                    </td>
                    <td className="py-2.5 px-4 font-mono font-semibold text-slate-900">
                      {log.action}
                    </td>
                    <td className="py-2.5 px-4 font-medium text-slate-800">{log.planTitle}</td>
                    <td className="py-2.5 px-4 text-slate-600">
                      {log.actorEmail} · <span className="font-mono">{log.actorRole}</span>
                    </td>
                    <td className="py-2.5 px-4 text-slate-700">{log.summary}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}
    </div>
  );
}
