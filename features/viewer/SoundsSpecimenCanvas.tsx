'use client';

import React, { Component, Suspense, useEffect, useMemo, useRef } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import { OrbitControls, ContactShadows, useGLTF } from "@react-three/drei";
import * as THREE from "three";
import { useHeartStore } from "@/stores/heartStore";
import { useBreathStore } from "@/stores/breathStore";
import { rhythm, RhythmPlayer } from "./rhythms";
import { SQUEEZE } from "./heartbeat";
import {
  playDub,
  playExtra,
  playLub,
  playMurmur,
  playVentricularFibrillationTick,
  startAsystoleTone,
  stopAsystoleTone,
} from "./heartSound";
import { HEART_TRACE } from "./EcgStrip";
import { BREATH_NOW } from "./BreathDriver";
import {
  BREATH_PATTERNS,
  breathFill,
  breathingIn,
  stopBreathSound,
  updateBreathSoundFrame,
} from "./breathing";

const HEART_GLB = "/anatomy/atlas_heart.glb";
const LUNGS_GLB = "/anatomy/atlas_lungs.glb";

// Preload both lightweight Draco Atlas GLB models (~600 KB each) with separate anatomical compartments
useGLTF.preload(HEART_GLB, true);
useGLTF.preload(LUNGS_GLB, true);

/** Live physiological contraction state shared directly between the rhythm driver and 3D compartments (zero React re-renders). */
const HEART_BEAT_NOW = { atria: 0, ventricles: 0, rhythmId: "normal" };

function StandaloneAudioAndMotionDriver({ mode }: { mode: "heart" | "breath" }) {
  const heartClockRef = useRef(0);
  const heartRealRef = useRef(0);
  const playerRef = useRef<RhythmPlayer | null>(null);
  const lastRhythmRef = useRef<string>("");
  const lastVfTickRef = useRef(0);

  const breathClockRef = useRef(0);
  const lastBreathPatternRef = useRef<string>("");

  useEffect(() => {
    return () => {
      stopAsystoleTone();
      stopBreathSound();
      HEART_TRACE.player = null;
      HEART_BEAT_NOW.atria = 0;
      HEART_BEAT_NOW.ventricles = 0;
      BREATH_NOW.fill = 0;
      BREATH_NOW.running = false;
    };
  }, []);

  useEffect(() => {
    if (mode !== "heart") {
      stopAsystoleTone();
      HEART_TRACE.player = null;
      HEART_BEAT_NOW.atria = 0;
      HEART_BEAT_NOW.ventricles = 0;
    }
    if (mode !== "breath") {
      stopBreathSound();
      BREATH_NOW.fill = 0;
      BREATH_NOW.running = false;
    }
  }, [mode]);

  useFrame((_, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05);

    if (mode === "heart") {
      const hState = useHeartStore.getState();
      if (!hState.enabled) {
        stopAsystoleTone();
        HEART_BEAT_NOW.atria = 0;
        HEART_BEAT_NOW.ventricles = 0;
        return;
      }

      if (!playerRef.current || lastRhythmRef.current !== hState.rhythm) {
        const def = rhythm(hState.rhythm);
        playerRef.current = new RhythmPlayer(def);
        lastRhythmRef.current = hState.rhythm;
        heartClockRef.current = 0;
        heartRealRef.current = 0;
        lastVfTickRef.current = 0;
        HEART_TRACE.clock.reset();
        stopAsystoleTone();
      }

      const before = heartClockRef.current;
      const after = before + dt;
      heartClockRef.current = after;
      heartRealRef.current += dt;
      const now = heartRealRef.current;

      const beat = playerRef.current.advance(before, after);
      HEART_BEAT_NOW.atria = beat.atria;
      HEART_BEAT_NOW.ventricles = beat.ventricles;
      HEART_BEAT_NOW.rhythmId = hState.rhythm;

      if (hState.sound) {
        const def = rhythm(hState.rhythm);
        if (def.asystole) {
          startAsystoleTone();
        } else {
          stopAsystoleTone();
          if (def.vf) {
            if (now - lastVfTickRef.current >= 0.09) {
              lastVfTickRef.current = now;
              playVentricularFibrillationTick();
            }
          } else {
            if (beat.lub) playLub(def.lubGain ?? 1);
            if (beat.dub) playDub(def.dubGain ?? 1);
            if (beat.extra) playExtra(beat.extra);
            if (beat.murmur) playMurmur(beat.murmur);
          }
        }
      } else {
        stopAsystoleTone();
      }

      HEART_TRACE.player = playerRef.current;
      HEART_TRACE.now = now;
      HEART_TRACE.clock.push(now, after);
      return;
    }

    // Breath mode
    const bState = useBreathStore.getState();
    const pattern = BREATH_PATTERNS[bState.pattern] ?? BREATH_PATTERNS.quiet;
    if (!bState.enabled) {
      if (BREATH_NOW.running) {
        BREATH_NOW.fill = 0;
        BREATH_NOW.running = false;
        breathClockRef.current = 0;
        stopBreathSound();
      }
      return;
    }

    if (lastBreathPatternRef.current !== bState.pattern) {
      lastBreathPatternRef.current = bState.pattern;
      breathClockRef.current = 0;
    }

    breathClockRef.current += dt;
    const fill = breathFill(breathClockRef.current, pattern);
    const inhaling = breathingIn(breathClockRef.current, pattern);

    BREATH_NOW.fill = fill * (pattern.depth ?? 1);
    BREATH_NOW.inhaling = inhaling;
    BREATH_NOW.running = true;

    try {
      updateBreathSoundFrame(breathClockRef.current, pattern, bState.sound);
    } catch {
      // ignore audio context init before first user gesture
    }
  });

  return null;
}

