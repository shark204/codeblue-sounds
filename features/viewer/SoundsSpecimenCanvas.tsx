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

  // Clone once, auto-center/normalize scale, and index separate anatomical compartments for independent contraction
  const { normalized, entries } = useMemo(() => {
    const clone = scene.clone(true);
    const list: MeshEntry[] = [];

    clone.traverse((child) => {
      if ((child as THREE.Mesh).isMesh) {
        const mesh = child as THREE.Mesh;
        const low = (mesh.name || "").toLowerCase();
        // Make outer pleura shell translucent glass so the 5 anatomical lung lobes & bronchi shine inside
        if (mode === "breath" && low.includes("pleura")) {
          const mat = Array.isArray(mesh.material) ? mesh.material[0].clone() : mesh.material.clone();
          if ("transparent" in mat) {
            (mat as THREE.MeshStandardMaterial).transparent = true;
            (mat as THREE.MeshStandardMaterial).opacity = 0.14;
            (mat as THREE.MeshStandardMaterial).depthWrite = false;
          }
          mesh.material = mat;
        }
        list.push({
          obj: mesh,
          basePos: mesh.position.clone(),
          baseScale: mesh.scale.clone(),
          group: classifyNode(mesh.name || "", mode),
        });
      }
    });

    const box = new THREE.Box3().setFromObject(clone);
    const size = box.getSize(new THREE.Vector3());
    const center = box.getCenter(new THREE.Vector3());
    const maxDim = Math.max(size.x, size.y, size.z, 0.001);
    const targetSize = mode === "heart" ? 2.3 : 2.6;
    const scale = targetSize / maxDim;

    clone.scale.setScalar(scale);
    clone.position.set(-center.x * scale, -center.y * scale, -center.z * scale);
    return { normalized: clone, entries: list };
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
        for (const e of entries) e.obj.scale.copy(e.baseScale);
        return;
      }

      const isVf = rId.includes("ventricular_fibrillation") || rId === "vf";
      const isAfib = rId.includes("atrial_fibrillation") || rId === "afib";
      const isFlutter = rId.includes("flutter");
      const isMurmur = rId.includes("stenosis") || rId.includes("regurg") || rId.includes("murmur");
      const isLbbb = rId.includes("lbbb");
      const isRbbb = rId.includes("rbbb");

      const vNorm = Math.max(0, Math.min(1.4, HEART_BEAT_NOW.ventricles / Math.max(SQUEEZE.ventricles, 0.01)));
      const aNorm = Math.max(0, Math.min(1.4, HEART_BEAT_NOW.atria / Math.max(SQUEEZE.atria, 0.01)));
      // Elastic great-vessel systolic expansion lags slightly behind ventricular squeeze
      vesselPulseRef.current += (vNorm - vesselPulseRef.current) * Math.min(1, dt * 8.5);
      const vp = vesselPulseRef.current;

      for (const e of entries) {
        if (isVf) {
          const jx = 1 + Math.sin(t * 41 + e.basePos.x * 7) * 0.022;
          const jy = 1 + Math.cos(t * 47 + e.basePos.y * 7) * 0.018;
          const jz = 1 + Math.sin(t * 37 + e.basePos.z * 7) * 0.022;
          e.obj.scale.set(e.baseScale.x * jx, e.baseScale.y * jy, e.baseScale.z * jz);
          continue;
        }
        if (e.group === "atria") {
          if (isAfib) {
            // Chaotic 400/min atrial fibrillatory quiver
            const q = Math.sin(t * 44) * 0.024 + Math.cos(t * 29) * 0.016;
            e.obj.scale.set(e.baseScale.x * (1 + q), e.baseScale.y * (1 - q * 0.7), e.baseScale.z * (1 + q));
          } else if (isFlutter) {
            // Rapid rhythmic ~300 bpm sawtooth atrial flutter
            const fl = Math.max(0, Math.sin(t * 31.4)) * 0.06;
            e.obj.scale.set(e.baseScale.x * (1 - fl), e.baseScale.y * (1 - fl * 0.8), e.baseScale.z * (1 - fl));
          } else {
            // Coordinated physiological atrial kick
            e.obj.scale.set(
              e.baseScale.x * (1 - aNorm * 0.075),
              e.baseScale.y * (1 - aNorm * 0.055),
              e.baseScale.z * (1 - aNorm * 0.075)
            );
          }
        } else if (e.group === "lv" || e.group === "rv") {
          const lag = (e.group === "lv" && isLbbb) || (e.group === "rv" && isRbbb) ? 0.78 : 1.0;
          const v = vNorm * lag;
          const thrill = isMurmur && v > 0.18 ? Math.sin(t * 58) * 0.012 * v : 0;
          e.obj.scale.set(
            e.baseScale.x * (1 - v * 0.082 + thrill),
            e.baseScale.y * (1 + v * 0.026),
            e.baseScale.z * (1 - v * 0.072 + thrill)
          );
        } else if (e.group === "vessels") {
          // Great vessels expand slightly during systolic ejection
          e.obj.scale.set(
            e.baseScale.x * (1 + vp * 0.032),
            e.baseScale.y,
            e.baseScale.z * (1 + vp * 0.032)
          );
        } else if (e.group === "valves") {
          const snap = isMurmur ? Math.sin(t * 55) * 0.018 * vNorm : 0;
          e.obj.scale.set(e.baseScale.x * (1 + snap), e.baseScale.y * (1 - vNorm * 0.04), e.baseScale.z * (1 + snap));
        }
      }
      // Subtle whole-heart apex torsion during ventricular systole
      groupRef.current.rotation.z = isVf ? Math.sin(t * 35) * 0.012 : -vNorm * 0.035;
    } else {
      const targetFill = Math.max(0, Math.min(1.35, BREATH_NOW.fill || 0));
      smoothFillRef.current += (targetFill - smoothFillRef.current) * Math.min(1, dt * 6.5);
      const f = smoothFillRef.current;

      for (const e of entries) {
        if (e.group === "rightLung" || e.group === "leftLung") {
          // Anatomical bilateral lobe expansion outward + downward diaphragmatic descent
          e.obj.scale.set(
            e.baseScale.x * (1 + f * 0.085),
            e.baseScale.y * (1 + f * 0.055),
            e.baseScale.z * (1 + f * 0.072)
          );
          e.obj.position.set(
            e.basePos.x,
            e.basePos.y - f * 0.012,
            e.basePos.z
          );
        } else if (e.group === "airways") {
          // Trachea & main bronchi stay anchored at top with minimal gentle tug
          e.obj.scale.set(e.baseScale.x * (1 + f * 0.012), e.baseScale.y, e.baseScale.z * (1 + f * 0.012));
        } else {
          // Pleura follows lobe envelope smoothly
          e.obj.scale.set(e.baseScale.x * (1 + f * 0.088), e.baseScale.y * (1 + f * 0.058), e.baseScale.z * (1 + f * 0.075));
        }
      }
      groupRef.current.position.y = -f * 0.03;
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
