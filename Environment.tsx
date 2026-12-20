import React, {useEffect, useMemo, useRef} from 'react';
import {useFrame} from '@react-three/fiber';
import {BallCollider, CuboidCollider, CylinderCollider, RigidBody} from '@react-three/rapier';
import * as THREE from 'three';
import {THEME, getConfig} from './constants';
import {createSeededRandom} from './utils/helper';

interface PropPlacement {
  x: number;
  z: number;
  scale: number;
  yaw: number;
  tiltX: number;
  tiltZ: number;
  tint: string;
}

function createGrassTexture(): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = THEME.grassBase;
    ctx.fillRect(0, 0, size, size);

    const rng = createSeededRandom(4099);
    // Soft sunlit meadow patches
    for (let i = 0; i < 65; i++) {
      const px = rng() * size;
      const py = rng() * size;
      const r = 18 + rng() * 52;
      const g = ctx.createRadialGradient(px, py, 2, px, py, r);
      const bright = rng() > 0.45;
      g.addColorStop(0, bright ? 'rgba(132, 188, 86, 0.24)' : 'rgba(62, 98, 42, 0.22)');
      g.addColorStop(1, 'rgba(93, 143, 68, 0)');
      ctx.fillStyle = g;
      ctx.fillRect(Math.max(0, px - r), Math.max(0, py - r), r * 2, r * 2);
    }

    // Fine grass speckles
    for (let i = 0; i < 9500; i++) {
      const x = rng() * size;
      const y = rng() * size;
      const w = 1 + rng() * 2;
      const h = 1 + rng() * 3;
      const pick = rng();
      ctx.fillStyle =
        pick < 0.35
          ? 'rgba(126, 179, 82, 0.55)'
          : pick < 0.7
            ? 'rgba(68, 108, 44, 0.5)'
            : 'rgba(155, 200, 96, 0.38)';
      ctx.fillRect(x, y, w, h);
    }

    // Tiny clover & blade strokes
    ctx.lineWidth = 1;
    for (let i = 0; i < 550; i++) {
      const x = rng() * size;
      const y = rng() * size;
      ctx.strokeStyle = rng() > 0.5 ? 'rgba(154, 204, 98, 0.45)' : 'rgba(56, 90, 38, 0.45)';
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + (rng() - 0.5) * 4, y - 4 - rng() * 6);
      ctx.stroke();
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(22, 22);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createStonePathTexture(): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, size, size);
    const rng = createSeededRandom(8211);
    const cx = size / 2;
    const cy = size / 2;

    // Outer mossy ring dirt halo
    const halo = ctx.createRadialGradient(cx, cy, size * 0.12, cx, cy, size * 0.48);
    halo.addColorStop(0, 'rgba(196, 184, 152, 0.58)');
    halo.addColorStop(0.55, 'rgba(166, 156, 128, 0.35)');
    halo.addColorStop(1, 'rgba(140, 148, 110, 0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(cx, cy, size * 0.48, 0, Math.PI * 2);
    ctx.fill();

    // Inner rune ring stones
    const stones = 24;
    for (let i = 0; i < stones; i++) {
      const a = (i / stones) * Math.PI * 2;
      const sx = cx + Math.cos(a) * size * 0.31;
      const sy = cy + Math.sin(a) * size * 0.31;
      ctx.save();
      ctx.translate(sx, sy);
      ctx.rotate(a);
      ctx.fillStyle = rng() > 0.5 ? '#c4beb2' : '#aba599';
      ctx.fillRect(-14, -9, 28, 18);
      ctx.strokeStyle = 'rgba(72, 68, 60, 0.45)';
      ctx.lineWidth = 2;
      ctx.strokeRect(-14, -9, 28, 18);
      ctx.restore();
    }

    // Center compass inlay
    ctx.strokeStyle = 'rgba(235, 226, 200, 0.6)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(cx, cy, size * 0.18, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(14, 165, 233, 0.25)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(cx, cy, size * 0.145, 0, Math.PI * 2);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function HazeWall({radius, height, color}: {radius: number; height: number; color: string}) {
  const texture = useMemo(() => {
    const c = document.createElement('canvas');
    c.width = 16;
    c.height = 256;
    const ctx = c.getContext('2d');
    if (ctx) {
      const gr = ctx.createLinearGradient(0, 256, 0, 0);
      const col = new THREE.Color(color);
      const r = Math.round(col.r * 255);
      const g = Math.round(col.g * 255);
      const b = Math.round(col.b * 255);
      gr.addColorStop(0, `rgba(${r}, ${g}, ${b}, 1)`);
      gr.addColorStop(0.55, `rgba(${r}, ${g}, ${b}, 0.28)`);
      gr.addColorStop(1, `rgba(${r}, ${g}, ${b}, 0)`);
      ctx.fillStyle = gr;
      ctx.fillRect(0, 0, 16, 256);
    }
    return new THREE.CanvasTexture(c);
  }, [color]);

  useEffect(() => () => texture.dispose(), [texture]);

  return (
    <mesh position={[0, height * 0.35, 0]}>
      <cylinderGeometry args={[radius, radius, height, 48, 1, true]} />
      <meshBasicMaterial map={texture} transparent side={THREE.DoubleSide} fog={false} depthWrite={false} />
    </mesh>
  );
}

