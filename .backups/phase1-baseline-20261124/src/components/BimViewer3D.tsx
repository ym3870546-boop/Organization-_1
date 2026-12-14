import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  ChevronDown,
  ChevronUp,
  Cpu,
  FileUp,
  Layers,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
} from 'lucide-react';
import { formatAED } from '../i18n/translations';
import {
  BimCameraPreset,
  BimDiscipline,
  BimElement,
  BimRenderMode,
  BimSectionMode,
  DrawingAnalysisReport,
  Language,
  Project,
  RateLibraryItem,
} from '../types/bunyan';
import { generateParametricBimModel } from '../utils/BimModelGenerator';
import { analyzeUploadedEngineeringDrawing } from '../utils/cadPdfParser';
import { BimAuditModal } from './BimAuditModal';
import { BimModelTree } from './BimModelTree';
import { BimPropertiesPanel } from './BimPropertiesPanel';

interface BimViewer3DProps {
  lang: Language;
  project: Project;
  rateLibrary: RateLibraryItem[];
  onUpdateProject: (updated: Project) => void;
  onSyncElementToTakeoff: (el: BimElement) => void;
}

const CAMERA_PRESET_OFFSETS: Record<BimCameraPreset, [number, number, number]> = {
  iso: [18, 14, 18],
  top: [0.01, 26, 0.01],
  front: [0, 5, -22],
  back: [0, 5, 22],
  left: [-22, 5, 0],
  right: [22, 5, 0],
};

const DISCIPLINE_COLORS: Record<string, number> = {
  foundation: 0x64748b,
  pedestal: 0x94a3b8,
  tie_beam: 0x475569,
  column: 0xcbd5e1,
  beam: 0x94a3b8,
  slab: 0xe2e8f0,
  wall: 0xd6d3d1,
  door_window: 0x78350f,
  stair: 0x9ca3af,
  glass: 0x38bdf8,
  mep_hvac: 0x0ea5e9,
  mep_plumbing: 0x10b981,
  mep_electrical: 0xf59e0b,
  site_grid: 0x334155,
};

const _targetCamPos = new THREE.Vector3();

