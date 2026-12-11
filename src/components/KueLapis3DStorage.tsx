import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import {
  ArrowUpRight,
  Box,
  Layers,
  Pause,
  Play,
  RotateCcw,
} from 'lucide-react';
import { formatBytes } from '../lib/fileGenerators';
import type { BucketRecord, FileRecord, FolderRecord } from '../types/storage';

interface KueLapis3DStorageProps {
  buckets: BucketRecord[];
  folders: FolderRecord[];
  files: FileRecord[];
  onOpenBucket: (bucketId: string) => void;
}

interface LayerTelemetry {
  bucket: BucketRecord;
  index: number;
  colorHex: string;
  usedBytes: number;
  quotaBytes: number;
  usageRatio: number;
  fileCount: number;
  folderCount: number;
}

interface LayerVisualHandle {
  bucketId: string;
  group: THREE.Group;
  cakeMesh: THREE.Mesh;
  cakeMat: THREE.MeshPhysicalMaterial;
  fillMat: THREE.MeshStandardMaterial;
  baseY: number;
  explodedY: number;
  height: number;
}

const KUE_LAPIS_PALETTE = [
  '#1D7A56', // Pandan Emerald
  '#C84B68', // Kue Lapis Rose
  '#D4891C', // Butter Gold
  '#6B3B22', // Dark Cocoa
  '#2C8F69', // Deep Pandan
];

function detectSoftwareWebGL(): boolean {
  if (typeof document === 'undefined') return false;
  try {
    const probeCanvas = document.createElement('canvas');
    const gl =
      (probeCanvas.getContext('webgl2') as WebGL2RenderingContext | null) ||
      (probeCanvas.getContext('webgl') as WebGLRenderingContext | null);
    if (!gl) return true;
    const dbg = gl.getExtension('WEBGL_debug_renderer_info');
    const renderer = dbg
      ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || '')
      : String(gl.getParameter(gl.RENDERER) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(renderer);
  } catch {
    return true;
  }
}

function createKueLapisTexture(
  baseHex: string,
  anisotropy: number
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = baseHex;
    ctx.fillRect(0, 0, 256, 256);

    // Subtle steamed kue lapis horizontal bands + organic micro-grain
    for (let y = 0; y < 256; y += 6) {
      ctx.fillStyle = y % 12 === 0 ? 'rgba(255, 255, 255, 0.045)' : 'rgba(24, 12, 8, 0.045)';
      ctx.fillRect(0, y, 256, 3);
    }
    for (let i = 0; i < 1400; i += 1) {
      const x = (i * 73) % 256;
      const y = (i * 137) % 256;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255, 248, 236, 0.06)' : 'rgba(32, 16, 10, 0.06)';
      ctx.fillRect(x, y, 2, 2);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = Math.min(8, Math.max(1, anisotropy));
  tex.needsUpdate = true;
  return tex;
}

function createShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(128, 128, 20, 128, 128, 124);
    grad.addColorStop(0, 'rgba(42, 24, 16, 0.30)');
    grad.addColorStop(0.55, 'rgba(42, 24, 16, 0.12)');
    grad.addColorStop(1, 'rgba(42, 24, 16, 0.0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 256);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createRoundedSquareShape(width: number, depth: number, radius: number): THREE.Shape {
  const shape = new THREE.Shape();
  const hw = width / 2;
  const hd = depth / 2;
  const r = Math.min(radius, hw * 0.4, hd * 0.4);
  shape.moveTo(-hw + r, -hd);
  shape.lineTo(hw - r, -hd);
  shape.quadraticCurveTo(hw, -hd, hw, -hd + r);
  shape.lineTo(hw, hd - r);
  shape.quadraticCurveTo(hw, hd, hw - r, hd);
  shape.lineTo(-hw + r, hd);
  shape.quadraticCurveTo(-hw, hd, -hw, hd - r);
  shape.lineTo(-hw, -hd + r);
  shape.quadraticCurveTo(-hw, -hd, -hw + r, -hd);
  return shape;
}

function disposeObjectTree(root: THREE.Object3D): void {
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.geometry) {
      mesh.geometry.dispose();
    }
    const mat = mesh.material;
    if (Array.isArray(mat)) {
      mat.forEach((m) => {
        const std = m as THREE.MeshStandardMaterial;
        std.map?.dispose();
        m.dispose();
      });
    } else if (mat) {
      const std = mat as THREE.MeshStandardMaterial;
      std.map?.dispose();
      mat.dispose();
    }
  });
}