function OakTree({x, z, scale, yaw, tiltX, tint}: PropPlacement) {
  const darkTint = useMemo(() => new THREE.Color(tint).multiplyScalar(0.84).getStyle(), [tint]);
  const lightTint = useMemo(() => new THREE.Color(tint).offsetHSL(0.02, 0.04, 0.07).getStyle(), [tint]);

  return (
    <RigidBody type="fixed" position={[x, 0, z]} colliders={false}>
      <CylinderCollider args={[2.0 * scale, 0.42 * scale]} position={[0, 2.0 * scale, 0]} />
      <group rotation={[tiltX, yaw, 0]} scale={[scale, scale, scale]}>
        {/* Trunk grounded at Y=0 */}
        <mesh position={[0, 1.9, 0]} castShadow receiveShadow>
          <cylinderGeometry args={[0.22, 0.44, 3.8, 7]} />
          <meshStandardMaterial color={THEME.bark} roughness={0.92} />
        </mesh>
        {/* Root flare */}
        <mesh position={[0, 0.22, 0]} receiveShadow>
          <cylinderGeometry args={[0.42, 0.68, 0.44, 7]} />
          <meshStandardMaterial color="#4a3323" roughness={0.95} />
        </mesh>
        {/* Branches */}
        <mesh position={[0.48, 3.1, 0]} rotation={[0, 0, -0.55]} castShadow>
          <cylinderGeometry args={[0.1, 0.19, 1.3, 6]} />
          <meshStandardMaterial color={THEME.bark} roughness={0.9} />
        </mesh>
        <mesh position={[-0.45, 3.0, 0.2]} rotation={[0.2, 0, 0.52]} castShadow>
          <cylinderGeometry args={[0.09, 0.17, 1.2, 6]} />
          <meshStandardMaterial color={THEME.bark} roughness={0.9} />
        </mesh>
        {/* Canopy cluster */}
        <group position={[0, 4.4, 0]}>
          <mesh castShadow receiveShadow>
            <dodecahedronGeometry args={[1.65, 1]} />
            <meshStandardMaterial color={tint} roughness={0.82} flatShading />
          </mesh>
          <mesh position={[-1.15, -0.35, 0.35]} scale={[0.82, 0.78, 0.82]} castShadow>
            <dodecahedronGeometry args={[1.4, 1]} />
            <meshStandardMaterial color={darkTint} roughness={0.84} flatShading />
          </mesh>
          <mesh position={[1.1, -0.3, -0.3]} scale={[0.85, 0.8, 0.8]} castShadow>
            <dodecahedronGeometry args={[1.38, 1]} />
            <meshStandardMaterial color={darkTint} roughness={0.84} flatShading />
          </mesh>
          <mesh position={[0.15, 0.95, 0.1]} scale={[0.86, 0.78, 0.86]} castShadow>
            <dodecahedronGeometry args={[1.28, 1]} />
            <meshStandardMaterial color={lightTint} roughness={0.78} flatShading />
          </mesh>
        </group>
      </group>
    </RigidBody>
  );
}