export const BimViewer3D: React.FC<BimViewer3DProps> = ({
  lang,
  project,
  rateLibrary,
  onUpdateProject,
  onSyncElementToTakeoff,
}) => {
  const isAr = lang === 'ar';
  const canvasMountRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const elements = useMemo(
    () =>
      project.bimElements?.length
        ? project.bimElements
        : generateParametricBimModel(project, rateLibrary),
    [project, rateLibrary]
  );

  const [selectedId, setSelectedId] = useState<string | null>(
    elements[0]?.id || null
  );
  const [renderMode, setRenderMode] = useState<BimRenderMode>('pbr');
  const [cameraPreset, setCameraPreset] = useState<BimCameraPreset>('iso');
  const [sectionMode, setSectionMode] = useState<BimSectionMode>('none');
  const [sectionValue, setSectionValue] = useState<number>(8);
  const [hiddenDisciplines, setHiddenDisciplines] = useState<Set<BimDiscipline>>(
    new Set()
  );
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [auditOpen, setAuditOpen] = useState(false);
  const [lastReport, setLastReport] = useState<DrawingAnalysisReport | null>(null);
  const [analyzing, setAnalyzing] = useState(false);

  const selectedElement = useMemo(
    () => elements.find((e) => e.id === selectedId) || null,
    [elements, selectedId]
  );

  // Refs bridging React state into stable Three.js lifecycle
  const onSelectRef = useRef<(id: string | null) => void>(() => {});
  onSelectRef.current = (id) => setSelectedId(id);

  const sceneStateRef = useRef<{
    scene?: THREE.Scene;
    camera?: THREE.PerspectiveCamera;
    renderer?: THREE.WebGLRenderer;
    controls?: OrbitControls;
    modelGroup?: THREE.Group;
    requestRender?: () => void;
    transitionActive?: boolean;
    clippingPlanes?: THREE.Plane[];
    meshMap?: Map<string, THREE.Object3D[]>;
  }>({});

  // Initialize Three.js WebGL scene once
  useEffect(() => {
    const mount = canvasMountRef.current;
    if (!mount) return;

    const isSoftwareGl = (() => {
      const probeCanvas = document.createElement('canvas');
      const gl = probeCanvas.getContext('webgl2');
      if (!gl) return true;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      const gpu = String(gl.getParameter(param));
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();

    const width = Math.max(mount.clientWidth, 400);
    const height = Math.max(mount.clientHeight, 360);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0b1120);
    scene.fog = new THREE.FogExp2(0x0b1120, 0.012);

    const camera = new THREE.PerspectiveCamera(45, width / height, 0.2, 250);
    camera.position.set(18, 14, 18);

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.setSize(width, height);
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.1;
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.localClippingEnabled = true;

    mount.innerHTML = '';
    mount.appendChild(renderer.domElement);

    // Mandatory studio environment reflection
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    scene.environment = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    pmremGenerator.dispose();

    // Warm/cool 3-point lighting rig
    const hemi = new THREE.HemisphereLight(0xdbeafe, 0x334155, 0.65);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xfff1d6, 2.2);
    keyLight.position.set(18, 28, 16);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.left = -20;
    keyLight.shadow.camera.right = 20;
    keyLight.shadow.camera.top = 20;
    keyLight.shadow.camera.bottom = -20;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x7dd3fc, 0.8);
    rimLight.position.set(-16, 12, -18);
    scene.add(rimLight);

    // Ground Grid & Soft Contact Shadow Plane
    const gridHelper = new THREE.GridHelper(32, 32, 0x475569, 0x1e293b);
    gridHelper.position.y = -1.72;
    scene.add(gridHelper);

    const groundMat = new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      roughness: 0.92,
      metalness: 0.05,
    });
    const groundPlane = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), groundMat);
    groundPlane.rotation.x = -Math.PI / 2;
    groundPlane.position.y = -1.75;
    groundPlane.receiveShadow = true;
    scene.add(groundPlane);

    const modelGroup = new THREE.Group();
    scene.add(modelGroup);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(0, 2.2, 0);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.07;
    controls.minDistance = 4;
    controls.maxDistance = 65;

    let frameId = 0;
    let renderBusy = false;
    let renderDirty = false;
    let lastTime = performance.now();

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    function requestRender() {
      if (renderBusy) {
        renderDirty = true;
        return;
      }
      renderBusy = true;
      frameId = requestAnimationFrame(() => {
        renderDirty = false;
        const now = performance.now();
        const dt = Math.min(0.1, (now - lastTime) / 1000);
        lastTime = now;

        if (sceneStateRef.current.transitionActive) {
          camera.position.x = THREE.MathUtils.damp(
            camera.position.x,
            _targetCamPos.x,
            7,
            dt
          );
          camera.position.y = THREE.MathUtils.damp(
            camera.position.y,
            _targetCamPos.y,
            7,
            dt
          );
          camera.position.z = THREE.MathUtils.damp(
            camera.position.z,
            _targetCamPos.z,
            7,
            dt
          );
          if (camera.position.distanceTo(_targetCamPos) < 0.08) {
            camera.position.copy(_targetCamPos);
            sceneStateRef.current.transitionActive = false;
          } else {
            renderDirty = true;
          }
        }

        controls.update();
        renderer.render(scene, camera);

        const done = () => {
          renderBusy = false;
          if (renderDirty) requestRender();
        };
        if (isSoftwareGl) afterDraw(done);
        else done();
      });
    }

    controls.addEventListener('change', requestRender);
    controls.addEventListener('start', () => {
      sceneStateRef.current.transitionActive = false;
    });

    // Raycasting for click selection
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let downX = 0;
    let downY = 0;

    const handlePointerDown = (e: PointerEvent) => {
      downX = e.clientX;
      downY = e.clientY;
    };
    const handlePointerUp = (e: PointerEvent) => {
      if (Math.hypot(e.clientX - downX, e.clientY - downY) > 6) return;
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(modelGroup.children, true);
      if (hits.length > 0) {
        let obj: THREE.Object3D | null = hits[0].object;
        while (obj && !obj.userData.bimElementId) {
          obj = obj.parent;
        }
        if (obj?.userData.bimElementId) {
          onSelectRef.current(String(obj.userData.bimElementId));
        }
      }
    };

    renderer.domElement.addEventListener('pointerdown', handlePointerDown);
    renderer.domElement.addEventListener('pointerup', handlePointerUp);

    const handleResize = () => {
      if (!mount) return;
      const w = Math.max(mount.clientWidth, 300);
      const h = Math.max(mount.clientHeight, 300);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      requestRender();
    };
    const resizeObs = new ResizeObserver(handleResize);
    resizeObs.observe(mount);

    sceneStateRef.current = {
      scene,
      camera,
      renderer,
      controls,
      modelGroup,
      requestRender,
      transitionActive: false,
      clippingPlanes: [],
      meshMap: new Map(),
    };

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }
    requestRender();

    return () => {
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      resizeObs.disconnect();
      controls.dispose();
      renderer.domElement.removeEventListener('pointerdown', handlePointerDown);
      renderer.domElement.removeEventListener('pointerup', handlePointerUp);
      renderer.dispose();
    };
  }, []);

  // Build / rebuild 3D BIM meshes whenever elements, renderMode, sectionMode, hiddenDisciplines, or selectedId change
  useEffect(() => {
    const { modelGroup, requestRender } = sceneStateRef.current;
    if (!modelGroup || !requestRender) return;

    // Dispose prior children cleanly
    while (modelGroup.children.length > 0) {
      const child = modelGroup.children[0];
      modelGroup.remove(child);
      child.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const m = obj as THREE.Mesh;
          m.geometry?.dispose();
          const mat = m.material;
          if (Array.isArray(mat)) mat.forEach((x) => x.dispose());
          else mat?.dispose();
        }
      });
    }

    // Active Clipping Planes
    const planes: THREE.Plane[] = [];
    if (sectionMode === 'x') planes.push(new THREE.Plane(new THREE.Vector3(-1, 0, 0), sectionValue));
    else if (sectionMode === 'y') planes.push(new THREE.Plane(new THREE.Vector3(0, -1, 0), sectionValue));
    else if (sectionMode === 'z') planes.push(new THREE.Plane(new THREE.Vector3(0, 0, -1), sectionValue));
    else if (sectionMode === 'box') {
      planes.push(new THREE.Plane(new THREE.Vector3(-1, 0, 0), sectionValue));
      planes.push(new THREE.Plane(new THREE.Vector3(0, -1, 0), Math.max(2, sectionValue)));
      planes.push(new THREE.Plane(new THREE.Vector3(0, 0, -1), sectionValue));
    }

    for (const el of elements) {
      if (hiddenDisciplines.has(el.discipline)) continue;

      const isSelected = el.id === selectedId;
      const baseColor = isSelected
        ? 0xf59e0b
        : DISCIPLINE_COLORS[el.category] ?? 0x94a3b8;

      const isWire = renderMode === 'wireframe';
      const isXray = renderMode === 'xray';
      const isTrans = renderMode === 'transparent';

      const material =
        el.category === 'glass'
          ? new THREE.MeshPhysicalMaterial({
              color: isSelected ? 0xfbbf24 : 0x38bdf8,
              metalness: 0.1,
              roughness: 0.08,
              transparent: true,
              opacity: isXray ? 0.2 : 0.45,
              clearcoat: 1.0,
              wireframe: isWire,
              clippingPlanes: planes,
              clipShadows: true,
              side: THREE.DoubleSide,
            })
          : new THREE.MeshStandardMaterial({
              color: baseColor,
              roughness:
                el.category === 'mep_electrical' || el.category === 'mep_hvac'
                  ? 0.25
                  : 0.72,
              metalness:
                el.category === 'mep_electrical' || el.category === 'mep_hvac'
                  ? 0.8
                  : 0.08,
              wireframe: isWire,
              transparent: isXray || isTrans,
              opacity: isXray ? 0.25 : isTrans ? 0.65 : 1.0,
              emissive: isSelected ? new THREE.Color(0xb45309) : new THREE.Color(0x000000),
              emissiveIntensity: isSelected ? 0.45 : 0,
              clippingPlanes: planes,
              clipShadows: true,
              side: planes.length > 0 ? THREE.DoubleSide : THREE.FrontSide,
            });

      const elGroup = new THREE.Group();
      elGroup.userData.bimElementId = el.id;

      const { width, height, depth } = el.dimensions;
      const centerY = el.position.y + height / 2;

      if (el.category === 'site_grid') {
        const lineGeo = new THREE.EdgesGeometry(
          new THREE.BoxGeometry(width, 0.04, depth)
        );
        const lineMat = new THREE.LineBasicMaterial({ color: 0xd97706 });
        const outline = new THREE.LineSegments(lineGeo, lineMat);
        outline.position.set(el.position.x, -1.7, el.position.z);
        elGroup.add(outline);
      } else if (el.category === 'column') {
        // Composite column: Steel base plate + RC shaft + capital collar
        const shaft = new THREE.Mesh(
          new THREE.BoxGeometry(width, height, depth),
          material
        );
        shaft.position.set(el.position.x, centerY, el.position.z);
        shaft.castShadow = true;
        shaft.receiveShadow = true;
        elGroup.add(shaft);

        const plateMat = new THREE.MeshStandardMaterial({
          color: 0x334155,
          metalness: 0.85,
          roughness: 0.25,
          clippingPlanes: planes,
        });
        const basePlate = new THREE.Mesh(
          new THREE.BoxGeometry(width + 0.14, 0.06, depth + 0.14),
          plateMat
        );
        basePlate.position.set(el.position.x, el.position.y + 0.03, el.position.z);
        elGroup.add(basePlate);
      } else if (el.category === 'stair') {
        // Multi-step composite staircase
        const steps = 10;
        const stepH = height / steps;
        const stepD = depth / steps;
        for (let s = 0; s < steps; s++) {
          const stepMesh = new THREE.Mesh(
            new THREE.BoxGeometry(width, stepH * (s + 1), stepD),
            material
          );
          stepMesh.position.set(
            el.position.x,
            el.position.y + (stepH * (s + 1)) / 2,
            el.position.z - depth / 2 + stepD * (s + 0.5)
          );
          stepMesh.castShadow = true;
          stepMesh.receiveShadow = true;
          elGroup.add(stepMesh);
        }
      } else if (el.category === 'mep_plumbing') {
        const pipe = new THREE.Mesh(
          new THREE.CylinderGeometry(width / 2, width / 2, height, 16),
          material
        );
        pipe.position.set(el.position.x, centerY, el.position.z);
        elGroup.add(pipe);
      } else {
        const mesh = new THREE.Mesh(
          new THREE.BoxGeometry(width, height, depth),
          material
        );
        mesh.position.set(el.position.x, centerY, el.position.z);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        elGroup.add(mesh);

        // Subtle architectural edge lines for crisp BIM readability
        if (el.category === 'wall' || el.category === 'slab' || el.category === 'foundation') {
          const edges = new THREE.LineSegments(
            new THREE.EdgesGeometry(mesh.geometry),
            new THREE.LineBasicMaterial({
              color: isSelected ? 0xfef3c7 : 0x475569,
              transparent: true,
              opacity: 0.45,
            })
          );
          edges.position.copy(mesh.position);
          elGroup.add(edges);
        }
      }

      modelGroup.add(elGroup);
    }

    requestRender();
  }, [elements, renderMode, sectionMode, sectionValue, hiddenDisciplines, selectedId]);

  const handleCameraPreset = (preset: BimCameraPreset) => {
    setCameraPreset(preset);
    const offset = CAMERA_PRESET_OFFSETS[preset];
    _targetCamPos.set(offset[0], offset[1], offset[2]);
    sceneStateRef.current.transitionActive = true;
    sceneStateRef.current.requestRender?.();
  };

  const handleToggleDiscipline = (disc: BimDiscipline) => {
    setHiddenDisciplines((prev) => {
      const next = new Set(prev);
      if (next.has(disc)) next.delete(disc);
      else next.add(disc);
      return next;
    });
  };

  const handleImportDrawing = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setAnalyzing(true);
    try {
      const { elements: parsedElements, report } =
        await analyzeUploadedEngineeringDrawing(file, project, rateLibrary);
      setLastReport(report);
      onUpdateProject({
        ...project,
        bimElements: parsedElements.length > 0 ? parsedElements : project.bimElements,
        bimCalibration: {
          ...project.bimCalibration,
          boqUnlocked: !report.scaleCalibrationLocked,
        },
      });
      if (parsedElements[0]) setSelectedId(parsedElements[0].id);
      setAuditOpen(true);
    } finally {
      setAnalyzing(false);
      e.target.value = '';
    }
  };

  const handleRegenerateParametric = () => {
    const fresh = generateParametricBimModel(project, rateLibrary);
    onUpdateProject({ ...project, bimElements: fresh });
    if (fresh[0]) setSelectedId(fresh[0].id);
  };

  const totalBimCost = elements.reduce((s, e) => s + e.estimatedCost, 0);

  return (
    <div className="space-y-4">
      {/* Top 5D BIM Toolbar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 p-4 rounded-2xl holo-card">
        <div className="flex flex-wrap items-center gap-3">
          <div>
            <div className="flex items-center gap-2 text-xs font-mono text-sky-600 dark:text-[#00F0FF]">
              <span>{lastReport?.modelBadge || 'BIM VERIFIED'}</span>
              <span>·</span>
              <span>{elements.length} {isAr ? 'عنصر' : 'Elements'}</span>
              <span>·</span>
              <span>{formatAED(totalBimCost, lang)}</span>
            </div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              {isAr ? 'استوديو النمذجة والحصر خماسي الأبعاد 3D / 5D BIM' : '3D / 5D BIM Structural & Cost Studio'}
            </h2>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={analyzing}
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-[#00F0FF]/25 hover:border-sky-500 dark:hover:border-[#00F0FF] text-xs font-medium text-slate-800 dark:text-slate-200 transition-colors whitespace-nowrap"
          >
            <FileUp className="w-3.5 h-3.5 text-sky-600 dark:text-[#00F0FF]" />
            <span>
              {analyzing
                ? isAr
                  ? 'جاري التحليل...'
                  : 'Analyzing...'
                : isAr
                  ? 'استيراد IFC / DXF / PDF'
                  : 'Import IFC / DXF / PDF'}
            </span>
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept=".ifc,.dxf,.dwg,.pdf,image/*"
            onChange={handleImportDrawing}
            className="hidden"
          />

          <button
            type="button"
            onClick={handleRegenerateParametric}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-white/15 hover:border-sky-500 text-xs font-medium text-slate-800 dark:text-slate-200 transition-colors whitespace-nowrap"
          >
            <Cpu className="w-3.5 h-3.5 text-[#00F0FF]" />
            <span>{isAr ? 'توليد بارامتري' : 'Regenerate Parametric'}</span>
          </button>

          <button
            type="button"
            onClick={() => setAuditOpen(true)}
            className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold transition-colors whitespace-nowrap ${
              project.bimCalibration?.boqUnlocked
                ? 'bg-emerald-600 dark:bg-[#00E5A8] text-white dark:text-[#050B18]'
                : 'bg-gradient-to-l from-[#D6A64F] to-[#B0832E] text-[#050B18]'
            }`}
          >
            {project.bimCalibration?.boqUnlocked ? (
              <ShieldCheck className="w-3.5 h-3.5" />
            ) : (
              <ShieldAlert className="w-3.5 h-3.5" />
            )}
            <span>{isAr ? 'تدقيق ومعايرة 5D' : 'BIM Audit & Lock'}</span>
          </button>
        </div>
      </div>

      {/* Main 3-Column BIM Workspace: Tree | Unobstructed 3D Viewport | Properties */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 h-[640px]">
        <div className="lg:col-span-3 h-full min-h-0">
          <BimModelTree
            lang={lang}
            elements={elements}
            selectedId={selectedId}
            hiddenDisciplines={hiddenDisciplines}
            onSelectElement={(id) => setSelectedId(id)}
            onToggleDiscipline={handleToggleDiscipline}
          />
        </div>

        {/* Central 3D Viewport with Collapsible Bottom Dock */}
        <div className="lg:col-span-6 relative h-full rounded-2xl overflow-hidden border border-slate-800 dark:border-[#00F0FF]/30 bg-[#050B18] shadow-2xl">
          {/* Isolated WebGL mount container */}
          <div ref={canvasMountRef} className="w-full h-full cursor-grab active:cursor-grabbing" />

          {/* Minimal Top-Start Readout (no backdrop-blur over WebGL) */}
          <div className="absolute top-3 start-3 z-10 pointer-events-none px-3 py-1.5 rounded-lg bg-[#080F1F]/90 border border-[#00F0FF]/30 text-[11px] font-mono text-[#00F0FF]">
            {project.projectNumber || project.code} · {renderMode.toUpperCase()} · {cameraPreset.toUpperCase()}
          </div>

          {/* Collapsible Bottom Control Dock */}
          <div className="absolute bottom-3 left-1/2 -translate-x-1/2 z-10 w-[min(96%,560px)] flex flex-col items-center">
            <button
              type="button"
              onClick={() => setDockCollapsed((v) => !v)}
              className="inline-flex items-center gap-1 px-3 py-1 rounded-t-lg bg-slate-900/95 border border-b-0 border-slate-700 text-[11px] font-medium text-slate-300 hover:text-white"
            >
              {dockCollapsed ? (
                <>
                  <ChevronUp className="w-3 h-3" />
                  <span>{isAr ? 'إظهار أدوات العرض' : 'Show Controls'}</span>
                </>
              ) : (
                <>
                  <ChevronDown className="w-3 h-3" />
                  <span>{isAr ? 'إخفاء الأدوات' : 'Hide Controls'}</span>
                </>
              )}
            </button>

            {!dockCollapsed && (
              <div className="w-full p-2.5 rounded-xl bg-slate-900/95 border border-slate-700 shadow-2xl space-y-2">
                {/* Camera Presets */}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1">
                    {(['iso', 'top', 'front', 'back', 'left', 'right'] as BimCameraPreset[]).map(
                      (preset) => (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => handleCameraPreset(preset)}
                          className={`px-2 py-1 rounded text-[11px] font-mono uppercase transition-colors ${
                            cameraPreset === preset
                              ? 'bg-amber-600 text-white'
                              : 'text-slate-300 hover:bg-slate-800'
                          }`}
                        >
                          {preset}
                        </button>
                      )
                    )}
                  </div>

                  {/* Render Modes */}
                  <div className="flex items-center gap-1 border-s border-slate-700 ps-2">
                    {(['pbr', 'wireframe', 'xray', 'transparent'] as BimRenderMode[]).map(
                      (mode) => (
                        <button
                          key={mode}
                          type="button"
                          onClick={() => setRenderMode(mode)}
                          className={`px-2 py-1 rounded text-[11px] font-mono uppercase transition-colors ${
                            renderMode === mode
                              ? 'bg-sky-600 text-white'
                              : 'text-slate-300 hover:bg-slate-800'
                          }`}
                        >
                          {mode}
                        </button>
                      )
                    )}
                  </div>
                </div>

                {/* Section Planes / Box */}
                <div className="flex items-center gap-2 pt-1.5 border-t border-slate-800 text-[11px]">
                  <span className="inline-flex items-center gap-1 text-slate-400 shrink-0">
                    <SlidersHorizontal className="w-3 h-3" />
                    <span>{isAr ? 'قطع:' : 'Section:'}</span>
                  </span>
                  <div className="flex items-center gap-1">
                    {(['none', 'x', 'y', 'z', 'box'] as BimSectionMode[]).map((sm) => (
                      <button
                        key={sm}
                        type="button"
                        onClick={() => setSectionMode(sm)}
                        className={`px-2 py-0.5 rounded font-mono uppercase ${
                          sectionMode === sm
                            ? 'bg-amber-600 text-white'
                            : 'text-slate-400 hover:bg-slate-800'
                        }`}
                      >
                        {sm}
                      </button>
                    ))}
                  </div>
                  {sectionMode !== 'none' && (
                    <input
                      type="range"
                      min={-6}
                      max={10}
                      step={0.2}
                      value={sectionValue}
                      onChange={(e) => setSectionValue(Number(e.target.value))}
                      className="flex-1 accent-amber-500"
                    />
                  )}
                  <span className="inline-flex items-center gap-1 text-slate-400 font-mono ms-auto">
                    <Layers className="w-3 h-3" />
                    {project.bimCalibration?.scaleRatioLabel || '1:100'}
                  </span>
                </div>
              </div>
            )}
          </div>
        </div>

        <div className="lg:col-span-3 h-full min-h-0">
          <BimPropertiesPanel
            lang={lang}
            element={selectedElement}
            onSyncElementToTakeoff={onSyncElementToTakeoff}
          />
        </div>
      </div>

      <BimAuditModal
        isOpen={auditOpen}
        onClose={() => setAuditOpen(false)}
        lang={lang}
        report={lastReport}
        calibration={project.bimCalibration}
        onUnlockCalibration={(nextCal) =>
          onUpdateProject({ ...project, bimCalibration: nextCal })
        }
      />
    </div>
  );
};