export function KueLapis3DStorage({
  buckets,
  folders,
  files,
  onOpenBucket,
}: KueLapis3DStorageProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [isExploded, setIsExploded] = useState(false);
  const [autoRotate, setAutoRotate] = useState(() => !detectSoftwareWebGL());
  const [selectedBucketId, setSelectedBucketId] = useState<string | null>(
    buckets[0]?.id ?? null
  );
  const [hoveredBucketId, setHoveredBucketId] = useState<string | null>(null);
  const [webglUnavailable, setWebglUnavailable] = useState(false);

  const layersData: LayerTelemetry[] = useMemo(() => {
    return buckets.map((bucket, idx) => {
      const bFiles = files.filter((f) => f.bucketId === bucket.id);
      const bFolders = folders.filter((f) => f.bucketId === bucket.id);
      const usedBytes = bFiles.reduce((sum, f) => sum + f.sizeBytes, 0);
      const quotaBytes = Math.max(1, bucket.quotaBytes);
      return {
        bucket,
        index: idx,
        colorHex: KUE_LAPIS_PALETTE[idx % KUE_LAPIS_PALETTE.length],
        usedBytes,
        quotaBytes,
        usageRatio: Math.min(1, usedBytes / quotaBytes),
        fileCount: bFiles.length,
        folderCount: bFolders.length,
      };
    });
  }, [buckets, folders, files]);

  const totalUsedBytes = useMemo(
    () => layersData.reduce((s, l) => s + l.usedBytes, 0),
    [layersData]
  );
  const totalQuotaBytes = useMemo(
    () => Math.max(1, layersData.reduce((s, l) => s + l.quotaBytes, 0)),
    [layersData]
  );
  const totalUsagePercent = Math.min(
    100,
    Math.round((totalUsedBytes / totalQuotaBytes) * 1000) / 10
  );

  // Keep selectedBucketId valid when buckets change
  useEffect(() => {
    if (layersData.length === 0) {
      setSelectedBucketId(null);
      return;
    }
    if (!selectedBucketId || !layersData.some((l) => l.bucket.id === selectedBucketId)) {
      setSelectedBucketId(layersData[0].bucket.id);
    }
  }, [layersData, selectedBucketId]);

  const activeLayer = useMemo(() => {
    const targetId = hoveredBucketId || selectedBucketId || layersData[0]?.bucket.id;
    return layersData.find((l) => l.bucket.id === targetId) || layersData[0] || null;
  }, [layersData, hoveredBucketId, selectedBucketId]);

  // Refs bridging React state into the persistent Three.js loop
  const isExplodedRef = useRef(isExploded);
  const autoRotateRef = useRef(autoRotate);
  const selectedIdRef = useRef(selectedBucketId);
  const hoveredIdRef = useRef(hoveredBucketId);
  const layersDataRef = useRef(layersData);
  const totalRatioRef = useRef(Math.min(1, totalUsedBytes / totalQuotaBytes));
  const rebuildCakeRef = useRef<(() => void) | null>(null);
  const resetCameraRef = useRef<(() => void) | null>(null);
  const wakeRenderRef = useRef<(() => void) | null>(null);

  isExplodedRef.current = isExploded;
  autoRotateRef.current = autoRotate;
  selectedIdRef.current = selectedBucketId;
  hoveredIdRef.current = hoveredBucketId;
  layersDataRef.current = layersData;
  totalRatioRef.current = Math.min(1, totalUsedBytes / totalQuotaBytes);

  // Mount Three.js scene once
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareWebGL();
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        alpha: true,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglUnavailable(true);
      return;
    }

    const width = Math.max(220, container.clientWidth);
    const height = Math.max(280, container.clientHeight);
    renderer.setPixelRatio(
      isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2)
    );
    renderer.setSize(width, height);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.06;
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const pmrem = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envTarget = pmrem.fromScene(roomEnv, 0.04);
    scene.environment = envTarget.texture;
    scene.environmentIntensity = 0.52;

    const camera = new THREE.PerspectiveCamera(37, width / height, 0.1, 40);
    const defaultCamPos = new THREE.Vector3(3.65, 2.75, 4.15);
    const defaultTarget = new THREE.Vector3(0, 0.62, 0);
    camera.position.copy(defaultCamPos);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.copy(defaultTarget);
    controls.enablePan = false;
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.06;
    controls.minDistance = 3.2;
    controls.maxDistance = 8.4;
    controls.minPolarAngle = 0.35;
    controls.maxPolarAngle = Math.PI / 2 - 0.08;
    controls.autoRotateSpeed = 0.9;
    controls.update();

    // 3-Point Warm Culinary Studio Lighting
    const hemiLight = new THREE.HemisphereLight('#FFF8EE', '#8D6A52', 0.75);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight('#FFF6E8', 2.05);
    keyLight.position.set(4.5, 6.8, 4.2);
    if (!isSoftwareGl) {
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.set(1024, 1024);
      keyLight.shadow.bias = -0.0004;
      keyLight.shadow.camera.near = 1;
      keyLight.shadow.camera.far = 16;
      const d = 3.2;
      keyLight.shadow.camera.left = -d;
      keyLight.shadow.camera.right = d;
      keyLight.shadow.camera.top = d;
      keyLight.shadow.camera.bottom = -d;
    }
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight('#FFE4C4', 0.95);
    rimLight.position.set(-4.2, 3.2, -3.5);
    scene.add(rimLight);

    // Master showcase group (platter + gauge ring + Kue Lapis stack)
    const stageGroup = new THREE.Group();
    scene.add(stageGroup);

    // Contact shadow plane
    const shadowTex = createShadowTexture();
    const shadowPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(5.2, 5.2),
      new THREE.MeshBasicMaterial({
        map: shadowTex,
        transparent: true,
        depthWrite: false,
      })
    );
    shadowPlane.rotation.x = -Math.PI / 2;
    shadowPlane.position.y = -0.14;
    stageGroup.add(shadowPlane);

    // Ceramic serving platter via LatheGeometry
    const platterPoints = [
      new THREE.Vector2(0.0, -0.12),
      new THREE.Vector2(1.75, -0.12),
      new THREE.Vector2(1.96, -0.05),
      new THREE.Vector2(2.02, 0.02),
      new THREE.Vector2(1.92, 0.045),
      new THREE.Vector2(1.66, 0.0),
      new THREE.Vector2(0.0, 0.0),
    ];
    const platterGeo = new THREE.LatheGeometry(platterPoints, isSoftwareGl ? 36 : 56);
    const platterMat = new THREE.MeshPhysicalMaterial({
      color: '#FBF6EE',
      roughness: 0.24,
      metalness: 0.02,
      clearcoat: 0.65,
      clearcoatRoughness: 0.18,
    });
    const platterMesh = new THREE.Mesh(platterGeo, platterMat);
    platterMesh.receiveShadow = !isSoftwareGl;
    stageGroup.add(platterMesh);

    // Dark cocoa platter accent band
    const cocoaRimMesh = new THREE.Mesh(
      new THREE.TorusGeometry(1.97, 0.022, 12, isSoftwareGl ? 36 : 56),
      new THREE.MeshStandardMaterial({
        color: '#4A2B1D',
        roughness: 0.45,
        metalness: 0.12,
      })
    );
    cocoaRimMesh.rotation.x = Math.PI / 2;
    cocoaRimMesh.position.y = -0.025;
    stageGroup.add(cocoaRimMesh);

    // Storage Quota Ring Track & Active Arc on Platter Rim
    const trackRing = new THREE.Mesh(
      new THREE.RingGeometry(1.70, 1.79, isSoftwareGl ? 36 : 64),
      new THREE.MeshStandardMaterial({
        color: '#E5D3BE',
        roughness: 0.6,
        side: THREE.DoubleSide,
      })
    );
    trackRing.rotation.x = -Math.PI / 2;
    trackRing.position.y = 0.008;
    stageGroup.add(trackRing);

    const gaugeGroup = new THREE.Group();
    gaugeGroup.position.y = 0.011;
    stageGroup.add(gaugeGroup);

    const cakeStackGroup = new THREE.Group();
    stageGroup.add(cakeStackGroup);

    const layerHandles: LayerVisualHandle[] = [];
    const clickableMeshes: THREE.Mesh[] = [];
    const maxAnisotropy = renderer.capabilities.getMaxAnisotropy();

    const rebuildCakeAndGauge = () => {
      // Clear previous gauge arc
      while (gaugeGroup.children.length > 0) {
        const child = gaugeGroup.children[0];
        gaugeGroup.remove(child);
        disposeObjectTree(child);
      }

      const ratio = Math.max(0.03, Math.min(1, totalRatioRef.current));
      const arcMesh = new THREE.Mesh(
        new THREE.RingGeometry(
          1.70,
          1.79,
          isSoftwareGl ? 32 : 56,
          1,
          Math.PI / 2,
          Math.PI * 2 * ratio
        ),
        new THREE.MeshStandardMaterial({
          color: ratio > 0.85 ? '#C84B68' : ratio > 0.6 ? '#D4891C' : '#1D7A56',
          roughness: 0.35,
          metalness: 0.08,
          side: THREE.DoubleSide,
        })
      );
      arcMesh.rotation.x = -Math.PI / 2;
      gaugeGroup.add(arcMesh);

      // Clear previous Kue Lapis layers
      layerHandles.length = 0;
      clickableMeshes.length = 0;
      while (cakeStackGroup.children.length > 0) {
        const child = cakeStackGroup.children[0];
        cakeStackGroup.remove(child);
        disposeObjectTree(child);
      }

      const currentLayers = layersDataRef.current;
      if (currentLayers.length === 0) return;

      const sliceWidth = 2.08;
      const sliceDepth = 2.08;
      const santanThickness = 0.036;
      let cursorY = 0.015;
      let explodedCursorY = 0.05;

      currentLayers.forEach((layer, idx) => {
        // Height subtly scales with data footprint while keeping every layer readable
        const dataBoost = Math.min(0.16, Math.sqrt(Math.max(0, layer.usageRatio)) * 0.22);
        const layerHeight = 0.23 + dataBoost;

        const layerGroup = new THREE.Group();
        layerGroup.position.y = cursorY;

        // Slight alternating bevel footprint tapering very softly for artisan craft
        const taper = 1 - idx * 0.012;
        const w = sliceWidth * taper;
        const d = sliceDepth * taper;
        const shape = createRoundedSquareShape(w, d, 0.14);

        const extrudeGeo = new THREE.ExtrudeGeometry(shape, {
          depth: layerHeight,
          bevelEnabled: true,
          bevelThickness: 0.022,
          bevelSize: 0.022,
          bevelSegments: isSoftwareGl ? 2 : 3,
          curveSegments: isSoftwareGl ? 6 : 10,
        });
        // Rotate so extrusion goes upward (+Y)
        extrudeGeo.rotateX(-Math.PI / 2);

        const tex = createKueLapisTexture(layer.colorHex, maxAnisotropy);
        const cakeMat = new THREE.MeshPhysicalMaterial({
          map: tex,
          color: '#FFFFFF',
          roughness: 0.42,
          metalness: 0.02,
          clearcoat: 0.28,
          clearcoatRoughness: 0.35,
        });

        const cakeMesh = new THREE.Mesh(extrudeGeo, cakeMat);
        cakeMesh.position.y = 0.022;
        cakeMesh.castShadow = !isSoftwareGl;
        cakeMesh.receiveShadow = !isSoftwareGl;
        cakeMesh.userData.bucketId = layer.bucket.id;
        layerGroup.add(cakeMesh);
        clickableMeshes.push(cakeMesh);

        // Santan Cream glaze seam sitting on top of each Kue Lapis stratum
        const santanShape = createRoundedSquareShape(w * 0.99, d * 0.99, 0.13);
        const santanGeo = new THREE.ExtrudeGeometry(santanShape, {
          depth: santanThickness,
          bevelEnabled: true,
          bevelThickness: 0.008,
          bevelSize: 0.008,
          bevelSegments: 2,
          curveSegments: isSoftwareGl ? 6 : 10,
        });
        santanGeo.rotateX(-Math.PI / 2);
        const santanMat = new THREE.MeshPhysicalMaterial({
          color: '#FBF3E4',
          roughness: 0.3,
          clearcoat: 0.45,
          clearcoatRoughness: 0.22,
        });
        const santanMesh = new THREE.Mesh(santanGeo, santanMat);
        santanMesh.position.y = layerHeight + 0.032;
        santanMesh.castShadow = !isSoftwareGl;
        santanMesh.receiveShadow = !isSoftwareGl;
        santanMesh.userData.bucketId = layer.bucket.id;
        layerGroup.add(santanMesh);
        clickableMeshes.push(santanMesh);

        // Front Storage Meter Groove + Active Fill Bar embedded on cake face (+Z)
        const barWidth = w * 0.72;
        const barY = layerHeight * 0.5 + 0.02;
        const barZ = d / 2 + 0.025;

        const grooveMesh = new THREE.Mesh(
          new THREE.BoxGeometry(barWidth, 0.048, 0.02),
          new THREE.MeshStandardMaterial({
            color: '#2A1810',
            roughness: 0.7,
          })
        );
        grooveMesh.position.set(0, barY, barZ);
        layerGroup.add(grooveMesh);

        const fillRatio = Math.max(0.06, Math.min(1, layer.usageRatio));
        const fillW = barWidth * fillRatio;
        const fillMat = new THREE.MeshStandardMaterial({
          color: '#FFF6E8',
          emissive: new THREE.Color('#F3CFA0'),
          emissiveIntensity: 0.25,
          roughness: 0.28,
        });
        const fillMesh = new THREE.Mesh(
          new THREE.BoxGeometry(fillW, 0.032, 0.026),
          fillMat
        );
        fillMesh.position.set(-(barWidth - fillW) / 2, barY, barZ + 0.004);
        layerGroup.add(fillMesh);

        // Subtle miniature data-node cubes along right side edge representing files
        const badgeCount = Math.min(5, Math.max(1, Math.ceil(layer.fileCount / 2)));
        for (let b = 0; b < badgeCount; b += 1) {
          const cube = new THREE.Mesh(
            new THREE.BoxGeometry(0.055, 0.055, 0.055),
            new THREE.MeshStandardMaterial({
              color: b < Math.ceil(badgeCount * fillRatio) ? '#FBF6EE' : '#3C2418',
              roughness: 0.35,
            })
          );
          cube.position.set(
            w / 2 + 0.026,
            barY,
            -0.38 + b * 0.19
          );
          layerGroup.add(cube);
        }

        cakeStackGroup.add(layerGroup);
        layerHandles.push({
          bucketId: layer.bucket.id,
          group: layerGroup,
          cakeMesh,
          cakeMat,
          fillMat,
          baseY: cursorY,
          explodedY: explodedCursorY,
          height: layerHeight,
        });

        const step = layerHeight + santanThickness + 0.032;
        cursorY += step;
        explodedCursorY += step + 0.19;
      });

      // Center orbit target nicely at stack midpoint
      const midY = Math.max(0.5, cursorY * 0.5);
      defaultTarget.set(0, midY, 0);
      controls.target.set(0, midY, 0);
      controls.update();
    };

    rebuildCakeRef.current = rebuildCakeAndGauge;
    rebuildCakeAndGauge();

    resetCameraRef.current = () => {
      camera.position.copy(defaultCamPos);
      controls.target.copy(defaultTarget);
      controls.update();
      wakeRenderRef.current?.();
    };

    // Raycasting for layer selection & hover
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let pointerDownPos = { x: 0, y: 0 };
    let lastMoveCheck = 0;

    const pickLayerAt = (clientX: number, clientY: number): string | null => {
      const rect = renderer.domElement.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return null;
      pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(clickableMeshes, false);
      if (hits.length > 0) {
        return (hits[0].object.userData.bucketId as string) || null;
      }
      return null;
    };

    const handlePointerDown = (e: PointerEvent) => {
      pointerDownPos = { x: e.clientX, y: e.clientY };
    };

    const handlePointerUp = (e: PointerEvent) => {
      const dist = Math.hypot(e.clientX - pointerDownPos.x, e.clientY - pointerDownPos.y);
      if (dist > 6) return;
      const picked = pickLayerAt(e.clientX, e.clientY);
      if (picked) {
        setSelectedBucketId(picked);
        wakeRenderRef.current?.();
      }
    };

    const handlePointerMove = (e: PointerEvent) => {
      const now = performance.now();
      if (now - lastMoveCheck < 45) return;
      lastMoveCheck = now;
      const picked = pickLayerAt(e.clientX, e.clientY);
      renderer.domElement.style.cursor = picked ? 'pointer' : 'grab';
      if (picked !== hoveredIdRef.current) {
        setHoveredBucketId(picked);
        wakeRenderRef.current?.();
      }
    };

    const handlePointerLeave = () => {
      renderer.domElement.style.cursor = 'grab';
      if (hoveredIdRef.current !== null) {
        setHoveredBucketId(null);
        wakeRenderRef.current?.();
      }
    };

    renderer.domElement.style.cursor = 'grab';
    renderer.domElement.addEventListener('pointerdown', handlePointerDown);
    renderer.domElement.addEventListener('pointerup', handlePointerUp);
    renderer.domElement.addEventListener('pointermove', handlePointerMove);
    renderer.domElement.addEventListener('pointerleave', handlePointerLeave);

    // WebGL context recovery
    let contextLost = false;
    const handleContextLost = (e: Event) => {
      e.preventDefault();
      contextLost = true;
    };
    const handleContextRestored = () => {
      contextLost = false;
      rebuildCakeAndGauge();
      wakeRenderRef.current?.();
    };
    renderer.domElement.addEventListener('webglcontextlost', handleContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', handleContextRestored);

    // ResizeObserver
    const ro = new ResizeObserver(() => {
      const w = Math.max(220, container.clientWidth);
      const h = Math.max(280, container.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      wakeRenderRef.current?.();
    });
    ro.observe(container);

    // Paced render loop (supports both GPU smooth RAF and Software-WebGL fenceSync pacing)
    let disposed = false;
    let rafId = 0;
    let lastTime = performance.now();
    let activeMotionFrames = 24;

    const afterDraw = (cb: () => void) => {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync ? gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0) : null;
      if (!sync) {
        requestAnimationFrame(cb);
        return;
      }
      gl.flush();
      const poll = () => {
        if (disposed) {
          gl.deleteSync(sync);
          return;
        }
        const status = gl.clientWaitSync(sync, 0, 0);
        if (status === gl.TIMEOUT_EXPIRED) {
          setTimeout(poll, 4);
        } else {
          gl.deleteSync(sync);
          requestAnimationFrame(cb);
        }
      };
      poll();
    };

    const stepFrame = () => {
      if (disposed || contextLost) return;
      const now = performance.now();
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;

      controls.autoRotate = !isSoftwareGl && autoRotateRef.current;
      controls.update();

      let isTransitioning = false;
      const exploded = isExplodedRef.current;
      const selectedId = selectedIdRef.current;
      const hoveredId = hoveredIdRef.current;

      for (const h of layerHandles) {
        const isHighlighted = h.bucketId === hoveredId || h.bucketId === selectedId;
        const targetY = (exploded ? h.explodedY : h.baseY) + (isHighlighted ? 0.045 : 0);
        const targetZ = isHighlighted ? (h.bucketId === selectedId ? 0.24 : 0.12) : 0;

        const nextY = THREE.MathUtils.damp(h.group.position.y, targetY, 8.5, dt);
        const nextZ = THREE.MathUtils.damp(h.group.position.z, targetZ, 9.5, dt);

        if (
          Math.abs(nextY - targetY) > 0.001 ||
          Math.abs(nextZ - targetZ) > 0.001
        ) {
          isTransitioning = true;
        }

        h.group.position.y = nextY;
        h.group.position.z = nextZ;

        const targetEmissive = h.bucketId === selectedId ? 0.14 : h.bucketId === hoveredId ? 0.08 : 0.0;
        h.cakeMat.emissive.set(h.cakeMat.color).multiplyScalar(0.35);
        h.cakeMat.emissiveIntensity = THREE.MathUtils.damp(
          h.cakeMat.emissiveIntensity,
          targetEmissive,
          10,
          dt
        );
        h.fillMat.emissiveIntensity = isHighlighted ? 0.55 : 0.22;
      }

      renderer.render(scene, camera);

      if (isSoftwareGl) {
        if (isTransitioning || activeMotionFrames > 0) {
          activeMotionFrames = Math.max(0, activeMotionFrames - 1);
          afterDraw(stepFrame);
        }
      } else {
        rafId = requestAnimationFrame(stepFrame);
      }
    };

    const wakeLoop = () => {
      activeMotionFrames = 30;
      if (isSoftwareGl) {
        afterDraw(stepFrame);
      }
    };
    wakeRenderRef.current = wakeLoop;

    const handleControlsChange = () => {
      if (isSoftwareGl) {
        wakeLoop();
      }
    };
    controls.addEventListener('change', handleControlsChange);

    if (isSoftwareGl) {
      afterDraw(stepFrame);
    } else {
      rafId = requestAnimationFrame(stepFrame);
    }

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      ro.disconnect();
      controls.removeEventListener('change', handleControlsChange);
      renderer.domElement.removeEventListener('pointerdown', handlePointerDown);
      renderer.domElement.removeEventListener('pointerup', handlePointerUp);
      renderer.domElement.removeEventListener('pointermove', handlePointerMove);
      renderer.domElement.removeEventListener('pointerleave', handlePointerLeave);
      renderer.domElement.removeEventListener('webglcontextlost', handleContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', handleContextRestored);

      controls.dispose();
      disposeObjectTree(stageGroup);
      envTarget.dispose();
      roomEnv.dispose();
      pmrem.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  // Sync bucket/file updates cleanly without recreating the WebGLRenderer
  useEffect(() => {
    rebuildCakeRef.current?.();
    wakeRenderRef.current?.();
  }, [layersData, totalUsedBytes, totalQuotaBytes]);

  useEffect(() => {
    wakeRenderRef.current?.();
  }, [isExploded, autoRotate, selectedBucketId]);

  const renderInspectorBody = () => {
    if (!activeLayer) return null;
    return (
      <>
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span
                className="w-2.5 h-2.5 rounded-sm shrink-0"
                style={{ backgroundColor: activeLayer.colorHex }}
                aria-hidden="true"
              />
              <span className="text-[11px] font-medium text-[#8B6D59]">
                Lapisan {activeLayer.index + 1} dari {layersData.length}
              </span>
            </div>
            <p className="font-mono-tabular text-sm font-bold text-[#2A1810] truncate mt-1">
              {activeLayer.bucket.name}
            </p>
          </div>
          <button
            type="button"
            onClick={() => onOpenBucket(activeLayer.bucket.id)}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-white bg-[#1D7A56] hover:bg-[#166244] rounded-lg transition-colors shrink-0"
          >
            <span>Buka</span>
            <ArrowUpRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="mt-3 pt-3 border-t border-[#EFE3D3] grid grid-cols-3 gap-2 text-xs">
          <div>
            <p className="text-[#8B6D59]">Folder</p>
            <p className="font-mono-tabular font-semibold text-[#2A1810] mt-0.5">
              {activeLayer.folderCount}
            </p>
          </div>
          <div>
            <p className="text-[#8B6D59]">File</p>
            <p className="font-mono-tabular font-semibold text-[#2A1810] mt-0.5">
              {activeLayer.fileCount}
            </p>
          </div>
          <div>
            <p className="text-[#8B6D59]">Terpakai</p>
            <p className="font-mono-tabular font-semibold text-[#2A1810] mt-0.5">
              {formatBytes(activeLayer.usedBytes)}
            </p>
          </div>
        </div>

        <div className="mt-3">
          <div className="h-1.5 w-full bg-[#EFE3D3] rounded-full overflow-hidden">
            <div
              className="h-full rounded-full transition-all duration-300"
              style={{
                width: `${Math.max(4, Math.round(activeLayer.usageRatio * 1000) / 10)}%`,
                backgroundColor: activeLayer.colorHex,
              }}
            />
          </div>
        </div>
      </>
    );
  };

  return (
    <section
      aria-label="Visualisasi 3D Kue Lapis Storage"
      className="bg-white border border-[#E4D3BE] rounded-2xl overflow-hidden shadow-[0_8px_28px_-14px_rgba(42,24,16,0.12)]"
    >
      {/* Top Showcase Header */}
      <div className="px-4 sm:px-6 py-4 border-b border-[#EFE3D3] flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 bg-[#FFFDF9]">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <Box className="w-4 h-4 text-[#C84B68] shrink-0" />
            <h2 className="font-display text-base sm:text-lg font-bold text-[#2A1810]">
              3D Kue Lapis Storage
            </h2>
          </div>
          <p className="text-xs text-[#6E5240] mt-0.5">
            Setiap lapisan kue merepresentasikan bucket penyimpanan aktif · Klik atau seret model 3D untuk inspeksi
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-mono-tabular text-[#4D3426] shrink-0">
          <span>
            Terpakai <strong className="text-[#2A1810]">{formatBytes(totalUsedBytes)}</strong>
          </span>
          <span className="text-[#D4BEA6]" aria-hidden="true">·</span>
          <span>
            Kapasitas <strong className="text-[#2A1810]">{formatBytes(totalQuotaBytes)}</strong>
          </span>
          <span className="text-[#D4BEA6]" aria-hidden="true">·</span>
          <span className="font-semibold text-[#1D7A56]">{totalUsagePercent}%</span>
        </div>
      </div>

      {/* Interactive 3D Stage */}
      <div className="relative h-[280px] sm:h-[360px] lg:h-[430px] w-full overflow-hidden bg-gradient-to-b from-[#FAF3E8] via-[#F7ECDC] to-[#EFE0CB] select-none">
        {webglUnavailable ? (
          /* Graceful 2D Kue Lapis fallback if WebGL is disabled in browser */
          <div className="h-full w-full flex flex-col items-center justify-center p-4 sm:p-6 gap-2.5 overflow-y-auto">
            {layersData.map((layer) => (
              <button
                key={layer.bucket.id}
                type="button"
                onClick={() => setSelectedBucketId(layer.bucket.id)}
                className="w-full max-w-md px-4 py-2.5 rounded-xl text-white flex items-center justify-between gap-2 transition-transform hover:scale-[1.01]"
                style={{ backgroundColor: layer.colorHex }}
              >
                <span className="font-mono-tabular text-xs sm:text-sm font-semibold truncate">
                  {layer.bucket.name}
                </span>
                <span className="font-mono-tabular text-xs opacity-90 whitespace-nowrap shrink-0">
                  {layer.fileCount} file · {formatBytes(layer.usedBytes)}
                </span>
              </button>
            ))}
          </div>
        ) : (
          <div ref={mountRef} className="w-full h-full" />
        )}

        {/* Desktop Floating Active Layer Inspector Card */}
        {activeLayer && (
          <div className="hidden lg:block absolute top-4 right-4 z-10 w-72 bg-[#FFFDF9] border border-[#E4D3BE] rounded-xl p-4 shadow-[0_10px_25px_-10px_rgba(42,24,16,0.2)]">
            {renderInspectorBody()}
          </div>
        )}

        {/* Desktop Floating Bottom Dock Controls */}
        <div className="hidden lg:flex absolute bottom-4 left-4 right-4 z-10 flex-wrap items-center justify-between gap-2 pointer-events-none">
          <div className="flex flex-wrap items-center gap-1.5 bg-[#FFFDF9] border border-[#E4D3BE] rounded-xl p-1.5 shadow-sm pointer-events-auto max-w-full">
            {layersData.map((layer) => {
              const isSelected = activeLayer?.bucket.id === layer.bucket.id;
              return (
                <button
                  key={layer.bucket.id}
                  type="button"
                  onClick={() => setSelectedBucketId(layer.bucket.id)}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
                    isSelected
                      ? 'bg-[#24140D] text-[#FBF6EE]'
                      : 'text-[#4D3426] hover:bg-[#F5ECE0]'
                  }`}
                >
                  <span
                    className="w-2 h-2 rounded-xs shrink-0"
                    style={{ backgroundColor: layer.colorHex }}
                    aria-hidden="true"
                  />
                  <span className="font-mono-tabular">{layer.bucket.name}</span>
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-1.5 bg-[#FFFDF9] border border-[#E4D3BE] rounded-xl p-1.5 shadow-sm pointer-events-auto">
            <button
              type="button"
              onClick={() => setIsExploded((prev) => !prev)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg transition-colors ${
                isExploded
                  ? 'bg-[#C84B68] text-white'
                  : 'text-[#4D3426] hover:bg-[#F5ECE0]'
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              <span>{isExploded ? 'Satukan Lapisan' : 'Pisahkan Lapisan'}</span>
            </button>

            <button
              type="button"
              onClick={() => setAutoRotate((prev) => !prev)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg transition-colors ${
                autoRotate
                  ? 'bg-[#1D7A56] text-white'
                  : 'text-[#4D3426] hover:bg-[#F5ECE0]'
              }`}
              title={autoRotate ? 'Hentikan putaran otomatis' : 'Putar model otomatis'}
            >
              {autoRotate ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
              <span>{autoRotate ? 'Jeda Putar' : 'Putar Otomatis'}</span>
            </button>

            <button
              type="button"
              onClick={() => resetCameraRef.current?.()}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-[#4D3426] hover:bg-[#F5ECE0] rounded-lg transition-colors"
              title="Reset sudut kamera"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset</span>
            </button>
          </div>
        </div>
      </div>

      {/* Mobile & Tablet Dock + Layer Inspector (never covers 3D canvas or overflows width) */}
      <div className="lg:hidden border-t border-[#EFE3D3] bg-[#FAF4EB] p-3.5 sm:p-4 space-y-3">
        {activeLayer && (
          <div className="bg-[#FFFDF9] border border-[#E4D3BE] rounded-xl p-3.5">
            {renderInspectorBody()}
          </div>
        )}

        <div className="flex flex-wrap items-center gap-1.5">
          {layersData.map((layer) => {
            const isSelected = activeLayer?.bucket.id === layer.bucket.id;
            return (
              <button
                key={layer.bucket.id}
                type="button"
                onClick={() => setSelectedBucketId(layer.bucket.id)}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg border transition-colors ${
                  isSelected
                    ? 'bg-[#24140D] text-[#FBF6EE] border-[#24140D]'
                    : 'bg-white text-[#4D3426] border-[#E4D3BE] hover:bg-[#F5ECE0]'
                }`}
              >
                <span
                  className="w-2 h-2 rounded-xs shrink-0"
                  style={{ backgroundColor: layer.colorHex }}
                  aria-hidden="true"
                />
                <span className="font-mono-tabular">{layer.bucket.name}</span>
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setIsExploded((prev) => !prev)}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors ${
              isExploded
                ? 'bg-[#C84B68] text-white border-[#C84B68]'
                : 'bg-white text-[#4D3426] border-[#E4D3BE] hover:bg-[#F5ECE0]'
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            <span>{isExploded ? 'Satukan Lapisan' : 'Pisahkan Lapisan'}</span>
          </button>

          <button
            type="button"
            onClick={() => setAutoRotate((prev) => !prev)}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors ${
              autoRotate
                ? 'bg-[#1D7A56] text-white border-[#1D7A56]'
                : 'bg-white text-[#4D3426] border-[#E4D3BE] hover:bg-[#F5ECE0]'
            }`}
          >
            {autoRotate ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
            <span>{autoRotate ? 'Jeda Putar' : 'Putar'}</span>
          </button>

          <button
            type="button"
            onClick={() => resetCameraRef.current?.()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-white text-[#4D3426] border border-[#E4D3BE] hover:bg-[#F5ECE0] rounded-lg transition-colors"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset</span>
          </button>
        </div>
      </div>
    </section>
  );
}
