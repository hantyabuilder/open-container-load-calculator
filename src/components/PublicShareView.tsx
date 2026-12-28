import { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, ShieldCheck } from 'lucide-react';
import { getContainerSpecByCode } from '../engine/fleet';
import { optimizeContainerLoad } from '../engine/packer';
import { buildSeedLoadPlanRecords } from '../engine/presets';
import type { LoadPlanRecord, PlacedItem } from '../engine/types';
import { fetchSharedLoadPlan } from '../lib/firebase';
import { buildPackingListCsv, triggerFileDownload } from '../utils/csvExport';
import { generateStuffingPlanPdf } from '../utils/pdfExport';
import { ContainerViewport3D } from './ContainerViewport3D';
import { ManifestAndMetricsPanel } from './ManifestAndMetricsPanel';

interface PublicShareViewProps {
  shareCode: string;
  localPlans: LoadPlanRecord[];
  onExitShare: () => void;
}

export function PublicShareView({ shareCode, localPlans, onExitShare }: PublicShareViewProps) {
  const [plan, setPlan] = useState<LoadPlanRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeContainerIndex, setActiveContainerIndex] = useState(0);
  const [stepLimit, setStepLimit] = useState<number | null>(null);
  const [selectedItem, setSelectedItem] = useState<PlacedItem | null>(null);

  useEffect(() => {
    let active = true;
    const load = async () => {
      setLoading(true);
      try {
        const cloud = await fetchSharedLoadPlan(shareCode);
        if (active && cloud) {
          setPlan(cloud);
          setLoading(false);
          return;
        }
      } catch {
        // Fall through to local/seed match
      }
      const fallback =
        localPlans.find((p) => p.shareCode === shareCode) ??
        buildSeedLoadPlanRecords().find((p) => p.shareCode === shareCode) ??
        null;
      if (active) {
        setPlan(fallback);
        setLoading(false);
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, [shareCode, localPlans]);

  const result = useMemo(() => {
    if (!plan) return null;
    const spec = getContainerSpecByCode(plan.containerCode);
    return optimizeContainerLoad(plan.skus, spec);
  }, [plan]);

  useEffect(() => {
    setStepLimit(null);
    setSelectedItem(null);
  }, [result, activeContainerIndex]);

  if (loading) {
    return (
      <div className="min-h-screen bg-[#F4F6F8] flex items-center justify-center text-sm text-slate-600">
        Loading shared 3D stuffing plan ({shareCode})…
      </div>
    );
  }

  if (!plan || !result) {
    return (
      <div className="min-h-screen bg-[#F4F6F8] flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white border border-slate-200 rounded-xl p-6 text-center space-y-3">
          <h1 className="text-lg font-semibold text-slate-900">Share link not found</h1>
          <p className="text-sm text-slate-600">
            No public load plan matched share code <span className="font-mono">{shareCode}</span>.
          </p>
          <button
            type="button"
            onClick={onExitShare}
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-4 py-2 text-sm font-medium text-white hover:bg-blue-800"
          >
            <ArrowLeft className="w-4 h-4" />
            Return to Workbench
          </button>
        </div>
      </div>
    );
  }

  const activeContainer = result.containers[activeContainerIndex] ?? result.containers[0];
  const totalSteps = activeContainer?.placedItems.length ?? 0;
  const activeStep = stepLimit === null ? totalSteps : Math.min(stepLimit, totalSteps);

  const handlePdf = async () => {
    const bytes = await generateStuffingPlanPdf({
      title: plan.title,
      shareCode: plan.shareCode,
      originPort: plan.originPort,
      destinationPort: plan.destinationPort,
      result,
      includeRates: false, // Never expose freight rates on public share links
    });
    triggerFileDownload(
      new Uint8Array(bytes),
      `stuffing-plan-${plan.shareCode}.pdf`,
      'application/pdf',
    );
  };

  const handleCsv = () => {
    const csv = buildPackingListCsv({
      title: plan.title,
      shareCode: plan.shareCode,
      result,
      includeRates: false,
    });
    triggerFileDownload(csv, `packing-list-${plan.shareCode}.csv`, 'text/csv;charset=utf-8');
  };

  return (
    <div className="min-h-screen lg:h-screen lg:overflow-hidden flex flex-col bg-[#F4F6F8]">
      <header className="min-h-14 bg-white border-b border-slate-200 px-4 sm:px-6 py-2 lg:py-0 flex flex-wrap lg:flex-nowrap items-center justify-between gap-2 lg:gap-8 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <span className="font-bold text-sm sm:text-base text-slate-900 whitespace-nowrap shrink-0">
            open-container-load-calculator
          </span>
          <span className="hidden sm:inline text-xs text-slate-500 truncate">
            {plan.title} · {plan.originPort} → {plan.destinationPort}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-800 whitespace-nowrap">
            <ShieldCheck className="w-4 h-4" />
            Warehouse View · Freight Rates Hidden
          </span>
          <button
            type="button"
            onClick={onExitShare}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-50 whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Open Workbench
          </button>
        </div>
      </header>

      <main className="flex-1 min-h-0 flex flex-col lg:flex-row lg:overflow-hidden">
        <div className="flex-1 min-w-0 min-h-[460px] lg:h-full relative overflow-hidden">
          {activeContainer && (
            <ContainerViewport3D
              container={activeContainer}
              activeStep={activeStep}
              onActiveStepChange={setStepLimit}
              selectedItem={selectedItem}
              onSelectItem={setSelectedItem}
            />
          )}
        </div>
        <ManifestAndMetricsPanel
          result={result}
          activeContainerIndex={activeContainerIndex}
          onSelectContainerIndex={setActiveContainerIndex}
          activeStep={activeStep}
          onSelectStep={(step, item) => {
            setStepLimit(step);
            setSelectedItem(item);
          }}
          canViewRates={false}
          onExportPdf={() => void handlePdf()}
          onExportCsv={handleCsv}
          readOnlyShare
        />
      </main>
    </div>
  );
}