function PineTree({x, z, scale, yaw, tiltX, tint}: PropPlacement) {
  const midTint = useMemo(() => new THREE.Color(tint).offsetHSL(0.01, 0.03, 0.05).getStyle(), [tint]);
  const topTint = useMemo(() => new THREE.Color(tint).offsetHSL(0.02, 0.05, 0.1).getStyle(), [tint]);

  return (
    <RigidBody type="fixed" position={[x, 0, z]} colliders={false}>
      <CylinderCollider args={[2.2 * scale, 0.34 * scale]} position={[0, 2.2 * scale, 0]} />
      <group rotation={[tiltX, yaw, 0]} scale={[scale, scale, scale]}>
        {/* Trunk grounded at Y=0 */}
        <mesh position={[0, 2.2, 0]} castShadow receiveShadow>
          <cylinderGeometry args={[0.15, 0.34, 4.4, 6]} />
          <meshStandardMaterial color="#452f20" roughness={0.95} />
        </mesh>
        <mesh position={[0, 2.35, 0]} castShadow receiveShadow>
          <coneGeometry args={[1.75, 2.6, 6]} />
          <meshStandardMaterial color={tint} roughness={0.84} flatShading />
        </mesh>
        <mesh position={[0, 3.85, 0]} castShadow receiveShadow>
          <coneGeometry args={[1.38, 2.4, 6]} />
          <meshStandardMaterial color={midTint} roughness={0.82} flatShading />
        </mesh>
        <mesh position={[0, 5.25, 0]} castShadow receiveShadow>
          <coneGeometry args={[0.92, 2.1, 6]} />
          <meshStandardMaterial color={topTint} roughness={0.8} flatShading />
        </mesh>
      </group>
    </RigidBody>
  );
}

function BoulderProp({x, z, scale, yaw, tiltX, tiltZ, tint}: PropPlacement) {
  return (
    <RigidBody type="fixed" position={[x, 0, z]} colliders={false}>
      <BallCollider args={[1.05 * scale]} position={[0, 0.6 * scale, 0]} />
      <group rotation={[tiltX, yaw, tiltZ]} scale={[scale, scale * 0.72, scale * 0.9]}>
        <mesh position={[0, 0.85, 0]} castShadow receiveShadow>
          <icosahedronGeometry args={[1.22, 0]} />
          <meshStandardMaterial color={tint} roughness={0.88} flatShading />
        </mesh>
        <mesh position={[0.45, 0.45, 0.38]} scale={[0.56, 0.48, 0.6]} castShadow receiveShadow>
          <dodecahedronGeometry args={[1.0, 0]} />
          <meshStandardMaterial color={THEME.stoneDark} roughness={0.9} flatShading />
        </mesh>
        {/* Subtle moss cap */}
        <mesh position={[-0.1, 1.5, -0.05]} scale={[0.78, 0.25, 0.72]} receiveShadow>
          <dodecahedronGeometry args={[0.9, 0]} />
          <meshStandardMaterial color="#58843f" roughness={0.92} flatShading />
        </mesh>
      </group>
    </RigidBody>
  );
}

function StandingStone({x, z, scale, yaw, tiltZ}: PropPlacement) {
  return (
    <RigidBody type="fixed" position={[x, 0, z]} colliders={false}>
      <CuboidCollider args={[0.55 * scale, 2.1 * scale, 0.4 * scale]} position={[0, 2.1 * scale, 0]} />
      <group rotation={[0, yaw, tiltZ]} scale={[scale, scale, scale]}>
        <mesh position={[0, 0.28, 0]} castShadow receiveShadow>
          <boxGeometry args={[1.4, 0.56, 1.05]} />
          <meshStandardMaterial color="#7d7870" roughness={0.92} flatShading />
        </mesh>
        <mesh position={[0, 2.25, 0]} castShadow receiveShadow>
          <boxGeometry args={[0.95, 3.6, 0.62]} />
          <meshStandardMaterial color="#a6a196" roughness={0.85} flatShading />
        </mesh>
        <mesh position={[0, 4.25, 0]} rotation={[0, Math.PI / 4, 0]} castShadow>
          <coneGeometry args={[0.62, 0.75, 4]} />
          <meshStandardMaterial color="#969187" roughness={0.85} flatShading />
        </mesh>
        {/* Carved arcane glow inlay */}
        <mesh position={[0, 2.4, -0.32]}>
          <boxGeometry args={[0.14, 1.65, 0.04]} />
          <meshStandardMaterial color="#38bdf8" emissive="#0ea5e9" emissiveIntensity={1.6} toneMapped={false} />
        </mesh>
        <mesh position={[0, 2.4, 0.32]}>
          <boxGeometry args={[0.14, 1.65, 0.04]} />
          <meshStandardMaterial color="#38bdf8" emissive="#0ea5e9" emissiveIntensity={1.6} toneMapped={false} />
        </mesh>
      </group>
    </RigidBody>
  );
}

