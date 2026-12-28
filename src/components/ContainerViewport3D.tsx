import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  Box,
  ChevronLeft,
  ChevronRight,
  Eye,
  EyeOff,
  Layers,
  Pause,
  Play,
  RotateCcw,
} from 'lucide-react';
import type { PackedContainer, PlacedItem } from '../engine/types';
import { buildContainerAndCargoGroup, type ContainerViewMode } from '../three/containerBuilder';

export type CameraPreset = 'iso' | 'doors' | 'side' | 'top';

interface ContainerViewport3DProps {
  container: PackedContainer;
  activeStep: number;
  onActiveStepChange: (step: number) => void;
  selectedItem: PlacedItem | null;
  onSelectItem: (item: PlacedItem | null) => void;
}

const isSoftwareGl = (() => {
  if (typeof document === 'undefined') return false;
  const gl = document.createElement('canvas').getContext('webgl2');
  if (!gl) return true;
  const ext = gl.getExtension('WEBGL_debug_renderer_info');
  const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
  const gpu = String(gl.getParameter(param));
  gl.getExtension('WEBGL_lose_context')?.loseContext();
  return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
})();

export function ContainerViewport3D({
  container,
  activeStep,
  onActiveStepChange,
  selectedItem,
  onSelectItem,
}: ContainerViewport3DProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [viewMode, setViewMode] = useState<ContainerViewMode>('xray');
  const [isPlaying, setIsPlaying] = useState(false);
  const [hudCollapsed, setHudCollapsed] = useState(false);
  const [hoveredItem, setHoveredItem] = useState<PlacedItem | null>(null);
  const [contextLost, setContextLost] = useState(false);

  const totalSteps = container.placedItems.length;

  // Refs for stable WebGL loop
  const onSelectRef = useRef(onSelectItem);
  onSelectRef.current = onSelectItem;

  const sceneRefs = useRef<{
    scene: THREE.Scene;
    camera: THREE.PerspectiveCamera;
    controls: OrbitControls;
    renderer: THREE.WebGLRenderer;
    built: ReturnType<typeof buildContainerAndCargoGroup> | null;
    requestRender: () => void;
    cameraTargetPos: THREE.Vector3 | null;
    controlsTargetGoal: THREE.Vector3 | null;
    highlightMat: THREE.MeshStandardMaterial;
    selectedMat: THREE.MeshStandardMaterial;
  } | null>(null);

  // Playback timer for Step-by-Step loading animation
  useEffect(() => {
    if (!isPlaying || totalSteps === 0) return;
    const id = window.setInterval(() => {
      onActiveStepChange(activeStep >= totalSteps ? 1 : activeStep + 1);
    }, 320);
    return () => window.clearInterval(id);
  }, [isPlaying, activeStep, totalSteps, onActiveStepChange]);

  // Keyboard shortcut 'H' to toggle HUD dock
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.key === 'h' || e.key === 'H') {
        setHudCollapsed((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // Initialize WebGLRenderer & Scene ONCE
  useEffect(() => {
    const host = mountRef.current;
    if (!host) return;

    const width = Math.max(host.clientWidth, 320);
    const height = Math.max(host.clientHeight, 320);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0xeaf0f6);
    scene.fog = new THREE.Fog(0xeaf0f6, 22, 58);

    const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 120);
    camera.position.set(11.5, 6.2, 10.5);

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.06;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    host.appendChild(renderer.domElement);

    // Studio IBL via RoomEnvironment on every device
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envTex = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    pmremGenerator.dispose();

    // 3-point warm/cool industrial studio lighting
    const hemi = new THREE.HemisphereLight(0xf8fafc, 0xcbd5e1, 0.75);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xfffbeb, 1.35);
    keyLight.position.set(12, 16, 11);
    if (!isSoftwareGl) {
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.set(1024, 1024);
      keyLight.shadow.camera.near = 2;
      keyLight.shadow.camera.far = 45;
      const d = 11;
      keyLight.shadow.camera.left = -d;
      keyLight.shadow.camera.right = d;
      keyLight.shadow.camera.top = d;
      keyLight.shadow.camera.bottom = -d;
      keyLight.shadow.bias = -0.0005;
      keyLight.shadow.normalBias = 0.02;
    }
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0xdbeafe, 0.55);
    rimLight.position.set(-12, 8, -10);
    scene.add(rimLight);

    // Subtle warehouse yard ground grid
    const groundGrid = new THREE.GridHelper(36, 36, 0xcbd5e1, 0xdbe3ec);
    groundGrid.position.y = -0.15;
    scene.add(groundGrid);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.07;
    controls.minDistance = 3.2;
    controls.maxDistance = 32;
    controls.maxPolarAngle = Math.PI * 0.485;
    controls.target.set(0, 1.25, 0);

    const highlightMat = new THREE.MeshStandardMaterial({
      color: 0x3b82f6,
      emissive: 0x1d4ed8,
      emissiveIntensity: 0.35,
      roughness: 0.4,
      metalness: 0.15,
    });
    const selectedMat = new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      emissive: 0xd97706,
      emissiveIntensity: 0.32,
      roughness: 0.35,
      metalness: 0.15,
    });

    let frameId = 0;
    let renderBusy = false;
    let renderDirty = false;
    let lastTime = performance.now();

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync =
        typeof gl.fenceSync === 'function'
          ? gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0)
          : null;
      gl.flush();
      let polls = 0;
      const poll = () => {
        polls += 1;
        const status =
          sync && typeof gl.clientWaitSync === 'function'
            ? gl.clientWaitSync(sync, 0, 0)
            : gl.ALREADY_SIGNALED;
        const done =
          status === gl.ALREADY_SIGNALED ||
          status === gl.CONDITION_SATISFIED ||
          status === gl.WAIT_FAILED;
        if (!done && polls < 30) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    const stateObj = {
      scene,
      camera,
      controls,
      renderer,
      built: null as ReturnType<typeof buildContainerAndCargoGroup> | null,
      requestRender: () => {},
      cameraTargetPos: null as THREE.Vector3 | null,
      controlsTargetGoal: null as THREE.Vector3 | null,
      highlightMat,
      selectedMat,
    };

    function requestRender() {
      if (renderBusy) {
        renderDirty = true;
        return;
      }
      renderBusy = true;
      frameId = requestAnimationFrame((now) => {
        renderDirty = false;
        const dt = Math.min(0.1, (now - lastTime) / 1000);
        lastTime = now;

        let keepAnimating = false;
        if (stateObj.cameraTargetPos && stateObj.controlsTargetGoal) {
          if (isSoftwareGl) {
            camera.position.copy(stateObj.cameraTargetPos);
            controls.target.copy(stateObj.controlsTargetGoal);
            stateObj.cameraTargetPos = null;
            stateObj.controlsTargetGoal = null;
          } else {
            const lambda = 9;
            camera.position.x = THREE.MathUtils.damp(
              camera.position.x,
              stateObj.cameraTargetPos.x,
              lambda,
              dt,
            );
            camera.position.y = THREE.MathUtils.damp(
              camera.position.y,
              stateObj.cameraTargetPos.y,
              lambda,
              dt,
            );
            camera.position.z = THREE.MathUtils.damp(
              camera.position.z,
              stateObj.cameraTargetPos.z,
              lambda,
              dt,
            );
            controls.target.x = THREE.MathUtils.damp(
              controls.target.x,
              stateObj.controlsTargetGoal.x,
              lambda,
              dt,
            );
            controls.target.y = THREE.MathUtils.damp(
              controls.target.y,
              stateObj.controlsTargetGoal.y,
              lambda,
              dt,
            );
            controls.target.z = THREE.MathUtils.damp(
              controls.target.z,
              stateObj.controlsTargetGoal.z,
              lambda,
              dt,
            );
            if (camera.position.distanceTo(stateObj.cameraTargetPos) < 0.04) {
              stateObj.cameraTargetPos = null;
              stateObj.controlsTargetGoal = null;
            } else {
              keepAnimating = true;
            }
          }
        }

        controls.update();
        renderer.render(scene, camera);

        const done = () => {
          renderBusy = false;
          if (renderDirty || keepAnimating) requestRender();
        };
        if (isSoftwareGl) afterDraw(done);
        else done();
      });
    }

    stateObj.requestRender = requestRender;
    sceneRefs.current = stateObj;

    const onControlStart = () => {
      stateObj.cameraTargetPos = null;
      stateObj.controlsTargetGoal = null;
    };
    controls.addEventListener('start', onControlStart);
    controls.addEventListener('change', requestRender);

    // Raycasting for hover & click
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let lastRaycast = 0;

    const updatePointer = (ev: PointerEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
    };

    const onPointerMove = (ev: PointerEvent) => {
      const now = performance.now();
      if (now - lastRaycast < 50) return;
      lastRaycast = now;
      if (!stateObj.built) return;
      updatePointer(ev);
      raycaster.setFromCamera(pointer, camera);
      const visibleMeshes = stateObj.built.cargoMeshes.filter((m) => m.parent?.visible);
      const hits = raycaster.intersectObjects(visibleMeshes, false);
      if (hits.length > 0) {
        const item = hits[0].object.userData.placedItem as PlacedItem;
        setHoveredItem(item);
        renderer.domElement.style.cursor = 'pointer';
      } else {
        setHoveredItem(null);
        renderer.domElement.style.cursor = 'grab';
      }
    };

    const onClick = (ev: MouseEvent) => {
      if (!stateObj.built) return;
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const visibleMeshes = stateObj.built.cargoMeshes.filter((m) => m.parent?.visible);
      const hits = raycaster.intersectObjects(visibleMeshes, false);
      if (hits.length > 0) {
        const item = hits[0].object.userData.placedItem as PlacedItem;
        onSelectRef.current(item);
      } else {
        onSelectRef.current(null);
      }
    };

    const onContextLost = (e: Event) => {
      e.preventDefault();
      setContextLost(true);
    };
    const onContextRestored = () => {
      setContextLost(false);
      requestRender();
    };

    renderer.domElement.addEventListener('pointermove', onPointerMove);
    renderer.domElement.addEventListener('click', onClick);
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', onContextRestored);

    const resizeObserver = new ResizeObserver(() => {
      const w = Math.max(host.clientWidth, 320);
      const h = Math.max(host.clientHeight, 320);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      requestRender();
    });
    resizeObserver.observe(host);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }
    requestRender();

    return () => {
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      resizeObserver.disconnect();
      controls.removeEventListener('start', onControlStart);
      controls.removeEventListener('change', requestRender);
      controls.dispose();
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      renderer.domElement.removeEventListener('click', onClick);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);
      if (stateObj.built) {
        scene.remove(stateObj.built.root);
        stateObj.built.dispose();
      }
      envTex.dispose();
      highlightMat.dispose();
      selectedMat.dispose();
      groundGrid.geometry.dispose();
      (groundGrid.material as THREE.Material).dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === host) {
        host.removeChild(renderer.domElement);
      }
      sceneRefs.current = null;
    };
  }, []);

  // Rebuild container & cargo geometry when container/viewMode changes
  useEffect(() => {
    const refs = sceneRefs.current;
    if (!refs) return;

    if (refs.built) {
      refs.scene.remove(refs.built.root);
      refs.built.dispose();
    }

    const maxAniso = refs.renderer.capabilities.getMaxAnisotropy();
    const built = buildContainerAndCargoGroup(
      container.spec,
      container.placedItems,
      container.cog,
      viewMode,
      maxAniso,
    );
    refs.built = built;
    refs.scene.add(built.root);

    // Frame camera based on container length
    const lenM = container.spec.lengthCm * 0.01;
    const goalPos = new THREE.Vector3(lenM * 0.96, 5.0 + lenM * 0.14, lenM * 0.88);
    const goalTarget = new THREE.Vector3(0, container.spec.heightCm * 0.0048, 0);
    if (isSoftwareGl) {
      refs.camera.position.copy(goalPos);
      refs.controls.target.copy(goalTarget);
      refs.controls.update();
      refs.cameraTargetPos = null;
      refs.controlsTargetGoal = null;
    } else {
      refs.cameraTargetPos = goalPos;
      refs.controlsTargetGoal = goalTarget;
    }
    refs.requestRender();
  }, [container, viewMode]);

  // Update step visibility & active/selected highlight without rebuilding scene
  useEffect(() => {
    const refs = sceneRefs.current;
    if (!refs || !refs.built) return;

    for (const [step, group] of refs.built.cargoGroups.entries()) {
      group.visible = step <= activeStep;
    }

    for (const mesh of refs.built.cargoMeshes) {
      const item = mesh.userData.placedItem as PlacedItem;
      if (!mesh.userData.origMaterial) {
        mesh.userData.origMaterial = mesh.material;
      }
      if (selectedItem && selectedItem.instanceId === item.instanceId) {
        mesh.material = refs.selectedMat;
      } else if (item.loadingStep === activeStep && activeStep < totalSteps) {
        mesh.material = refs.highlightMat;
      } else {
        mesh.material = mesh.userData.origMaterial;
      }
    }

    refs.requestRender();
  }, [activeStep, selectedItem, totalSteps, container, viewMode]);

  const applyCameraPreset = (preset: CameraPreset) => {
    const refs = sceneRefs.current;
    if (!refs) return;
    const lenM = container.spec.lengthCm * 0.01;
    const hM = container.spec.heightCm * 0.01;

    refs.controlsTargetGoal = new THREE.Vector3(0, hM * 0.48, 0);
    if (preset === 'iso') {
      refs.cameraTargetPos = new THREE.Vector3(lenM * 0.92, 5.2 + lenM * 0.12, lenM * 0.85);
    } else if (preset === 'doors') {
      refs.cameraTargetPos = new THREE.Vector3(lenM * 0.95 + 2.5, hM * 0.8, 0.01);
    } else if (preset === 'side') {
      refs.cameraTargetPos = new THREE.Vector3(0, hM * 0.65, Math.max(9.5, lenM * 1.05));
    } else {
      refs.cameraTargetPos = new THREE.Vector3(0.01, Math.max(11, lenM * 1.1), 0.01);
    }
    refs.requestRender();
  };

  const inspected = hoveredItem ?? selectedItem;

  return (
    <div
      className="relative w-full h-full min-h-[480px] overflow-hidden bg-[#EAF0F6] select-none"
      data-testid="container-3d-viewport"
      data-active-step={activeStep}
      data-total-steps={totalSteps}
      data-view-mode={viewMode}
    >
      {/* Dedicated empty mount node for Three.js WebGL canvas */}
      <div ref={mountRef} className="w-full h-full" />

      {contextLost && (
        <div className="absolute inset-0 flex items-center justify-center bg-slate-100/95 text-slate-800 p-6 text-center">
          <div className="max-w-sm">
            <p className="font-semibold text-base mb-1">WebGL context paused</p>
            <p className="text-sm text-slate-600">
              Your browser suspended 3D rendering. Resize or reload the viewport to restore the interactive model.
            </p>
          </div>
        </div>
      )}

      {/* Minimal Top-Left Spec & Hover Inspector */}
      <div className="pointer-events-none absolute top-3 left-3 z-10 flex flex-col gap-2 max-w-xs">
        <div className="pointer-events-auto rounded-lg border border-slate-300 bg-[#FFFFFFF2] px-3 py-2 shadow-sm">
          <div className="flex items-center gap-2 text-xs text-slate-500 font-medium">
            <span className="font-mono font-semibold text-slate-900">{container.spec.code}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">
              {container.spec.lengthCm}×{container.spec.widthCm}×{container.spec.heightCm} cm
            </span>
          </div>
          <div className="mt-1 flex items-center gap-3 text-xs font-mono tabular-nums text-slate-700">
            <span>
              CoG: {container.cog.balanceStatus === 'BALANCED' ? 'Balanced' : container.cog.balanceStatus.replace('_', ' ')}
            </span>
            <span aria-hidden="true">·</span>
            <span>Rear Doors →</span>
          </div>
        </div>

        {inspected && (
          <div
            className="pointer-events-auto rounded-lg border border-blue-200 bg-[#FFFFFFF5] px-3 py-2.5 shadow-sm"
            data-testid="cargo-3d-inspector"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <span
                  className="inline-block w-2.5 h-2.5 rounded-sm shrink-0"
                  style={{ backgroundColor: inspected.color }}
                />
                <span className="text-xs font-mono font-semibold text-slate-900 truncate">
                  Step {inspected.loadingStep} · {inspected.skuCode}
                </span>
              </div>
              {selectedItem && (
                <button
                  type="button"
                  onClick={() => onSelectItem(null)}
                  className="text-xs text-slate-500 hover:text-slate-800 whitespace-nowrap"
                >
                  Clear
                </button>
              )}
            </div>
            <p className="text-xs font-medium text-slate-800 mt-1 truncate">{inspected.name}</p>
            <div className="mt-1.5 grid grid-cols-2 gap-x-3 gap-y-0.5 text-[11px] font-mono tabular-nums text-slate-600">
              <span>Pos X/Y/Z:</span>
              <span className="text-right text-slate-900">
                {inspected.x}/{inspected.y}/{inspected.z} cm
              </span>
              <span>Size L×H×W:</span>
              <span className="text-right text-slate-900">
                {inspected.dx}×{inspected.dy}×{inspected.dz} cm
              </span>
              <span>Unit Weight:</span>
              <span className="text-right text-slate-900">{inspected.weightKg} kg</span>
              <span>Stacking:</span>
              <span className="text-right text-slate-900">
                {inspected.stackingMode === 'STACKABLE' ? 'Stackable' : 'Non-Stackable'}
              </span>
            </div>
          </div>
        )}
      </div>

      {/* Collapsible Unified Bottom Control Dock */}
      <div className="absolute bottom-3 left-1/2 -translate-x-1/2 z-10 w-[min(860px,95%)] flex flex-col items-center pointer-events-none">
        <button
          type="button"
          onClick={() => setHudCollapsed((c) => !c)}
          className="pointer-events-auto mb-1.5 inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-[#FFFFFFF2] px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 shadow-sm whitespace-nowrap shrink-0"
          aria-expanded={!hudCollapsed}
        >
          {hudCollapsed ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
          {hudCollapsed ? 'Show Controls (H)' : 'Hide Controls (H)'}
        </button>

        {!hudCollapsed && (
          <div className="pointer-events-auto w-full rounded-xl border border-slate-300 bg-[#FFFFFFF5] px-4 py-2.5 shadow-md flex flex-col gap-2">
            {/* Row 1: Step-by-Step Loading Sequence Slider */}
            <div className="flex items-center gap-3">
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  aria-label="Play or pause loading sequence"
                  onClick={() => {
                    if (activeStep >= totalSteps) onActiveStepChange(1);
                    setIsPlaying((p) => !p);
                  }}
                  disabled={totalSteps === 0}
                  className="inline-flex items-center justify-center w-8 h-8 rounded-md bg-blue-700 text-white hover:bg-blue-800 disabled:opacity-40 transition-colors"
                >
                  {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                </button>
                <button
                  type="button"
                  aria-label="Previous loading step"
                  onClick={() => {
                    setIsPlaying(false);
                    onActiveStepChange(Math.max(0, activeStep - 1));
                  }}
                  disabled={activeStep <= 0}
                  className="inline-flex items-center justify-center w-8 h-8 rounded-md border border-slate-200 text-slate-700 hover:bg-slate-100 disabled:opacity-40"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  aria-label="Next loading step"
                  onClick={() => {
                    setIsPlaying(false);
                    onActiveStepChange(Math.min(totalSteps, activeStep + 1));
                  }}
                  disabled={activeStep >= totalSteps}
                  className="inline-flex items-center justify-center w-8 h-8 rounded-md border border-slate-200 text-slate-700 hover:bg-slate-100 disabled:opacity-40"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>

              <div className="flex-1 flex items-center gap-3 min-w-0">
                <label
                  htmlFor="loading-sequence-slider"
                  className="text-xs font-medium text-slate-700 whitespace-nowrap shrink-0"
                >
                  Loading Sequence
                </label>
                <input
                  id="loading-sequence-slider"
                  type="range"
                  min={0}
                  max={Math.max(1, totalSteps)}
                  value={activeStep}
                  disabled={totalSteps === 0}
                  onChange={(e) => {
                    setIsPlaying(false);
                    onActiveStepChange(Number(e.target.value));
                  }}
                  className="w-full accent-blue-700 cursor-pointer"
                />
                <span
                  className="text-xs font-mono tabular-nums font-semibold text-slate-900 whitespace-nowrap shrink-0 min-w-[78px] text-right"
                  data-testid="step-counter"
                >
                  Step {activeStep} / {totalSteps}
                </span>
              </div>
            </div>

            {/* Row 2: View Modes & Camera Presets */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-slate-200">
              <div className="flex items-center gap-1 bg-slate-100 p-0.5 rounded-md">
                {(
                  [
                    ['xray', 'X-Ray'],
                    ['wireframe', 'Wireframe'],
                    ['solid', 'Cutaway'],
                  ] as const
                ).map(([mode, label]) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => setViewMode(mode)}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
                      viewMode === mode
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {mode === 'xray' ? (
                      <Layers className="w-3.5 h-3.5" />
                    ) : (
                      <Box className="w-3.5 h-3.5" />
                    )}
                    {label}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-1">
                {(
                  [
                    ['iso', 'Isometric'],
                    ['doors', 'Rear Doors'],
                    ['side', 'Side'],
                    ['top', 'Top'],
                  ] as const
                ).map(([preset, label]) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => applyCameraPreset(preset)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded border border-slate-200 text-slate-700 hover:bg-slate-100 transition-colors whitespace-nowrap shrink-0"
                  >
                    {preset === 'iso' && <RotateCcw className="w-3 h-3" />}
                    {label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