interface MeshEntry {
  obj: THREE.Object3D;
  basePos: THREE.Vector3;
  baseScale: THREE.Vector3;
  group: "atria" | "lv" | "rv" | "vessels" | "valves" | "rightLung" | "leftLung" | "airways" | "other";
}

function classifyNode(name: string, mode: "heart" | "breath"): MeshEntry["group"] {
  const n = name.toLowerCase();
  if (mode === "heart") {
    if (n.includes("atrium") || n.includes("auricle")) return "atria";
    if (n.includes("left ventricle") || n.includes("circumflex") || n.includes("anterior interventricular") || n.includes("left coronary")) return "lv";
    if (n.includes("right ventricle") || n.includes("right coronary") || n.includes("marginal")) return "rv";
    if (n.includes("leaflet") || n.includes("valve")) return "valves";
    if (n.includes("aort") || n.includes("pulmonary") || n.includes("vena cava")) return "vessels";
    return "lv";
  }
  if (n.includes("right lung") && n.includes("lobe")) return "rightLung";
  if (n.includes("left lung") && n.includes("lobe")) return "leftLung";
  if (n.includes("trachea") || n.includes("bronch")) return "airways";
  return "other";
}

function SpecimenMesh({ url, mode }: { url: string; mode: "heart" | "breath" }) {
  const { scene } = useGLTF(url, true);
  const groupRef = useRef<THREE.Group>(null);
  const smoothFillRef = useRef(0);
  const vesselPulseRef = useRef(0);

  // Clone once, strip stray non-cardiac vessels, apply rich anatomical PBR colors, and tightly center/normalize scale
  const { normalized } = useMemo(() => {
    const clone = scene.clone(true);
    const toRemove: THREE.Object3D[] = [];

    const makeMat = (
      hex: string,
      roughness = 0.42,
      metalness = 0.06,
      opacity = 1,
      depthWrite = true
    ) =>
      new THREE.MeshStandardMaterial({
        color: new THREE.Color(hex),
        roughness,
        metalness,
        transparent: opacity < 1,
        opacity,
        depthWrite,
      });

    clone.traverse((child) => {
      if (!(child as THREE.Mesh).isMesh) return;
      const mesh = child as THREE.Mesh;
      const low = (mesh.name || "").toLowerCase();

      if (mode === "heart") {
        // Strip stray non-cardiac arteries (nose ethmoidal arteries & colonic marginal artery)
        if (
          low.includes("ethmoidal") ||
          (low === "marginal artery") ||
          (low.includes("marginal artery") && !low.includes("coronary") && !low.includes("right"))
        ) {
          toRemove.push(mesh);
          return;
        }

        // Exact Code Blue 3D Atlas palette & roughness from AnatomyScene.tsx
        if (/\b(vena|venae|venous|vein|veins|sinus)\b/i.test(low)) {
          mesh.material = makeMat("#4472b8", 0.20, 0.05);
        } else if (/\b(arteria|arteriae|arterial|artery|arteries|aorta|aortic|truncus|trunk)\b/i.test(low)) {
          mesh.material = makeMat("#d6423d", 0.20, 0.05);
        } else if (/\b(valva|valve|cuspis|leaflet|chordae)\b/i.test(low)) {
          mesh.material = makeMat("#eae1d4", 0.20, 0.04);
        } else if (/\b(myocardium|ventricle|ventricul|atrium|auricle|papillary)\b/i.test(low)) {
          mesh.material = makeMat("#be404a", 0.20, 0.05);
        } else {
          mesh.material = makeMat("#c63d47", 0.20, 0.05);
        }
      } else {
        // Exact Code Blue 3D Atlas respiratory palette & roughness from AnatomyScene.tsx
        if (low.includes("pleura")) {
          mesh.material = makeMat("#dbeafe", 0.22, 0.04, 0.12, false);
        } else if (/\b(trachea|bronchus|bronchi|larynx)\b/i.test(low)) {
          mesh.material = makeMat("#67e8f9", 0.22, 0.05);
        } else {
          mesh.material = makeMat("#ebb4be", 0.22, 0.04, 0.88, true);
        }
      }
    });

    for (const obj of toRemove) {
      obj.parent?.remove(obj);
    }

    clone.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(clone);
    const size = box.getSize(new THREE.Vector3());
    const center = box.getCenter(new THREE.Vector3());
    const maxDim = Math.max(size.x, size.y, size.z, 0.001);
    const targetSize = mode === "heart" ? 2.55 : 2.75;
    const scale = targetSize / maxDim;

    clone.scale.setScalar(scale);
    clone.position.set(-center.x * scale, -center.y * scale, -center.z * scale);
    return { normalized: clone };
  }, [scene, mode]);

  useFrame((state, rawDelta) => {
    if (!groupRef.current) return;
    const dt = Math.min(rawDelta, 0.05);
    const t = state.clock.elapsedTime;

    if (mode === "heart") {
      const hs = useHeartStore.getState();
      const rId = String(hs.rhythm || "").toLowerCase();
      if (!hs.enabled || rId === "asystole") {
        groupRef.current.scale.set(1, 1, 1);
        groupRef.current.rotation.set(0, 0, 0);
        groupRef.current.position.set(0, 0, 0);
        return;
      }

      const isVf = rId.includes("ventricular_fibrillation") || rId === "vf";
      const isAfib = rId.includes("atrial_fibrillation") || rId === "afib";
      const isFlutter = rId.includes("flutter");
      const isMurmur = rId.includes("stenosis") || rId.includes("regurg") || rId.includes("murmur");

      const vNorm = Math.max(0, Math.min(1.25, HEART_BEAT_NOW.ventricles / Math.max(SQUEEZE.ventricles, 0.01)));
      const aNorm = Math.max(0, Math.min(1.25, HEART_BEAT_NOW.atria / Math.max(SQUEEZE.atria, 0.01)));
      vesselPulseRef.current += (vNorm - vesselPulseRef.current) * Math.min(1, dt * 11);
      const vSmooth = vesselPulseRef.current;

      if (isVf) {
        const jx = 1 + Math.sin(t * 41) * 0.014;
        const jy = 1 + Math.cos(t * 47) * 0.012;
        const jz = 1 + Math.sin(t * 37) * 0.014;
        groupRef.current.scale.set(jx, jy, jz);
        groupRef.current.rotation.set(0, 0, Math.sin(t * 35) * 0.015);
        groupRef.current.position.set(0, 0, 0);
      } else {
        const atrialQuiver = isAfib ? Math.sin(t * 38) * 0.008 : isFlutter ? Math.max(0, Math.sin(t * 31.4)) * 0.015 : aNorm * 0.022;
        const thrill = isMurmur && vSmooth > 0.18 ? Math.sin(t * 58) * 0.008 * vSmooth : 0;
        const squeezeXZ = vSmooth * 0.062 + atrialQuiver;
        const stretchY = vSmooth * 0.022 - atrialQuiver * 0.4;
        groupRef.current.scale.set(
          1 - squeezeXZ + thrill,
          1 + stretchY,
          1 - squeezeXZ * 0.92 + thrill
        );
        groupRef.current.rotation.set(vSmooth * 0.018, 0, -vSmooth * 0.032);
        groupRef.current.position.set(0, vSmooth * 0.015, 0);
      }
    } else {
      const targetFill = Math.max(0, Math.min(1.25, BREATH_NOW.fill || 0));
      smoothFillRef.current += (targetFill - smoothFillRef.current) * Math.min(1, dt * 6.5);
      const f = smoothFillRef.current;

      // Unified centered physiological thoracic expansion + gentle diaphragmatic descent
      groupRef.current.scale.set(
        1 + f * 0.075,
        1 + f * 0.045,
        1 + f * 0.068
      );
      groupRef.current.rotation.set(0, 0, 0);
      groupRef.current.position.set(0, -f * 0.035, 0);
    }
  });

  return (
    <group ref={groupRef}>
      <primitive object={normalized} />
    </group>
  );
}