function InstancedWildflowers({count = 160, spread = 40}: {count?: number; spread?: number}) {
  const stemRef = useRef<THREE.InstancedMesh>(null);
  const bloomRef = useRef<THREE.InstancedMesh>(null);

  useEffect(() => {
    const stems = stemRef.current;
    const blooms = bloomRef.current;
    if (!stems || !blooms) return;
    const rng = createSeededRandom(3137);
    const dummy = new THREE.Object3D();
    const color = new THREE.Color();
    const palette = ['#fef08a', '#f9a8d4', '#f8fafc', '#bae6fd', '#fde68a'];

    for (let i = 0; i < count; i++) {
      const a = rng() * Math.PI * 2;
      const dist = 6 + Math.sqrt(rng()) * (spread - 6);
      const x = Math.cos(a) * dist;
      const z = Math.sin(a) * dist;
      const h = 0.28 + rng() * 0.28;

      dummy.position.set(x, h * 0.5, z);
      dummy.rotation.set((rng() - 0.5) * 0.2, rng() * Math.PI * 2, (rng() - 0.5) * 0.2);
      dummy.scale.set(1, h / 0.35, 1);
      dummy.updateMatrix();
      stems.setMatrixAt(i, dummy.matrix);

      dummy.position.set(x, h + 0.05, z);
      dummy.scale.setScalar(0.85 + rng() * 0.65);
      dummy.updateMatrix();
      blooms.setMatrixAt(i, dummy.matrix);
      color.set(palette[Math.floor(rng() * palette.length)]);
      blooms.setColorAt(i, color);
    }
    stems.instanceMatrix.needsUpdate = true;
    blooms.instanceMatrix.needsUpdate = true;
    if (blooms.instanceColor) blooms.instanceColor.needsUpdate = true;
  }, [count, spread]);

  return (
    <group>
      <instancedMesh ref={stemRef} args={[undefined, undefined, count]}>
        <cylinderGeometry args={[0.025, 0.035, 0.35, 4]} />
        <meshStandardMaterial color="#3c6e29" roughness={0.9} />
      </instancedMesh>
      <instancedMesh ref={bloomRef} args={[undefined, undefined, count]}>
        <octahedronGeometry args={[0.085, 0]} />
        <meshStandardMaterial color="#ffffff" roughness={0.65} />
      </instancedMesh>
    </group>
  );
}

function InstancedShrubs({items}: {items: PropPlacement[]}) {
  const ref = useRef<THREE.InstancedMesh>(null);
  useEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    const dummy = new THREE.Object3D();
    const color = new THREE.Color();
    items.forEach((p, i) => {
      dummy.position.set(p.x, 0.36 * p.scale, p.z);
      dummy.rotation.set(0, p.yaw, 0);
      dummy.scale.set(p.scale * 1.15, p.scale * 0.72, p.scale * 1.0);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
      color.set(p.tint);
      mesh.setColorAt(i, color);
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }, [items]);

  return (
    <instancedMesh ref={ref} args={[undefined, undefined, items.length]} castShadow receiveShadow>
      <dodecahedronGeometry args={[0.62, 1]} />
      <meshStandardMaterial color="#ffffff" roughness={0.86} flatShading />
    </instancedMesh>
  );
}

function DistantHills() {
  const hills = useMemo(() => {
    const rng = createSeededRandom(9941);
    const arr: Array<{x: number; z: number; sx: number; sy: number; sz: number; yaw: number; color: string}> = [];
    const count = 24;
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 + (rng() - 0.5) * 0.14;
      const dist = 76 + rng() * 16;
      const height = 10 + rng() * 14;
      arr.push({
        x: Math.cos(a) * dist,
        z: Math.sin(a) * dist,
        sx: 16 + rng() * 16,
        sy: height,
        sz: 12 + rng() * 10,
        yaw: a + Math.PI / 2,
        color: rng() > 0.5 ? '#6d9b66' : '#7b997a',
      });
    }
    return arr;
  }, []);

  return (
    <group>
      {hills.map((h, i) => (
        <mesh
          key={`hill-${i}`}
          position={[h.x, h.sy * 0.35 - 1.2, h.z]}
          rotation={[0, h.yaw, 0]}
          scale={[h.sx, h.sy, h.sz]}>
          <coneGeometry args={[1, 1.3, 6]} />
          <meshStandardMaterial color={h.color} roughness={0.95} flatShading />
        </mesh>
      ))}
    </group>
  );
}

