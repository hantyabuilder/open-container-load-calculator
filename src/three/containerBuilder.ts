import * as THREE from 'three';
import type { CenterOfGravity, ContainerSpec, PlacedItem } from '../engine/types';
import {
  createContactShadowTexture,
  createCorrugatedBumpTexture,
  createFloorGridTexture,
  createWoodFloorTexture,
} from './textures';

export type ContainerViewMode = 'xray' | 'wireframe' | 'solid';

export interface BuiltContainerScene {
  root: THREE.Group;
  cargoMeshes: THREE.Mesh[];
  cargoGroups: Map<number, THREE.Group>;
  dispose: () => void;
}

const CM_TO_M = 0.01;

export function buildContainerAndCargoGroup(
  spec: ContainerSpec,
  placedItems: PlacedItem[],
  cog: CenterOfGravity,
  viewMode: ContainerViewMode,
  maxAnisotropy: number,
): BuiltContainerScene {
  const disposables: Array<{ dispose: () => void }> = [];
  const track = <T extends { dispose: () => void }>(res: T): T => {
    disposables.push(res);
    return res;
  };

  const L = spec.lengthCm * CM_TO_M;
  const W = spec.widthCm * CM_TO_M;
  const H = spec.heightCm * CM_TO_M;

  const root = new THREE.Group();
  // Shift container so geometric center in X/Z is at origin (0, 0, 0), floor is at y = 0
  const offsetX = -L / 2;
  const offsetZ = -W / 2;

  // 1. Contact shadow beneath chassis
  const shadowTex = track(createContactShadowTexture());
  const shadowGeo = track(new THREE.PlaneGeometry(L + 3.2, W + 2.4));
  const shadowMat = track(
    new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.75,
    }),
  );
  const shadowPlane = new THREE.Mesh(shadowGeo, shadowMat);
  shadowPlane.rotation.x = -Math.PI / 2;
  shadowPlane.position.set(0, -0.145, 0);
  root.add(shadowPlane);

  // 2. Steel under-chassis sills & corner castings
  const steelDarkMat = track(
    new THREE.MeshStandardMaterial({
      color: spec.category === 'ISO_REEFER' ? 0x334155 : 0x1e293b,
      metalness: 0.78,
      roughness: 0.34,
    }),
  );
  const containerShellColor =
    spec.category === 'ISO_REEFER'
      ? 0xe2e8f0
      : spec.category === 'BOX_TRUCK'
        ? 0xdbeafe
        : 0x1d4ed8;
  const bumpTex = track(createCorrugatedBumpTexture(maxAnisotropy));

  const chassisGeo = track(new THREE.BoxGeometry(L + 0.16, 0.12, W + 0.14));
  const chassisMesh = new THREE.Mesh(chassisGeo, steelDarkMat);
  chassisMesh.position.set(0, -0.07, 0);
  chassisMesh.receiveShadow = true;
  root.add(chassisMesh);

  // 3. Hardwood floor deck
  const woodTex = track(createWoodFloorTexture(maxAnisotropy));
  const floorMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: woodTex,
      roughness: 0.82,
      metalness: 0.04,
    }),
  );
  const floorGeo = track(new THREE.BoxGeometry(L, 0.03, W));
  const floorMesh = new THREE.Mesh(floorGeo, floorMat);
  floorMesh.position.set(0, -0.015, 0);
  floorMesh.receiveShadow = true;
  root.add(floorMesh);

  // 4. Meter scale overlay on floor (disjoint Y +0.004 with polygonOffset to avoid Z-fighting)
  const gridTex = track(createFloorGridTexture(L, W, maxAnisotropy));
  const gridMat = track(
    new THREE.MeshBasicMaterial({
      map: gridTex,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    }),
  );
  const gridGeo = track(new THREE.PlaneGeometry(L, W));
  const gridMesh = new THREE.Mesh(gridGeo, gridMat);
  gridMesh.rotation.x = -Math.PI / 2;
  gridMesh.position.set(0, 0.004, 0);
  root.add(gridMesh);

  // 5. Structural Corner Posts + Top/Bottom Rails (4 vertical posts + 4 top rails)
  const postGeo = track(new THREE.BoxGeometry(0.08, H + 0.12, 0.08));
  const postCoords: Array<[number, number]> = [
    [-L / 2 - 0.04, -W / 2 - 0.04],
    [-L / 2 - 0.04, W / 2 + 0.04],
    [L / 2 + 0.04, -W / 2 - 0.04],
    [L / 2 + 0.04, W / 2 + 0.04],
  ];
  for (const [px, pz] of postCoords) {
    const post = new THREE.Mesh(postGeo, steelDarkMat);
    post.position.set(px, H / 2, pz);
    post.castShadow = true;
    root.add(post);
  }

  const longRailGeo = track(new THREE.BoxGeometry(L + 0.16, 0.07, 0.07));
  for (const pz of [-W / 2 - 0.04, W / 2 + 0.04]) {
    const rail = new THREE.Mesh(longRailGeo, steelDarkMat);
    rail.position.set(0, H + 0.035, pz);
    root.add(rail);
  }

  const crossRailGeo = track(new THREE.BoxGeometry(0.07, 0.07, W + 0.16));
  for (const px of [-L / 2 - 0.04, L / 2 + 0.04]) {
    const rail = new THREE.Mesh(crossRailGeo, steelDarkMat);
    rail.position.set(px, H + 0.035, 0);
    root.add(rail);
  }

  // 6. Container outer wireframe guide (always crisp for spatial boundaries)
  const boundBoxGeo = track(new THREE.BoxGeometry(L, H, W));
  const boundEdgesGeo = track(new THREE.EdgesGeometry(boundBoxGeo));
  const boundLineMat = track(
    new THREE.LineBasicMaterial({
      color: viewMode === 'wireframe' ? 0x1d4ed8 : 0x475569,
      transparent: true,
      opacity: viewMode === 'wireframe' ? 0.85 : 0.45,
    }),
  );
  const boundLines = new THREE.LineSegments(boundEdgesGeo, boundLineMat);
  boundLines.position.set(0, H / 2, 0);
  root.add(boundLines);

  // 7. Corrugated Shell Walls & Open Rear Cargo Doors
  if (viewMode !== 'wireframe') {
    const isXray = viewMode === 'xray';
    const wallMat = track(
      new THREE.MeshStandardMaterial({
        color: containerShellColor,
        bumpMap: bumpTex,
        bumpScale: 0.018,
        metalness: 0.45,
        roughness: 0.48,
        transparent: isXray,
        opacity: isXray ? 0.16 : 0.92,
        depthWrite: !isXray,
        side: THREE.DoubleSide,
      }),
    );

    // Front bulkhead (x = -L/2)
    const frontGeo = track(new THREE.PlaneGeometry(W, H));
    const frontWall = new THREE.Mesh(frontGeo, wallMat);
    frontWall.rotation.y = Math.PI / 2;
    frontWall.position.set(-L / 2 - 0.01, H / 2, 0);
    root.add(frontWall);

    // Back wall (left side -Z)
    const sideGeo = track(new THREE.PlaneGeometry(L, H));
    const leftWall = new THREE.Mesh(sideGeo, wallMat);
    leftWall.position.set(0, H / 2, -W / 2 - 0.01);
    root.add(leftWall);

    if (isXray) {
      // Subtle translucent right wall & roof in X-ray mode so camera always sees inside
      const rightWall = new THREE.Mesh(sideGeo, wallMat);
      rightWall.position.set(0, H / 2, W / 2 + 0.01);
      root.add(rightWall);

      const roofGeo = track(new THREE.PlaneGeometry(L, W));
      const roof = new THREE.Mesh(roofGeo, wallMat);
      roof.rotation.x = Math.PI / 2;
      roof.position.set(0, H + 0.01, 0);
      root.add(roof);
    }

    // Swung-open Rear Cargo Doors (at x = +L/2)
    const doorW = W / 2;
    const doorGeo = track(new THREE.BoxGeometry(0.04, H - 0.02, doorW));
    const doorMat = track(
      new THREE.MeshStandardMaterial({
        color: containerShellColor,
        bumpMap: bumpTex,
        bumpScale: 0.015,
        metalness: 0.52,
        roughness: 0.42,
      }),
    );
    const lockingBarGeo = track(new THREE.CylinderGeometry(0.016, 0.016, H - 0.14, 8));

    // Left rear door hinged at (L/2, 0, -W/2)
    const leftDoorPivot = new THREE.Group();
    leftDoorPivot.position.set(L / 2 + 0.02, H / 2, -W / 2);
    leftDoorPivot.rotation.y = -Math.PI * 0.68; // Swung wide open
    const leftDoorMesh = new THREE.Mesh(doorGeo, doorMat);
    leftDoorMesh.position.set(0, 0, doorW / 2);
    leftDoorPivot.add(leftDoorMesh);
    const leftBar = new THREE.Mesh(lockingBarGeo, steelDarkMat);
    leftBar.position.set(0.03, 0, doorW * 0.72);
    leftDoorPivot.add(leftBar);
    root.add(leftDoorPivot);

    // Right rear door hinged at (L/2, 0, +W/2)
    const rightDoorPivot = new THREE.Group();
    rightDoorPivot.position.set(L / 2 + 0.02, H / 2, W / 2);
    rightDoorPivot.rotation.y = Math.PI * 0.68;
    const rightDoorMesh = new THREE.Mesh(doorGeo, doorMat);
    rightDoorMesh.position.set(0, 0, -doorW / 2);
    rightDoorPivot.add(rightDoorMesh);
    const rightBar = new THREE.Mesh(lockingBarGeo, steelDarkMat);
    rightBar.position.set(0.03, 0, -doorW * 0.72);
    rightDoorPivot.add(rightBar);
    root.add(rightDoorPivot);
  }

  // 8. Center-of-Gravity Plumb Indicator on Floor
  if (placedItems.length > 0) {
    const cogX = offsetX + cog.xCm * CM_TO_M;
    const cogY = cog.yCm * CM_TO_M;
    const cogZ = offsetZ + cog.zCm * CM_TO_M;
    const cogColor = cog.balanceStatus === 'BALANCED' ? 0x059669 : 0xd97706;

    const ringGeo = track(new THREE.RingGeometry(0.14, 0.22, 24));
    const ringMat = track(
      new THREE.MeshBasicMaterial({ color: cogColor, side: THREE.DoubleSide }),
    );
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(cogX, 0.012, cogZ);
    root.add(ring);

    const plumbGeo = track(
      new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(cogX, 0.012, cogZ),
        new THREE.Vector3(cogX, Math.max(0.4, cogY), cogZ),
      ]),
    );
    const plumbMat = track(new THREE.LineBasicMaterial({ color: cogColor }));
    root.add(new THREE.Line(plumbGeo, plumbMat));
  }

  // 9. Cargo Items (Composite Group per item: Main body + Edge lines + Optional pallet skid / non-stackable X mark)
  const cargoMeshes: THREE.Mesh[] = [];
  const cargoGroups = new Map<number, THREE.Group>();
  const unitBoxGeo = track(new THREE.BoxGeometry(1, 1, 1));
  const unitEdgesGeo = track(new THREE.EdgesGeometry(unitBoxGeo));
  const edgeMat = track(
    new THREE.LineBasicMaterial({
      color: 0x0f172a,
      transparent: true,
      opacity: 0.35,
    }),
  );
  const palletWoodMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xc29b61,
      roughness: 0.88,
      metalness: 0.02,
    }),
  );
  const nonStackBandMat = track(
    new THREE.MeshBasicMaterial({
      color: 0xfef3c7,
      transparent: true,
      opacity: 0.82,
    }),
  );

  // Material cache by color string
  const matCache = new Map<string, THREE.MeshStandardMaterial>();
  const getBoxMat = (hex: string) => {
    let m = matCache.get(hex);
    if (!m) {
      m = track(
        new THREE.MeshStandardMaterial({
          color: new THREE.Color(hex),
          roughness: 0.64,
          metalness: 0.08,
        }),
      );
      matCache.set(hex, m);
    }
    return m;
  };

  for (const item of placedItems) {
    const sx = item.dx * CM_TO_M;
    const sy = item.dy * CM_TO_M;
    const sz = item.dz * CM_TO_M;
    const cx = offsetX + (item.x + item.dx / 2) * CM_TO_M;
    const cy = (item.y + item.dy / 2) * CM_TO_M;
    const cz = offsetZ + (item.z + item.dz / 2) * CM_TO_M;

    const itemGroup = new THREE.Group();
    itemGroup.position.set(cx, cy, cz);

    const hasPallet = item.packagingType === 'PALLET' && sy > 0.25;
    const palletH = hasPallet ? 0.11 : 0;
    const bodyH = Math.max(0.05, sy - palletH);

    // Main cargo box (clone mat per-item only if highlighted? Wait: use shared mat by default and swap on highlight!)
    const baseMat = getBoxMat(item.color);
    const bodyMesh = new THREE.Mesh(unitBoxGeo, baseMat);
    bodyMesh.scale.set(sx - 0.008, bodyH - 0.006, sz - 0.008);
    bodyMesh.position.set(0, palletH / 2, 0);
    bodyMesh.castShadow = true;
    bodyMesh.receiveShadow = true;
    bodyMesh.userData = {
      placedItem: item,
      baseColor: item.color,
    };
    itemGroup.add(bodyMesh);
    cargoMeshes.push(bodyMesh);

    // Crisp outer edges
    const edges = new THREE.LineSegments(unitEdgesGeo, edgeMat);
    edges.scale.set(sx - 0.006, bodyH - 0.004, sz - 0.006);
    edges.position.set(0, palletH / 2, 0);
    itemGroup.add(edges);

    // Pallet wooden runner base
    if (hasPallet) {
      const skid = new THREE.Mesh(unitBoxGeo, palletWoodMat);
      skid.scale.set(sx - 0.01, palletH, sz - 0.01);
      skid.position.set(0, -sy / 2 + palletH / 2, 0);
      itemGroup.add(skid);
    }

    // Non-stackable top warning band
    if (item.stackingMode === 'NON_STACKABLE') {
      const band = new THREE.Mesh(unitBoxGeo, nonStackBandMat);
      band.scale.set(sx * 0.72, 0.012, sz * 0.16);
      band.position.set(0, sy / 2 + 0.002, 0);
      itemGroup.add(band);
    }

    root.add(itemGroup);
    cargoGroups.set(item.loadingStep, itemGroup);
  }

  return {
    root,
    cargoMeshes,
    cargoGroups,
    dispose: () => {
      for (const d of disposables) d.dispose();
    },
  };
}