class SpecimenErrorBoundary extends Component<
  { mode: "heart" | "breath"; children: React.ReactNode },
  { hasError: boolean }
> {
  constructor(props: { mode: "heart" | "breath"; children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidUpdate(prevProps: { mode: "heart" | "breath" }) {
    if (prevProps.mode !== this.props.mode && this.state.hasError) {
      this.setState({ hasError: false });
    }
  }

  render() {
    if (this.state.hasError) {
      return null;
    }
    return this.props.children;
  }
}

export function SoundsSpecimenCanvas({ mode }: { mode: "heart" | "breath" }) {
  const url = mode === "heart" ? HEART_GLB : LUNGS_GLB;

  return (
    <div className="relative w-full h-full min-h-[420px] bg-transparent">
      <Canvas
        camera={{ position: [0, 0.15, 4.3], fov: 40 }}
        dpr={[1, 1.5]}
        gl={{ alpha: true, antialias: true, powerPreference: "high-performance" }}
        style={{ background: "transparent" }}
      >
        <ambientLight intensity={0.9} />
        <hemisphereLight args={["#ffffff", "#334155", 0.75]} />
        <directionalLight position={[4, 6, 5]} intensity={1.45} color="#fff7ed" />
        <directionalLight position={[-4, 2, -4]} intensity={0.75} color="#bae6fd" />
        <directionalLight position={[0, -3, 3]} intensity={0.45} color="#fda4af" />

        <SpecimenErrorBoundary mode={mode}>
          <Suspense fallback={null}>
            <SpecimenMesh key={mode} url={url} mode={mode} />
          </Suspense>
        </SpecimenErrorBoundary>

        <ContactShadows frames={1} position={[0, -1.65, 0]} opacity={0.28} scale={7} blur={2.2} />
        <OrbitControls enablePan={false} enableDamping dampingFactor={0.08} minDistance={2.2} maxDistance={7.5} />
        <StandaloneAudioAndMotionDriver mode={mode} />
      </Canvas>
    </div>
  );
}