function DriftingMotes({count = 56}: {count?: number}) {
  const ref = useRef<THREE.InstancedMesh>(null);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const data = useMemo(() => {
    const rng = createSeededRandom(5519);
    return Array.from({length: count}, () => ({
      x: (rng() - 0.5) * 60,
      y: 0.7 + rng() * 4.5,
      z: (rng() - 0.5) * 60,
      speed: 0.3 + rng() * 0.6,
      phase: rng() * Math.PI * 2,
      scale: 0.05 + rng() * 0.06,
    }));
  }, [count]);

  useFrame(({clock}) => {
    const mesh = ref.current;
    if (!mesh) return;
    const t = clock.elapsedTime;
    for (let i = 0; i < data.length; i++) {
      const m = data[i];
      dummy.position.set(
        m.x + Math.sin(t * m.speed + m.phase) * 1.4,
        m.y + Math.sin(t * m.speed * 1.3 + m.phase * 2) * 0.45,
        m.z + Math.cos(t * m.speed * 0.9 + m.phase) * 1.4,
      );
      const pulse = 0.75 + Math.sin(t * 2.2 + m.phase) * 0.35;
      dummy.scale.setScalar(m.scale * pulse);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
  });

  return (
    <instancedMesh ref={ref} args={[undefined, undefined, count]}>
      <octahedronGeometry args={[1, 0]} />
      <meshBasicMaterial color="#fef9c3" transparent opacity={0.72} />
    </instancedMesh>
  );
}

export const ValleyEnvironment = React.memo(function ValleyEnvironment() {
  const half = getConfig('worldHalfSize');
  const grassTex = useMemo(() => createGrassTexture(), []);
  const stoneRingTex = useMemo(() => createStonePathTexture(), []);

  useEffect(() => {
    return () => {
      grassTex.dispose();
      stoneRingTex.dispose();
    };
  }, [grassTex, stoneRingTex]);

  const props = useMemo(() => {
    const rng = createSeededRandom(202612);
    const oakTrees: PropPlacement[] = [];
    const pineTrees: PropPlacement[] = [];
    const boulders: PropPlacement[] = [];
    const stones: PropPlacement[] = [];
    const shrubs: PropPlacement[] = [];
    const placed: Array<{x: number; z: number; r: number}> = [{x: 0, z: 0, r: 9.5}];

    const canPlace = (x: number, z: number, r: number) => {
      for (const p of placed) {
        if (Math.hypot(x - p.x, z - p.z) < r + p.r) return false;
      }
      return true;
    };

    // Standing stones framing the central flat meadow
    const pillarCount = 6;
    for (let i = 0; i < pillarCount; i++) {
      const a = (i / pillarCount) * Math.PI * 2 + 0.25;
      const dist = 21 + (i % 2) * 3;
      const x = Math.cos(a) * dist;
      const z = Math.sin(a) * dist;
      stones.push({
        x,
        z,
        scale: 0.92 + rng() * 0.22,
        yaw: -a + Math.PI / 2,
        tiltX: 0,
        tiltZ: (rng() - 0.5) * 0.06,
        tint: THEME.stoneLight,
      });
      placed.push({x, z, r: 2.2});
    }

    // Perimeter forest framing the flat open valley (dense & lush)
    const oakPalette = ['#3f7a2c', '#4c8c33', '#366b27', '#5c993a'];
    const pinePalette = ['#23542d', '#1e4a2b', '#2b6132'];
    const rockPalette = ['#8f8a80', '#7e7970', '#9c968b'];
    const shrubPalette = ['#3e732a', '#4f8536', '#336123'];

    for (let i = 0; i < 160; i++) {
      const a = rng() * Math.PI * 2;
      const dist = 16 + Math.pow(rng(), 0.72) * (half + 14 - 16);
      const x = Math.cos(a) * dist;
      const z = Math.sin(a) * dist;
      const isOuter = dist > half - 2;
      const kindRoll = rng();

      if (kindRoll < 0.42) {
        const r = isOuter ? 2.6 : 2.3;
        if (!canPlace(x, z, r)) continue;
        oakTrees.push({
          x,
          z,
          scale: (isOuter ? 1.05 : 0.85) + rng() * 0.42,
          yaw: rng() * Math.PI * 2,
          tiltX: (rng() - 0.5) * 0.05,
          tiltZ: 0,
          tint: oakPalette[Math.floor(rng() * oakPalette.length)],
        });
        placed.push({x, z, r});
      } else if (kindRoll < 0.76) {
        const r = 2.0;
        if (!canPlace(x, z, r)) continue;
        pineTrees.push({
          x,
          z,
          scale: (isOuter ? 1.15 : 0.9) + rng() * 0.5,
          yaw: rng() * Math.PI * 2,
          tiltX: (rng() - 0.5) * 0.04,
          tiltZ: 0,
          tint: pinePalette[Math.floor(rng() * pinePalette.length)],
        });
        placed.push({x, z, r});
      } else if (boulders.length < 24 && dist < half + 3) {
        const r = 1.75;
        if (!canPlace(x, z, r)) continue;
        boulders.push({
          x,
          z,
          scale: 0.72 + rng() * 0.95,
          yaw: rng() * Math.PI * 2,
          tiltX: (rng() - 0.5) * 0.14,
          tiltZ: (rng() - 0.5) * 0.14,
          tint: rockPalette[Math.floor(rng() * rockPalette.length)],
        });
        placed.push({x, z, r});
      }
    }

    // Scattered low bushes for meadow fullness
    for (let i = 0; i < 48; i++) {
      const a = rng() * Math.PI * 2;
      const dist = 10 + rng() * (half - 10);
      const x = Math.cos(a) * dist;
      const z = Math.sin(a) * dist;
      shrubs.push({
        x,
        z,
        scale: 0.72 + rng() * 0.65,
        yaw: rng() * Math.PI * 2,
        tiltX: 0,
        tiltZ: 0,
        tint: shrubPalette[Math.floor(rng() * shrubPalette.length)],
      });
    }

    // A few mid-arena stones for cover and visual rhythm
    const innerStoneCoords = [
      [11, -9, 1.05],
      [-12, 8, 1.15],
      [14, 12, 0.95],
      [-14, -13, 1.2],
    ];
    innerStoneCoords.forEach(([x, z, s], idx) => {
      boulders.push({
        x,
        z,
        scale: s,
        yaw: idx * 1.4,
        tiltX: 0.05,
        tiltZ: -0.04,
        tint: rockPalette[idx % rockPalette.length],
      });
    });

    return {oakTrees, pineTrees, boulders, stones, shrubs};
  }, [half]);

  return (
    <group>
      {/* Flat sunlit valley floor with thick Rapier box collider (top surface strictly at Y = 0) */}
      <RigidBody type="fixed" friction={1} name="ground" colliders={false}>
        <CuboidCollider args={[95, 0.5, 95]} position={[0, -0.5, 0]} friction={0} />
        <mesh position={[0, -0.5, 0]} receiveShadow>
          <boxGeometry args={[190, 1, 190]} />
          <meshStandardMaterial map={grassTex} roughness={0.94} metalness={0} />
        </mesh>
      </RigidBody>

      {/* Center ancient clearing stone ring (slightly raised to avoid z-fighting) */}
      <mesh position={[0, 0.015, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[18, 18]} />
        <meshStandardMaterial map={stoneRingTex} transparent roughness={0.9} depthWrite={false} />
      </mesh>

      {/* Four invisible perimeter walls keeping player & enemies inside the open valley */}
      <RigidBody type="fixed" colliders={false}>
        <CuboidCollider args={[half + 2, 5, 1]} position={[0, 5, -half]} />
        <CuboidCollider args={[half + 2, 5, 1]} position={[0, 5, half]} />
        <CuboidCollider args={[1, 5, half + 2]} position={[-half, 5, 0]} />
        <CuboidCollider args={[1, 5, half + 2]} position={[half, 5, 0]} />
      </RigidBody>

      {/* Low wooden boundary stones / trail cairns softly marking playable edge */}
      {props.stones.map((p, i) => (
        <StandingStone key={`stone-${i}`} {...p} />
      ))}
      {props.oakTrees.map((p, i) => (
        <OakTree key={`oak-${i}`} {...p} />
      ))}
      {props.pineTrees.map((p, i) => (
        <PineTree key={`pine-${i}`} {...p} />
      ))}
      {props.boulders.map((p, i) => (
        <BoulderProp key={`rock-${i}`} {...p} />
      ))}
      <InstancedShrubs items={props.shrubs} />
      <InstancedWildflowers count={160} spread={half - 2} />
      <DistantHills />
      <DriftingMotes count={56} />
      <HazeWall radius={88} height={26} color={THEME.fog} />
    </group>
  );
});
