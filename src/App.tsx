import { useCallback, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { LogOut, UserCheck } from 'lucide-react';
import { CargoSkuPanel } from './components/CargoSkuPanel';
import { ContainerViewport3D } from './components/ContainerViewport3D';
import { ErrorBoundary } from './components/ErrorBoundary';
import { FleetCompareView } from './components/FleetCompareView';
import { ManifestAndMetricsPanel } from './components/ManifestAndMetricsPanel';
import { PublicShareView } from './components/PublicShareView';
import { SavedPlansAndAuditView } from './components/SavedPlansAndAuditView';
import { getContainerSpecByCode } from './engine/fleet';
import { optimizeContainerLoad } from './engine/packer';
import { buildSeedLoadPlanRecords, SEED_LOAD_PLANS } from './engine/presets';
import type {
  AuditLogEntry,
  CargoSku,
  LoadPlanRecord,
  PlacedItem,
  UserRole,
} from './engine/types';
import {
  appendAuditLogToCloud,
  auth,
  deleteCloudLoadPlan,
  ensureUserProfile,
  listAuditLogsFromCloud,
  listUserLoadPlans,
  logOut,
  saveLoadPlanToCloud,
  signInWithGoogle,
} from './lib/firebase';
import { buildPackingListCsv, triggerFileDownload } from './utils/csvExport';
import { generateStuffingPlanPdf } from './utils/pdfExport';

type AppTab = 'workbench' | 'compare' | 'plans' | 'audit';

function readShareCodeFromPath(pathname: string): string | null {
  const match = pathname.match(/^\/plan\/([a-zA-Z0-9_-]+)\/?$/);
  return match ? match[1] : null;
}

export default function App() {
  const [shareRouteCode, setShareRouteCode] = useState<string | null>(() =>
    readShareCodeFromPath(window.location.pathname),
  );
  const [activeTab, setActiveTab] = useState<AppTab>('workbench');

  // Auth & RBAC state
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [authRole, setAuthRole] = useState<UserRole>('ADMIN');
  const [previewRole, setPreviewRole] = useState<UserRole>('ADMIN');

  const userRole = firebaseUser ? authRole : previewRole;
  const canViewRates = userRole === 'ADMIN' || userRole === 'FINANCE';

  // Active Load Plan State (seeded immediately with Shenzhen -> Rotterdam preset)
  const initialSeed = SEED_LOAD_PLANS[0];
  const [planId, setPlanId] = useState<string>(initialSeed.id);
  const [shareCode, setShareCode] = useState<string>(initialSeed.shareCode);
  const [title, setTitle] = useState<string>(initialSeed.title);
  const [originPort, setOriginPort] = useState<string>(initialSeed.originPort);
  const [destinationPort, setDestinationPort] = useState<string>(initialSeed.destinationPort);
  const [containerCode, setContainerCode] = useState<string>(initialSeed.containerCode);
  const [skus, setSkus] = useState<CargoSku[]>(initialSeed.skus);

  // Saved Plans & Audit Log state
  const [savedPlans, setSavedPlans] = useState<LoadPlanRecord[]>(() => {
    const seeds = buildSeedLoadPlanRecords();
    return seeds.map((p) => {
      const res = optimizeContainerLoad(p.skus, getContainerSpecByCode(p.containerCode));
      return {
        ...p,
        totalCbm: res.totalCbm,
        totalWeightKg: res.totalWeightKg,
        containerCount: Math.max(1, res.containers.length),
        volumeUtilizationPct: res.overallVolumeUtilizationPct,
        estimatedCostUsd: res.estimatedTotalFreightUsd,
      };
    });
  });

  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([
    {
      id: 'audit-seed-1',
      planId: initialSeed.id,
      planTitle: initialSeed.title,
      action: 'OPTIMIZED',
      actorEmail: 'admin@example.com',
      actorRole: 'ADMIN',
      summary: 'Initialized seeded 40HC multi-SKU export load plan.',
      timestamp: '2026-12-27T08:00:00.000Z',
    },
  ]);

  const [activeContainerIndex, setActiveContainerIndex] = useState(0);
  const [stepLimit, setStepLimit] = useState<number | null>(null);
  const [selectedItem, setSelectedItem] = useState<PlacedItem | null>(null);
  const [saveStatusMessage, setSaveStatusMessage] = useState<string | null>(null);
  const [optCounter, setOptCounter] = useState(0);

  // Sync browser back/forward for /plan/:shareCode
  useEffect(() => {
    const onPop = () => setShareRouteCode(readShareCodeFromPath(window.location.pathname));
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  // Subscribe to Firebase Auth & hydrate cloud plans
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      if (!user) return;
      try {
        const profile = await ensureUserProfile(user);
        setAuthRole(profile.role);
        const [cloudPlans, cloudLogs] = await Promise.all([
          listUserLoadPlans(user, profile.role),
          listAuditLogsFromCloud(user, profile.role),
        ]);
        if (cloudPlans.length > 0) {
          setSavedPlans((prev) => {
            const byId = new Map(prev.map((p) => [p.id, p]));
            for (const cp of cloudPlans) byId.set(cp.id, cp);
            return Array.from(byId.values());
          });
        }
        if (cloudLogs.length > 0) {
          setAuditLogs(cloudLogs);
        }
      } catch (err) {
        console.error('Failed to sync user workspace:', err);
      }
    });
    return unsub;
  }, []);

  // Run deterministic 3D optimization whenever SKUs, container spec, or explicit optimize triggers
  const packingResult = useMemo(() => {
    const spec = getContainerSpecByCode(containerCode);
    return optimizeContainerLoad(skus, spec);
  }, [skus, containerCode, optCounter]);

  useEffect(() => {
    if (activeContainerIndex >= packingResult.containers.length) {
      setActiveContainerIndex(0);
    }
    setStepLimit(null);
    setSelectedItem(null);
  }, [packingResult, activeContainerIndex]);

  const recordAudit = useCallback(
    async (
      action: AuditLogEntry['action'],
      targetPlanId: string,
      targetTitle: string,
      summary: string,
    ) => {
      const id = `audit-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const entry: AuditLogEntry = {
        id,
        planId: targetPlanId,
        planTitle: targetTitle,
        action,
        actorEmail: firebaseUser?.email || 'local-planner@open-clc.local',
        actorRole: userRole,
        summary,
        timestamp: new Date().toISOString(),
      };
      setAuditLogs((prev) => [entry, ...prev]);
      if (firebaseUser) {
        try {
          await appendAuditLogToCloud(entry, firebaseUser);
        } catch (err) {
          console.error('Audit log cloud write failed:', err);
        }
      }
    },
    [firebaseUser, userRole],
  );

  const handleOptimize = () => {
    setOptCounter((c) => c + 1);
    setSaveStatusMessage(
      `Optimized ${packingResult.totalItemsPacked} items across ${packingResult.containers.length}× ${containerCode}.`,
    );
    void recordAudit(
      'OPTIMIZED',
      planId,
      title,
      `Optimized ${packingResult.totalItemsPacked} units in ${containerCode} (${packingResult.overallVolumeUtilizationPct}% vol).`,
    );
  };

  const handleSavePlan = async () => {
    if (skus.length === 0) {
      setSaveStatusMessage('Add at least one SKU before saving.');
      return;
    }
    const now = new Date().toISOString();
    const record: LoadPlanRecord = {
      id: planId,
      shareCode,
      title: title.trim() || 'Untitled Shipment Plan',
      originPort: originPort.trim() || 'Origin',
      destinationPort: destinationPort.trim() || 'Destination',
      containerCode,
      skus,
      totalCbm: packingResult.totalCbm,
      totalWeightKg: packingResult.totalWeightKg,
      containerCount: Math.max(1, packingResult.containers.length),
      volumeUtilizationPct: packingResult.overallVolumeUtilizationPct,
      estimatedCostUsd: packingResult.estimatedTotalFreightUsd,
      ownerId: firebaseUser?.uid || 'local-planner',
      ownerEmail: firebaseUser?.email || 'local-planner@open-clc.local',
      createdAt: now,
      updatedAt: now,
    };

    setSavedPlans((prev) => {
      const exists = prev.some((p) => p.id === record.id);
      if (exists) return prev.map((p) => (p.id === record.id ? record : p));
      return [record, ...prev];
    });

    if (firebaseUser) {
      await saveLoadPlanToCloud(record, firebaseUser, true);
      setSaveStatusMessage(`Saved to Firestore & published share link /plan/${shareCode}`);
    } else {
      setSaveStatusMessage(`Saved in workspace (Sign in with Google to sync to Firestore).`);
    }

    await recordAudit(
      'UPDATED',
      record.id,
      record.title,
      `Saved ${record.containerCount}× ${record.containerCode} (${record.totalCbm} m³, ${record.volumeUtilizationPct}% util).`,
    );
  };

  const handleCopyShareLink = async () => {
    const url = `${window.location.origin}/plan/${shareCode}`;
    try {
      await navigator.clipboard.writeText(url);
      setSaveStatusMessage(`Copied share link: /plan/${shareCode}`);
    } catch {
      setSaveStatusMessage(`Share link ready: /plan/${shareCode}`);
    }
    void recordAudit('SHARED', planId, title, `Shared warehouse link /plan/${shareCode} (rates hidden).`);
  };

  const handleExportPdf = async () => {
    const bytes = await generateStuffingPlanPdf({
      title,
      shareCode,
      originPort,
      destinationPort,
      result: packingResult,
      includeRates: canViewRates,
    });
    triggerFileDownload(new Uint8Array(bytes), `stuffing-plan-${shareCode}.pdf`, 'application/pdf');
    void recordAudit('EXPORTED_PDF', planId, title, 'Exported PDF stuffing diagram & step list.');
  };

  const handleExportCsv = () => {
    const csv = buildPackingListCsv({
      title,
      shareCode,
      result: packingResult,
      includeRates: canViewRates,
    });
    triggerFileDownload(csv, `packing-list-${shareCode}.csv`, 'text/csv;charset=utf-8');
    void recordAudit('EXPORTED_CSV', planId, title, 'Exported CSV packing list.');
  };

  const loadPlanIntoWorkbench = (plan: LoadPlanRecord) => {
    setPlanId(plan.id);
    setShareCode(plan.shareCode);
    setTitle(plan.title);
    setOriginPort(plan.originPort);
    setDestinationPort(plan.destinationPort);
    setContainerCode(plan.containerCode);
    setSkus(plan.skus);
    setActiveContainerIndex(0);
    setActiveTab('workbench');
    setSaveStatusMessage(`Loaded "${plan.title}"`);
  };

  const openShareRoute = (code: string) => {
    window.history.pushState({}, '', `/plan/${code}`);
    setShareRouteCode(code);
  };

  const exitShareRoute = () => {
    window.history.pushState({}, '', '/');
    setShareRouteCode(null);
  };

  if (shareRouteCode) {
    return (
      <ErrorBoundary>
        <PublicShareView
          shareCode={shareRouteCode}
          localPlans={savedPlans}
          onExitShare={exitShareRoute}
        />
      </ErrorBoundary>
    );
  }

  const activeContainer =
    packingResult.containers[activeContainerIndex] ?? packingResult.containers[0] ?? null;
  const totalSteps = activeContainer?.placedItems.length ?? 0;
  const activeStep = stepLimit === null ? totalSteps : Math.min(stepLimit, totalSteps);
  const sponsorUrl = import.meta.env.VITE_SPONSOR_URL as string | undefined;

  return (
    <ErrorBoundary>
      <div
        className={`flex flex-col bg-[#F4F6F8] text-slate-900 ${
          activeTab === 'workbench' ? 'min-h-screen lg:h-screen lg:overflow-hidden' : 'min-h-screen'
        }`}
      >
        {/* Strict 3-Zone Top Bar */}
        <header className="min-h-14 bg-white border-b border-slate-200 px-3 sm:px-6 flex flex-wrap lg:flex-nowrap items-center justify-between gap-x-4 lg:gap-8 shrink-0">
          <a
            href="/"
            onClick={(e) => {
              e.preventDefault();
              setActiveTab('workbench');
            }}
            className="text-sm sm:text-base font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 py-3 lg:py-0"
          >
            open-container-load-calculator
          </a>

          <nav className="order-3 lg:order-none w-full lg:w-auto border-t lg:border-t-0 border-slate-100 flex items-center gap-4 sm:gap-6 text-sm font-medium text-slate-600 overflow-x-auto">
            {(
              [
                ['workbench', 'Workbench'],
                ['compare', 'Fleet Compare'],
                ['plans', 'Saved Plans'],
                ['audit', 'Audit Log'],
              ] as const
            ).map(([tabId, label]) => (
              <button
                key={tabId}
                type="button"
                onClick={() => setActiveTab(tabId)}
                className={`py-2.5 lg:py-4 border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                  activeTab === tabId
                    ? 'border-blue-700 text-slate-900 font-semibold'
                    : 'border-transparent hover:text-slate-900'
                }`}
              >
                {label}
              </button>
            ))}
          </nav>

          <div className="shrink-0">
            {firebaseUser ? (
              <button
                type="button"
                onClick={() => void logOut()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-50 whitespace-nowrap shrink-0"
              >
                <LogOut className="w-3.5 h-3.5" />
                Sign Out ({userRole})
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void signInWithGoogle()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 sm:px-4 py-1.5 sm:py-2 text-xs font-semibold text-white hover:bg-slate-800 whitespace-nowrap shrink-0"
              >
                <UserCheck className="w-3.5 h-3.5" />
                Sign In
              </button>
            )}
          </div>
        </header>

        {/* Main Content */}
        {activeTab === 'workbench' && (
          <main className="flex-1 min-h-0 flex flex-col lg:flex-row lg:overflow-hidden">
            <CargoSkuPanel
              title={title}
              onTitleChange={setTitle}
              originPort={originPort}
              onOriginPortChange={setOriginPort}
              destinationPort={destinationPort}
              onDestinationPortChange={setDestinationPort}
              containerCode={containerCode}
              onContainerCodeChange={setContainerCode}
              skus={skus}
              onAddSku={(sku) => {
                setSkus((prev) => [...prev, sku]);
                setSaveStatusMessage(`Added ${sku.skuCode} (×${sku.quantity})`);
              }}
              onUpdateSkuQuantity={(id, qty) =>
                setSkus((prev) => prev.map((s) => (s.id === id ? { ...s, quantity: qty } : s)))
              }
              onRemoveSku={(id) => setSkus((prev) => prev.filter((s) => s.id !== id))}
              onLoadPreset={(presetId) => {
                const found = SEED_LOAD_PLANS.find((p) => p.id === presetId);
                if (found) {
                  setPlanId(found.id);
                  setShareCode(found.shareCode);
                  setTitle(found.title);
                  setOriginPort(found.originPort);
                  setDestinationPort(found.destinationPort);
                  setContainerCode(found.containerCode);
                  setSkus(found.skus);
                  setActiveContainerIndex(0);
                  setSaveStatusMessage(`Loaded preset ${found.shareCode}`);
                }
              }}
              onOptimize={handleOptimize}
            />

            <div className="flex-1 min-w-0 min-h-[480px] lg:h-full relative overflow-hidden">
              {activeContainer ? (
                <ContainerViewport3D
                  container={activeContainer}
                  activeStep={activeStep}
                  onActiveStepChange={setStepLimit}
                  selectedItem={selectedItem}
                  onSelectItem={setSelectedItem}
                />
              ) : (
                <div className="w-full h-full flex items-center justify-center bg-[#EAF0F6] p-8 text-center">
                  <div className="max-w-sm bg-white border border-slate-200 rounded-xl p-6">
                    <p className="text-sm font-semibold text-slate-900">No valid cargo packed</p>
                    <p className="mt-1 text-xs text-slate-600">
                      Add cargo items within the container&apos;s dimensions and payload capacity to inspect the 3D load plan.
                    </p>
                  </div>
                </div>
              )}
            </div>

            <ManifestAndMetricsPanel
              result={packingResult}
              activeContainerIndex={activeContainerIndex}
              onSelectContainerIndex={setActiveContainerIndex}
              activeStep={activeStep}
              onSelectStep={(step, item) => {
                setStepLimit(step);
                setSelectedItem(item);
              }}
              canViewRates={canViewRates}
              onExportPdf={() => void handleExportPdf()}
              onExportCsv={handleExportCsv}
              onSavePlan={() => void handleSavePlan()}
              onCopyShareLink={() => void handleCopyShareLink()}
              saveStatusMessage={saveStatusMessage}
            />
          </main>
        )}

        {activeTab === 'compare' && (
          <main className="flex-1">
            <FleetCompareView
              skus={skus}
              activeContainerCode={containerCode}
              userRole={userRole}
              onSelectContainer={(code) => {
                setContainerCode(code);
                setActiveTab('workbench');
                setSaveStatusMessage(`Switched equipment to ${code}`);
              }}
            />
          </main>
        )}

        {(activeTab === 'plans' || activeTab === 'audit') && (
          <main className="flex-1">
            <SavedPlansAndAuditView
              mode={activeTab}
              plans={savedPlans}
              auditLogs={auditLogs}
              userRole={userRole}
              firebaseUser={firebaseUser}
              onChangePreviewRole={setPreviewRole}
              onLoadPlan={loadPlanIntoWorkbench}
              onDeletePlan={(plan) => {
                setSavedPlans((prev) => prev.filter((p) => p.id !== plan.id));
                if (firebaseUser) {
                  void deleteCloudLoadPlan(plan.id, plan.shareCode);
                }
              }}
              onOpenShareCode={openShareRoute}
              onSignIn={() => void signInWithGoogle()}
            />
          </main>
        )}

        {activeTab !== 'workbench' && (
          <footer className="border-t border-slate-200 bg-white px-6 py-3 text-xs text-slate-500 flex items-center justify-between">
            <span>open-container-load-calculator · Apache-2.0 Open Source</span>
            {sponsorUrl && (
              <a
                href={sponsorUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="text-blue-700 hover:underline"
              >
                Sponsor Project
              </a>
            )}
          </footer>
        )}
      </div>
    </ErrorBoundary>
  );
}
