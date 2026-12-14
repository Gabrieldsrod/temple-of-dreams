"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { Dices, X } from "lucide-react";
import {
  buildThreeDieMesh,
  simulateDiceThrow,
  type PhysicsDieSpec,
} from "@/lib/dice-physics-sim";
import { parseFormulaSides } from "@/lib/polyhedron-3d";
import { Badge } from "@/components/ui/badge";

export interface ActiveDiceRollVisual {
  rollId: number;
  phase: "rolling" | "landed";
  formula: string;
  total?: number;
  rolls?: number[];
  kept?: number[];
  modifier?: number;
  isCriticalSuccess?: boolean;
  isCriticalFailure?: boolean;
}

interface DiceRoller3DOverlayProps {
  roll: ActiveDiceRollVisual;
  onSettled?: () => void;
  onDismiss: () => void;
}

export function DiceRoller3DOverlay({
  roll,
  onSettled,
  onDismiss,
}: DiceRoller3DOverlayProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const onSettledRef = useRef(onSettled);
  const onDismissRef = useRef(onDismiss);
  const [settled, setSettled] = useState(false);

  useEffect(() => {
    onSettledRef.current = onSettled;
  }, [onSettled]);

  useEffect(() => {
    onDismissRef.current = onDismiss;
  }, [onDismiss]);

  // Allow dismissing with Escape once settled
  useEffect(() => {
    if (!settled) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        onDismissRef.current();
      }
    }
    window.addEventListener("keydown", onKeyDown);
    const timer = window.setTimeout(() => {
      onDismissRef.current();
    }, 4200);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.clearTimeout(timer);
    };
  }, [settled]);

  const { count, sides } = parseFormulaSides(roll.formula);
  const isPercentile = sides === 100;
  const totalRolledCount = Math.max(1, roll.rolls?.length ?? count);
  const maxVisualLogicalDice = isPercentile ? 6 : 12;
  const visibleLogicalCount = Math.min(maxVisualLogicalDice, totalRolledCount);
  const hiddenExtraDice = Math.max(0, totalRolledCount - visibleLogicalCount);
  const isCrit = roll.isCriticalSuccess === true;
  const isFumble = roll.isCriticalFailure === true;

  // Build physics specs once authoritative server rolls arrive (phase === "landed")
  const physicsSpecs = useMemo<PhysicsDieSpec[] | null>(() => {
    if (roll.phase !== "landed" || !roll.rolls || roll.rolls.length === 0) {
      return null;
    }

    const keptRemaining = new Map<number, number>();
    const hasKeepSubset =
      Array.isArray(roll.kept) && roll.kept.length < roll.rolls.length;
    if (hasKeepSubset && roll.kept) {
      for (const k of roll.kept) {
        keptRemaining.set(k, (keptRemaining.get(k) ?? 0) + 1);
      }
    }

    const specs: PhysicsDieSpec[] = [];
    for (let idx = 0; idx < visibleLogicalCount; idx += 1) {
      const val = roll.rolls[idx] ?? 1;
      let isDiscarded = false;
      if (hasKeepSubset) {
        const rem = keptRemaining.get(val) ?? 0;
        if (rem > 0) {
          keptRemaining.set(val, rem - 1);
        } else {
          isDiscarded = true;
        }
      }

      if (isPercentile) {
        specs.push(
          {
            id: `${roll.rollId}-${idx}-tens`,
            meshSides: 10,
            labelMode: "percentile-tens",
            targetValue: val,
            isDiscarded,
            isCrit: false,
            isFumble: false,
          },
          {
            id: `${roll.rollId}-${idx}-ones`,
            meshSides: 10,
            labelMode: "percentile-ones",
            targetValue: val,
            isDiscarded,
            isCrit: false,
            isFumble: false,
          },
        );
      } else {
        specs.push({
          id: `${roll.rollId}-${idx}`,
          meshSides: sides,
          labelMode: "standard",
          targetValue: val,
          isDiscarded,
          isCrit: isCrit && !isDiscarded && val === 20,
          isFumble: isFumble && !isDiscarded && val === 1,
        });
      }
    }
    return specs;
  }, [
    roll.phase,
    roll.rolls,
    roll.kept,
    roll.rollId,
    visibleLogicalCount,
    isPercentile,
    sides,
    isCrit,
    isFumble,
  ]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container || !physicsSpecs) return;

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;
    const aspect = width / Math.max(1, height);

    // 1. Pre-simulate rigid-body physics (Cannon-es) and map landed faces to server rolls
    const sim = simulateDiceThrow(physicsSpecs, roll.rollId, aspect);

    // 2. Setup transparent Three.js WebGL scene over the campaign table (Roll20 style)
    const scene = new THREE.Scene();

    const camera = new THREE.PerspectiveCamera(38, aspect, 0.5, 100);
    camera.position.set(0, 21.5, 5.8);
    camera.lookAt(0, 0, 0.3);

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: true,
      powerPreference: "high-performance",
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    renderer.setClearColor(0x000000, 0);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;

    container.innerHTML = "";
    container.appendChild(renderer.domElement);

    // Warm sanctuary 3-point lighting
    const ambient = new THREE.AmbientLight(0xfff4e0, 1.15);
    scene.add(ambient);

    const hemi = new THREE.HemisphereLight(0xffeac8, 0x1a1612, 0.85);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xfff2d6, 2.5);
    keyLight.position.set(-7, 23, 8);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.width = 2048;
    keyLight.shadow.mapSize.height = 2048;
    keyLight.shadow.camera.near = 4;
    keyLight.shadow.camera.far = 42;
    const shadowExtent = 16;
    keyLight.shadow.camera.left = -shadowExtent;
    keyLight.shadow.camera.right = shadowExtent;
    keyLight.shadow.camera.top = shadowExtent;
    keyLight.shadow.camera.bottom = -shadowExtent;
    keyLight.shadow.bias = -0.0005;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0xc9973e, 0.95);
    rimLight.position.set(10, 11, -9);
    scene.add(rimLight);

    // Transparent shadow-catching table plane at y = 0 so real shadows fall onto the UI!
    const floorGeom = new THREE.PlaneGeometry(50, 50);
    const floorMat = new THREE.ShadowMaterial({
      color: 0x050403,
      opacity: 0.5,
    });
    const floorMesh = new THREE.Mesh(floorGeom, floorMat);
    floorMesh.rotation.x = -Math.PI / 2;
    floorMesh.position.y = 0;
    floorMesh.receiveShadow = true;
    scene.add(floorMesh);

    // Build 3D dice meshes
    const builtDice = sim.dice.map((simDie) => {
      const built = buildThreeDieMesh(simDie);
      scene.add(built.mesh3d);
      return {
        ...built,
        simDie,
      };
    });

    const handleResize = () => {
      if (!container) return;
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || window.innerHeight;
      camera.aspect = w / Math.max(1, h);
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener("resize", handleResize);

    // 3. Playback recorded 60Hz rigid-body physics frames with sub-frame lerp/slerp
    let rafId = 0;
    let settledTriggered = false;
    let startTime: number | null = null;
    const posA = new THREE.Vector3();
    const posB = new THREE.Vector3();
    const quatA = new THREE.Quaternion();
    const quatB = new THREE.Quaternion();

    const animate = (now: number) => {
      if (startTime === null) {
        startTime = now;
      }
      const elapsedSec = Math.max(0, (now - startTime) / 1000);
      const exactFrame = Math.max(0, elapsedSec / sim.dt);
      const maxIdx = Math.max(0, sim.frameCount - 1);
      const idxA = Math.max(0, Math.min(maxIdx, Math.floor(exactFrame)));
      const idxB = Math.max(0, Math.min(maxIdx, idxA + 1));
      const alpha = Math.max(0, Math.min(1, exactFrame - idxA));

      for (const item of builtDice) {
        const frames = item.simDie.frames;
        if (frames.length === 0) continue;
        const fA = frames[Math.max(0, Math.min(idxA, frames.length - 1))];
        const fB = frames[Math.max(0, Math.min(idxB, frames.length - 1))];
        if (!fA || !fB) continue;

        posA.set(fA.x, fA.y, fA.z);
        posB.set(fB.x, fB.y, fB.z);
        item.mesh3d.position.lerpVectors(posA, posB, alpha);

        quatA.set(fA.qx, fA.qy, fA.qz, fA.qw);
        quatB.set(fB.qx, fB.qy, fB.qz, fB.qw);
        item.mesh3d.quaternion.slerpQuaternions(quatA, quatB, alpha);
      }

      if (exactFrame >= maxIdx && !settledTriggered) {
        settledTriggered = true;

        // Reveal discarded dimming & crit/fumble glow ONLY after physics stops (zero spoiler!)
        for (const item of builtDice) {
          const { isDiscarded, isCrit: dieCrit, isFumble: dieFumble } =
            item.simDie.spec;
          if (isDiscarded) {
            item.material.transparent = true;
            item.material.opacity = 0.42;
            item.material.color.setHex(0x6e665c);
          } else if (dieCrit) {
            item.material.emissive.setHex(0x5c3e09);
            item.material.emissiveIntensity = 0.85;
          } else if (dieFumble) {
            item.material.emissive.setHex(0x541010);
            item.material.emissiveIntensity = 0.85;
          }
        }

        setSettled(true);
        onSettledRef.current?.();
      }

      renderer.render(scene, camera);

      if (!settledTriggered) {
        rafId = window.requestAnimationFrame(animate);
      } else {
        // Render one extra crisp settled frame after material highlights update
        renderer.render(scene, camera);
      }
    };

    rafId = window.requestAnimationFrame(animate);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener("resize", handleResize);
      for (const item of builtDice) {
        scene.remove(item.mesh3d);
        item.dispose();
      }
      scene.remove(floorMesh);
      floorGeom.dispose();
      floorMat.dispose();
      renderer.dispose();
      if (renderer.domElement.parentElement === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [physicsSpecs, roll.rollId]);

  const modText =
    typeof roll.modifier === "number" && roll.modifier !== 0
      ? roll.modifier > 0
        ? ` + ${roll.modifier}`
        : ` - ${Math.abs(roll.modifier)}`
      : "";

  return (
    <div
      role="dialog"
      aria-label="Mesa de rolagem de dados 3D"
      onClick={settled ? onDismiss : undefined}
      className="fixed inset-0 z-50 select-none"
    >
      {/* Fullscreen transparent WebGL canvas over the campaign table */}
      <div ref={mountRef} className="absolute inset-0 w-full h-full" />

      {/* Subtle top pill while rolling so the table view stays completely unobstructed */}
      {!settled && (
        <div className="pointer-events-none absolute top-16 left-1/2 -translate-x-1/2 px-3.5 py-1.5 rounded-[2px] bg-surface-container/95 border border-outline-variant flex items-center gap-2">
          <Dices className="h-3.5 w-3.5 text-primary animate-spin" aria-hidden="true" />
          <span className="font-mono text-xs text-on-surface">
            Rolando {roll.formula}...
          </span>
        </div>
      )}

      {/* Roll20-style compact result banner docked at the bottom once dice settle on the table */}
      {settled && (
        <div
          onClick={(e) => e.stopPropagation()}
          className="absolute bottom-6 left-1/2 -translate-x-1/2 w-[calc(100%-2rem)] max-w-md bg-surface-container border border-outline rounded-[4px] px-5 py-3.5 flex items-center justify-between gap-4"
        >
          <div className="flex flex-col gap-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-[11px] uppercase tracking-wider text-primary">
                {roll.formula}
              </span>
              {isCrit && (
                <Badge variant="default">ACERTO CRÍTICO • 20 NATURAL</Badge>
              )}
              {isFumble && (
                <Badge variant="destructive">FALHA CRÍTICA • 1 NATURAL</Badge>
              )}
            </div>
            <p className="font-mono text-xs text-on-surface-variant tabular-nums truncate">
              Dados: [{(roll.rolls ?? []).join(", ")}]{modText}
              {hiddenExtraDice > 0 ? ` (+${hiddenExtraDice} dados)` : ""}
            </p>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <div className="flex flex-col items-end">
              <span className="font-mono text-[10px] uppercase text-on-surface-variant">
                Total
              </span>
              <span className="font-mono text-2xl font-semibold text-primary tabular-nums leading-none">
                {roll.total}
              </span>
            </div>

            <button
              type="button"
              onClick={onDismiss}
              className="p-1.5 text-on-surface-variant hover:text-on-surface border border-outline-variant rounded-[2px] bg-surface cursor-pointer transition-colors"
              aria-label="Limpar dados da mesa"
              title="Limpar dados da mesa (Esc)"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
