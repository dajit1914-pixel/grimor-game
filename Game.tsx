import {Canvas, useFrame, useThree} from '@react-three/fiber';
import {Html} from '@react-three/drei';
import {Bloom, EffectComposer} from '@react-three/postprocessing';
import {CapsuleCollider, Physics, type RapierRigidBody, RigidBody} from '@react-three/rapier';
import type {MutableRefObject} from 'react';
import React, {Component, Suspense, useCallback, useEffect, useMemo, useRef, useState} from 'react';
import * as THREE from 'three';
import {HumanoidCharacter} from './components/HumanoidCharacter';
import {THEME, TOTAL_TRIALS, getConfig} from './constants';
import {ValleyEnvironment} from './Environment';
import {InputSnapshot, useInput} from './input';
import {approach, shapeStick, type TouchState} from './TouchControls';
import {EnemyArchetype, EnemyDescriptor, HudSnapshot} from './types';
import {GameState, gameAudio, isBodyAlive, toVec3, usePageVisibility} from  './utils/helper';

declare interface PlaygroundWindow extends Window {
  __PLAYGROUND_RENDER_ON_CAPTURE__?: boolean;
  __PLAYGROUND_WRAP_WEBGL_RENDERER__?: unknown;
}

const MAX_FIRE_BOLTS = 16;
const MAX_ENEMY_ORBS = 18;
const MAX_WATER_VORTICES = 5;
const MAX_PARTICLES = 180;
const PLAYER_SPAWN: [number, number, number] = [0, 0, 6];
const PLAYER_EYE_HEIGHT = 1.45;
const MOVE_EPSILON_SQ = 1e-4;

// Pre-allocated scratch math objects (zero allocations in useFrame)
const _moveDir = new THREE.Vector3();
const _camDesired = new THREE.Vector3();
const _camLookAt = new THREE.Vector3();
const _camFwd = new THREE.Vector3();
const _camRight = new THREE.Vector3();
const _tmpPos = new THREE.Vector3();
const _tmpTarget = new THREE.Vector3();
const _sunFocus = new THREE.Vector3();
const _sunFwd = new THREE.Vector3();
const _dummyObj = new THREE.Object3D();
const _tmpColor = new THREE.Color();

interface EnemyRuntime {
  id: number;
  type: EnemyArchetype;
  hp: number;
  maxHp: number;
  radius: number;
  height: number;
  speed: number;
  damage: number;
  scoreValue: number;
  pos: THREE.Vector3;
  rotY: number;
  alive: boolean;
  liftY: number;
  drenchedTimer: number;
  staggerTimer: number;
  flashTimer: number;
  knockVx: number;
  knockVz: number;
  attackCooldown: number;
  windupTimer: number;
  windupMax: number;
  slamRadius: number;
  slamActivePos: THREE.Vector3;
  isAttacking: boolean;
  groupRef: THREE.Group | null;
  ringRef: THREE.Mesh | null;
  bodyMatRef: THREE.MeshStandardMaterial | null;
  shadowRef: THREE.Mesh | null;
}

interface FireBoltData {
  active: boolean;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  life: number;
  targetId: number | null;
  groupRef: THREE.Group | null;
}

interface EnemyOrbData {
  active: boolean;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  life: number;
  damage: number;
  meshRef: THREE.Mesh | null;
}

interface WaterVortexData {
  active: boolean;
  center: THREE.Vector3;
  targetId: number | null;
  elapsed: number;
  duration: number;
  tickTimer: number;
  smashed: boolean;
  rootRef: THREE.Group | null;
  ringGlyphRef: THREE.Mesh | null;
  columnsRef: THREE.Group | null;
  ribbonsRef: THREE.Group | null;
  orbsRef: THREE.Group | null;
  splashRingRef: THREE.Mesh | null;
}

interface ParticleData {
  active: boolean;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  life: number;
  maxLife: number;
  size: number;
  gravity: number;
  color: THREE.Color;
}

interface PlayerSpellVisual {
  bookMode: 'idle' | 'fire' | 'water';
  castTimer: number;
  targetDir: THREE.Vector3;
  bookWorldPos: THREE.Vector3;
}

function buildTrialEnemies(trial: number): EnemyDescriptor[] {
  const clamped = Math.max(1, Math.min(TOTAL_TRIALS, trial));
  if (clamped === 1) {
    return [
      {id: 101, type: 'sentinel', spawnPos: [-6.5, 0, -9], maxHp: 95, radius: 1.05, height: 2.8, speed: 3.4, damage: 14, scoreValue: 180},
      {id: 102, type: 'sentinel', spawnPos: [7.0, 0, -10.5], maxHp: 95, radius: 1.05, height: 2.8, speed: 3.6, damage: 14, scoreValue: 180},
      {id: 103, type: 'sentinel', spawnPos: [0, 0, -15.5], maxHp: 110, radius: 1.1, height: 3.0, speed: 3.3, damage: 16, scoreValue: 220},
    ];
  }
  if (clamped === 2) {
    return [
      {id: 201, type: 'sentinel', spawnPos: [-9, 0, -9], maxHp: 115, radius: 1.05, height: 2.9, speed: 3.8, damage: 16, scoreValue: 210},
      {id: 202, type: 'sentinel', spawnPos: [9.5, 0, -9.5], maxHp: 115, radius: 1.05, height: 2.9, speed: 3.8, damage: 16, scoreValue: 210},
      {id: 203, type: 'stalker', spawnPos: [-5.5, 0, -17], maxHp: 85, radius: 0.72, height: 2.1, speed: 4.5, damage: 13, scoreValue: 240},
      {id: 204, type: 'stalker', spawnPos: [6, 0, -16.5], maxHp: 85, radius: 0.72, height: 2.1, speed: 4.6, damage: 13, scoreValue: 240},
      {id: 205, type: 'sentinel', spawnPos: [0, 0, -21], maxHp: 130, radius: 1.12, height: 3.0, speed: 3.6, damage: 18, scoreValue: 260},
    ];
  }
  return [
    {id: 301, type: 'warden', spawnPos: [0, 0, -15], maxHp: 300, radius: 1.65, height: 4.2, speed: 3.2, damage: 22, scoreValue: 750},
    {id: 302, type: 'sentinel', spawnPos: [-11, 0, -11], maxHp: 120, radius: 1.05, height: 2.9, speed: 3.9, damage: 16, scoreValue: 240},
    {id: 303, type: 'sentinel', spawnPos: [11, 0, -11], maxHp: 120, radius: 1.05, height: 2.9, speed: 3.9, damage: 16, scoreValue: 240},
    {id: 304, type: 'stalker', spawnPos: [0, 0, -24], maxHp: 95, radius: 0.72, height: 2.1, speed: 4.8, damage: 14, scoreValue: 280},
  ];
}

function getEnemyLabel(type: EnemyArchetype): string {
  if (type === 'warden') return 'Monolith Warden';
  if (type === 'stalker') return 'Ember Stalker';
  return 'Crag Sentinel';
}

/** Articulated small leather-bound floating Grimoire that drifts beside the mage and opens to cast. */
function FloatingGrimoire({
  spellStateRef,
  enabled,
}: {
  spellStateRef: MutableRefObject<PlayerSpellVisual>;
  enabled: boolean;
}) {
  const rootRef = useRef<THREE.Group>(null);
  const leftCoverRef = useRef<THREE.Group>(null);
  const rightCoverRef = useRef<THREE.Group>(null);
  const haloRef = useRef<THREE.Mesh>(null);
  const pageMatRef = useRef<THREE.MeshStandardMaterial>(null);
  const haloMatRef = useRef<THREE.MeshBasicMaterial>(null);
  const lightRef = useRef<THREE.PointLight>(null);
  const openAmtRef = useRef(0.28);

  useFrame(({clock}, delta) => {
    const root = rootRef.current;
    if (!root) return;
    if (!enabled) return;
    const dt = Math.min(delta, 0.1);
    const t = clock.elapsedTime;
    const s = spellStateRef.current;

    const isCasting = s.castTimer > 0;
    const targetX = isCasting ? 0.56 : 0.78;
    const targetY = (isCasting ? 1.68 : 1.56) + Math.sin(t * 2.8) * 0.09;
    const targetZ = isCasting ? -0.88 : -0.14;

    root.position.x = approach(root.position.x, targetX, 11, dt);
    root.position.y = approach(root.position.y, targetY, 11, dt);
    root.position.z = approach(root.position.z, targetZ, 11, dt);

    // Tilt forward when casting so pages face the spell target
    const targetPitch = isCasting ? -0.45 : -0.2 + Math.sin(t * 1.9) * 0.06;
    const targetRoll = isCasting ? 0.0 : -0.18 + Math.cos(t * 2.1) * 0.06;
    root.rotation.x = approach(root.rotation.x, targetPitch, 10, dt);
    root.rotation.z = approach(root.rotation.z, targetRoll, 10, dt);
    root.rotation.y = Math.sin(t * 1.6) * (isCasting ? 0.05 : 0.14);

    // Open book covers wide when casting Fire or Water
    const targetOpen = isCasting ? 1.28 : 0.3 + Math.sin(t * 2.4) * 0.05;
    openAmtRef.current = approach(openAmtRef.current, targetOpen, 14, dt);
    if (leftCoverRef.current) leftCoverRef.current.rotation.z = openAmtRef.current;
    if (rightCoverRef.current) rightCoverRef.current.rotation.z = -openAmtRef.current;

    const colorHex =
      s.bookMode === 'water'
        ? '#38bdf8'
        : s.bookMode === 'fire'
          ? '#fb923c'
          : '#93c5fd';
    const glowInt = isCasting ? 2.6 : 0.9;

    if (pageMatRef.current) {
      pageMatRef.current.emissive.set(colorHex);
      pageMatRef.current.emissiveIntensity = glowInt * 0.65;
    }
    if (haloMatRef.current) {
      haloMatRef.current.color.set(colorHex);
      haloMatRef.current.opacity = isCasting ? 0.85 : 0.38;
    }
    if (haloRef.current) {
      haloRef.current.rotation.z += dt * (isCasting ? 4.5 : 1.1);
      const scale = isCasting ? 1.35 + Math.sin(t * 14) * 0.12 : 0.88;
      haloRef.current.scale.setScalar(scale);
    }
    if (lightRef.current) {
      lightRef.current.color.set(colorHex);
      lightRef.current.intensity = isCasting ? 18 : 2.5;
    }

    root.getWorldPosition(s.bookWorldPos);
  });

  return (
    <group ref={rootRef} position={[0.78, 1.56, -0.14]}>
      {/* Central golden spine */}
      <mesh castShadow>
        <boxGeometry args={[0.06, 0.05, 0.44]} />
        <meshStandardMaterial color="#b45309" metalness={0.5} roughness={0.35} />
      </mesh>
      {/* Left cover & glowing page */}
      <group ref={leftCoverRef} position={[-0.03, 0, 0]}>
        <mesh position={[-0.14, 0, 0]} castShadow>
          <boxGeometry args={[0.28, 0.035, 0.42]} />
          <meshStandardMaterial color="#4c1d45" roughness={0.65} />
        </mesh>
        <mesh position={[-0.13, 0.025, 0]}>
          <boxGeometry args={[0.24, 0.022, 0.36]} />
          <meshStandardMaterial
            ref={pageMatRef}
            color="#fef9e7"
            emissive="#93c5fd"
            emissiveIntensity={0.6}
            roughness={0.45}
          />
        </mesh>
      </group>
      {/* Right cover & glowing page */}
      <group ref={rightCoverRef} position={[0.03, 0, 0]}>
        <mesh position={[0.14, 0, 0]} castShadow>
          <boxGeometry args={[0.28, 0.035, 0.42]} />
          <meshStandardMaterial color="#4c1d45" roughness={0.65} />
        </mesh>
        <mesh position={[0.13, 0.025, 0]}>
          <boxGeometry args={[0.24, 0.022, 0.36]} />
          <meshStandardMaterial
            color="#fef9e7"
            emissive="#bae6fd"
            emissiveIntensity={0.6}
            roughness={0.45}
          />
        </mesh>
      </group>
      {/* Corner brass trim */}
      <mesh position={[0, -0.02, -0.22]}>
        <boxGeometry args={[0.09, 0.05, 0.04]} />
        <meshStandardMaterial color="#fbbf24" metalness={0.7} roughness={0.25} />
      </mesh>
      {/* Orbiting arcane halo beneath the floating spellbook */}
      <mesh ref={haloRef} position={[0, -0.18, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.36, 0.018, 6, 24]} />
        <meshBasicMaterial ref={haloMatRef} color="#93c5fd" transparent opacity={0.4} />
      </mesh>
      <pointLight ref={lightRef} color="#93c5fd" intensity={2.5} distance={7} decay={1.6} />
    </group>
  );
}

/** Articulated Mage visual shell layered onto HumanoidCharacter with robe, hood, and scarf. */
function MageVisual({
  state,
  dashActive,
}: {
  state: 'idle' | 'walk' | 'run' | 'action';
  dashActive: boolean;
}) {
  return (
    <group>
      <HumanoidCharacter
        state={state}
        skinColor="#f8d4b4"
        clothesColor={dashActive ? '#38bdf8' : '#1d4ed8'}
        pantsColor="#1e293b"
      />
      {/* Robe lower skirt (grounded clearance above feet) */}
      <mesh position={[0, 0.56, 0]} castShadow>
        <cylinderGeometry args={[0.27, 0.42, 0.72, 10]} />
        <meshStandardMaterial color={dashActive ? '#0ea5e9' : '#1e40af'} roughness={0.72} />
      </mesh>
      {/* Golden sash belt */}
      <mesh position={[0, 0.9, 0]}>
        <cylinderGeometry args={[0.285, 0.285, 0.1, 10]} />
        <meshStandardMaterial color="#f59e0b" metalness={0.45} roughness={0.35} />
      </mesh>
      {/* Shoulder mantle */}
      <mesh position={[0, 1.48, 0]} castShadow>
        <cylinderGeometry args={[0.26, 0.44, 0.24, 10]} />
        <meshStandardMaterial color="#0f766e" roughness={0.68} />
      </mesh>
      {/* Pointed arcane wizard hat */}
      <group position={[0, 1.98, 0]}>
        <mesh castShadow>
          <cylinderGeometry args={[0.42, 0.46, 0.06, 12]} />
          <meshStandardMaterial color="#1e3a8a" roughness={0.72} />
        </mesh>
        <mesh position={[0, 0.32, 0.05]} rotation={[0.14, 0, 0]} castShadow>
          <coneGeometry args={[0.26, 0.68, 10]} />
          <meshStandardMaterial color="#1d4ed8" roughness={0.68} />
        </mesh>
        <mesh position={[0, 0.06, 0]}>
          <cylinderGeometry args={[0.26, 0.27, 0.07, 10]} />
          <meshStandardMaterial color="#fbbf24" metalness={0.5} roughness={0.3} />
        </mesh>
      </group>
      {/* Bright glowing eyes facing -Z so front orientation is unmistakable */}
      <mesh position={[-0.08, 1.82, -0.19]}>
        <sphereGeometry args={[0.032, 8, 8]} />
        <meshBasicMaterial color="#e0f2fe" />
      </mesh>
      <mesh position={[0.08, 1.82, -0.19]}>
        <sphereGeometry args={[0.032, 8, 8]} />
        <meshBasicMaterial color="#e0f2fe" />
      </mesh>
    </group>
  );
}

/** Enemy 3D mesh builder for Crag Sentinel, Ember Stalker, and Monolith Warden boss. */
function EnemyVisual({
  enemy,
  showHudLabel,
}: {
  enemy: EnemyRuntime;
  showHudLabel: boolean;
}) {
  const isWarden = enemy.type === 'warden';
  const isStalker = enemy.type === 'stalker';
  const baseColor = isWarden ? '#57534e' : isStalker ? '#4c1d95' : '#6b7280';
  const coreColor = isWarden ? '#c084fc' : isStalker ? '#fb923c' : '#a3e635';
  const hpPct = Math.max(0, Math.min(100, (enemy.hp / enemy.maxHp) * 100));

  return (
    <group
      ref={(el) => {
        enemy.groupRef = el;
      }}
      position={[enemy.pos.x, 0, enemy.pos.z]}
      visible={enemy.alive}>
      {/* Contact shadow always stays at ground Y=0.02 even when lifted by rising water */}
      <mesh
        ref={(el) => {
          enemy.shadowRef = el;
        }}
        rotation={[-Math.PI / 2, 0, 0]}
        position={[0, 0.025, 0]}>
        <circleGeometry args={[enemy.radius * 0.95, 20]} />
        <meshBasicMaterial color="#1f2e18" transparent opacity={0.38} depthWrite={false} />
      </mesh>

      {/* Enemy telegraph slam warning ring */}
      <mesh
        ref={(el) => {
          enemy.ringRef = el;
        }}
        rotation={[-Math.PI / 2, 0, 0]}
        position={[0, 0.05, 0]}
        visible={false}>
        <ringGeometry args={[0.78, 1.0, 32]} />
        <meshBasicMaterial color="#ef4444" transparent opacity={0.75} side={THREE.DoubleSide} depthWrite={false} />
      </mesh>

      {/* Body group lifted when Water Surge catches the opponent */}
      <group name="enemyBody">
        {isStalker ? (
          <group>
            {/* Hooded caster robe grounded at Y=0 */}
            <mesh position={[0, 0.85, 0]} castShadow receiveShadow>
              <cylinderGeometry args={[0.3, 0.56, 1.7, 8]} />
              <meshStandardMaterial
                ref={(el) => {
                  enemy.bodyMatRef = el;
                }}
                color={baseColor}
                roughness={0.7}
              />
            </mesh>
            <mesh position={[0, 1.85, 0]} castShadow>
              <coneGeometry args={[0.38, 0.72, 7]} />
              <meshStandardMaterial color="#3b0764" roughness={0.75} />
            </mesh>
            <mesh position={[0, 1.66, -0.22]}>
              <boxGeometry args={[0.26, 0.09, 0.08]} />
              <meshBasicMaterial color={coreColor} />
            </mesh>
            <mesh position={[0.48, 1.15, -0.25]} castShadow>
              <octahedronGeometry args={[0.2, 0]} />
              <meshStandardMaterial color="#fb923c" emissive="#f97316" emissiveIntensity={1.6} toneMapped={false} />
            </mesh>
          </group>
        ) : (
          <group scale={isWarden ? [1.45, 1.45, 1.45] : [1, 1, 1]}>
            {/* Grounded stone legs */}
            <mesh position={[-0.36, 0.45, 0]} castShadow receiveShadow>
              <boxGeometry args={[0.42, 0.9, 0.48]} />
              <meshStandardMaterial color="#52525b" roughness={0.9} flatShading />
            </mesh>
            <mesh position={[0.36, 0.45, 0]} castShadow receiveShadow>
              <boxGeometry args={[0.42, 0.9, 0.48]} />
              <meshStandardMaterial color="#52525b" roughness={0.9} flatShading />
            </mesh>
            {/* Broad stone torso */}
            <mesh position={[0, 1.42, 0]} castShadow receiveShadow>
              <boxGeometry args={[1.28, 1.16, 0.88]} />
              <meshStandardMaterial
                ref={(el) => {
                  enemy.bodyMatRef = el;
                }}
                color={baseColor}
                roughness={0.86}
                flatShading
              />
            </mesh>
            {/* Mossy shoulder pauldrons */}
            <mesh position={[-0.82, 1.72, 0]} rotation={[0, 0, 0.25]} castShadow>
              <dodecahedronGeometry args={[0.42, 0]} />
              <meshStandardMaterial color={isWarden ? '#44403c' : '#58843f'} roughness={0.88} flatShading />
            </mesh>
            <mesh position={[0.82, 1.72, 0]} rotation={[0, 0, -0.25]} castShadow>
              <dodecahedronGeometry args={[0.42, 0]} />
              <meshStandardMaterial color={isWarden ? '#44403c' : '#58843f'} roughness={0.88} flatShading />
            </mesh>
            {/* Heavy arms */}
            <mesh position={[-0.85, 1.08, -0.1]} castShadow>
              <boxGeometry args={[0.34, 0.85, 0.36]} />
              <meshStandardMaterial color="#57534e" roughness={0.9} flatShading />
            </mesh>
            <mesh position={[0.85, 1.08, -0.1]} castShadow>
              <boxGeometry args={[0.34, 0.85, 0.36]} />
              <meshStandardMaterial color="#57534e" roughness={0.9} flatShading />
            </mesh>
            {/* Head */}
            <mesh position={[0, 2.25, -0.05]} castShadow>
              <dodecahedronGeometry args={[0.44, 0]} />
              <meshStandardMaterial color={isWarden ? '#44403c' : '#78716c'} roughness={0.85} flatShading />
            </mesh>
            {/* Glowing visor & chest core */}
            <mesh position={[0, 2.26, -0.4]}>
              <boxGeometry args={[0.46, 0.12, 0.08]} />
              <meshStandardMaterial color={coreColor} emissive={coreColor} emissiveIntensity={1.8} toneMapped={false} />
            </mesh>
            <mesh position={[0, 1.48, -0.46]}>
              <octahedronGeometry args={[isWarden ? 0.28 : 0.19, 0]} />
              <meshStandardMaterial color={coreColor} emissive={coreColor} emissiveIntensity={2.0} toneMapped={false} />
            </mesh>
          </group>
        )}

        {showHudLabel && (
          <Html
            position={[0, enemy.height + 0.55, 0]}
            center
            distanceFactor={18}
            zIndexRange={[10, 0]}
            style={{pointerEvents: 'none'}}>
            <div className="w-16 flex flex-col items-center gap-0.5">
              {enemy.drenchedTimer > 0 && (
                <span className="px-1 py-0 text-[8px] font-bold uppercase tracking-wider rounded bg-sky-500/90 text-white">
                  SOAKED
                </span>
              )}
              <div className="w-16 h-1.5 rounded-full bg-slate-900/80 border border-white/40 overflow-hidden">
                <div
                  className={
                    enemy.drenchedTimer > 0
                      ? 'h-full bg-sky-400 transition-all duration-100'
                      : isWarden
                        ? 'h-full bg-purple-400 transition-all duration-100'
                        : 'h-full bg-rose-500 transition-all duration-100'
                  }
                  style={{width: `${hpPct}%`}}
                />
              </div>
            </div>
          </Html>
        )}
      </group>
    </group>
  );
}

interface SceneProps {
  gameState: GameState;
  setGameState: React.Dispatch<React.SetStateAction<GameState>>;
  inputRef: MutableRefObject<InputSnapshot>;
  touchRef: MutableRefObject<TouchState>;
  gameStateRef: MutableRefObject<GameState>;
  isGameMenuOpen: boolean;
  isHowToPlayOpen: boolean;
  assistOnRef: MutableRefObject<boolean>;
  hudRef: MutableRefObject<HudSnapshot>;
}

function SunLight({targetPosRef}: {targetPosRef: MutableRefObject<THREE.Vector3>}) {
  const lightRef = useRef<THREE.DirectionalLight>(null);
  const {camera} = useThree();

  useFrame(() => {
    const light = lightRef.current;
    if (!light) return;
    camera.getWorldDirection(_sunFwd);
    _sunFocus.copy(targetPosRef.current);
    _sunFocus.y = 0;
    light.position.set(_sunFocus.x + 18, 28, _sunFocus.z + 16);
    light.target.position.copy(_sunFocus);
    light.target.updateMatrixWorld();
  });

  return (
    <directionalLight
      ref={lightRef}
      intensity={getConfig('sunIntensity')}
      color={getConfig('sunColor')}
      castShadow
      shadow-mapSize={[1024, 1024]}
      shadow-camera-near={1}
      shadow-camera-far={95}
      shadow-camera-left={-32}
      shadow-camera-right={32}
      shadow-camera-top={32}
      shadow-camera-bottom={-32}
      shadow-bias={-0.0005}
      shadow-normalBias={0.03}
    />
  );
}

function Scene({
  gameState,
  setGameState,
  inputRef,
  touchRef,
  gameStateRef,
  isGameMenuOpen,
  isHowToPlayOpen,
  assistOnRef,
  hudRef,
}: SceneProps) {
  const {camera, size, gl} = useThree();
  const isActivePlay = gameState.status === 'PLAYING' && !isGameMenuOpen && !isHowToPlayOpen;

  const playerBodyRef = useRef<RapierRigidBody>(null);
  const playerVisualRef = useRef<THREE.Group>(null);
  const targetReticleRef = useRef<THREE.Mesh>(null);
  const particleMeshRef = useRef<THREE.InstancedMesh>(null);

  const playerPosRef = useRef(new THREE.Vector3(...PLAYER_SPAWN));
  const playerRotYRef = useRef(0);
  const smoothMoveXRef = useRef(0);
  const smoothMoveZRef = useRef(0);
  const camYawRef = useRef(0);
  const shakeRef = useRef(0);
  const hitStopRef = useRef(0);

  const [playerAnim, setPlayerAnim] = useState<'idle' | 'walk' | 'run' | 'action'>('idle');
  const [isDashingVisual, setIsDashingVisual] = useState(false);

  const combatRef = useRef({
    hp: getConfig('maxHealth'),
    maxHp: getConfig('maxHealth'),
    mana: getConfig('maxMana'),
    maxMana: getConfig('maxMana'),
    fireCd: 0,
    waterCd: 0,
    dashCd: 0,
    dashTime: 0,
    dashDirX: 0,
    dashDirZ: -1,
    invulnTime: 0,
    comboCount: 0,
    comboTimer: 0,
    bannerText: '',
    bannerTimer: 0,
    targetId: null as number | null,
    trialEnded: false,
    prevFire: false,
    prevWater: false,
    prevDash: false,
    prevFireTap: 0,
    prevWaterTap: 0,
    prevDashTap: 0,
  });

  const spellVisualRef = useRef<PlayerSpellVisual>({
    bookMode: 'idle',
    castTimer: 0,
    targetDir: new THREE.Vector3(0, 0, -1),
    bookWorldPos: new THREE.Vector3(0.8, 1.5, 5.8),
  });

  // Trial enemies state (stable descriptors per level)
  const [enemyList, setEnemyList] = useState<EnemyRuntime[]>(() =>
    buildTrialEnemies(gameState.level).map((d) => ({
      ...d,
      hp: d.maxHp,
      pos: new THREE.Vector3(d.spawnPos[0], 0, d.spawnPos[2]),
      rotY: 0,
      alive: true,
      liftY: 0,
      drenchedTimer: 0,
      staggerTimer: 0,
      flashTimer: 0,
      knockVx: 0,
      knockVz: 0,
      attackCooldown: 1.4 + Math.random() * 1.4,
      windupTimer: 0,
      windupMax: d.type === 'warden' ? 1.15 : 0.85,
      slamRadius: d.type === 'warden' ? 5.6 : 3.4,
      slamActivePos: new THREE.Vector3(),
      isAttacking: false,
      groupRef: null,
      ringRef: null,
      bodyMatRef: null,
      shadowRef: null,
    })),
  );
  const enemiesRef = useRef<EnemyRuntime[]>(enemyList);
  enemiesRef.current = enemyList;

  // Rebuild enemies when level changes
  useEffect(() => {
    const fresh = buildTrialEnemies(gameState.level).map((d) => ({
      ...d,
      hp: d.maxHp,
      pos: new THREE.Vector3(d.spawnPos[0], 0, d.spawnPos[2]),
      rotY: 0,
      alive: true,
      liftY: 0,
      drenchedTimer: 0,
      staggerTimer: 0,
      flashTimer: 0,
      knockVx: 0,
      knockVz: 0,
      attackCooldown: 1.3 + Math.random() * 1.3,
      windupTimer: 0,
      windupMax: d.type === 'warden' ? 1.15 : 0.85,
      slamRadius: d.type === 'warden' ? 5.6 : 3.4,
      slamActivePos: new THREE.Vector3(),
      isAttacking: false,
      groupRef: null,
      ringRef: null,
      bodyMatRef: null,
      shadowRef: null,
    }));
    enemiesRef.current = fresh;
    setEnemyList(fresh);
    combatRef.current.trialEnded = false;
    combatRef.current.bannerText =
      gameState.level === TOTAL_TRIALS ? 'Trial 3: Monolith Warden' : `Trial ${gameState.level}: Valley Guardians`;
    combatRef.current.bannerTimer = 2.6;
  }, [gameState.level]);

  // Pooled projectiles, water vortices, and particles (zero hot-loop React state)
  const fireBoltsRef = useRef<FireBoltData[]>(
    Array.from({length: MAX_FIRE_BOLTS}, () => ({
      active: false,
      pos: new THREE.Vector3(0, -100, 0),
      vel: new THREE.Vector3(),
      life: 0,
      targetId: null,
      groupRef: null,
    })),
  );

  const enemyOrbsRef = useRef<EnemyOrbData[]>(
    Array.from({length: MAX_ENEMY_ORBS}, () => ({
      active: false,
      pos: new THREE.Vector3(0, -100, 0),
      vel: new THREE.Vector3(),
      life: 0,
      damage: 12,
      meshRef: null,
    })),
  );

  const vorticesRef = useRef<WaterVortexData[]>(
    Array.from({length: MAX_WATER_VORTICES}, () => ({
      active: false,
      center: new THREE.Vector3(0, -100, 0),
      targetId: null,
      elapsed: 0,
      duration: 1.55,
      tickTimer: 0,
      smashed: false,
      rootRef: null,
      ringGlyphRef: null,
      columnsRef: null,
      ribbonsRef: null,
      orbsRef: null,
      splashRingRef: null,
    })),
  );

  const particlesRef = useRef<ParticleData[]>(
    Array.from({length: MAX_PARTICLES}, () => ({
      active: false,
      pos: new THREE.Vector3(0, -100, 0),
      vel: new THREE.Vector3(),
      life: 0,
      maxLife: 1,
      size: 0.2,
      gravity: 0,
      color: new THREE.Color('#ffffff'),
    })),
  );

  const spawnParticle = useCallback(
    (
      x: number,
      y: number,
      z: number,
      vx: number,
      vy: number,
      vz: number,
      colorHex: string,
      size: number,
      life: number,
      gravity = 0,
    ) => {
      const pool = particlesRef.current;
      for (let i = 0; i < pool.length; i++) {
        const p = pool[i];
        if (!p.active) {
          p.active = true;
          p.pos.set(x, y, z);
          p.vel.set(vx, vy, vz);
          p.color.set(colorHex);
          p.size = size;
          p.life = life;
          p.maxLife = life;
          p.gravity = gravity;
          return;
        }
      }
    },
    [],
  );

  const spawnBurst = useCallback(
    (
      cx: number,
      cy: number,
      cz: number,
      count: number,
      colorHex: string,
      speedMin: number,
      speedMax: number,
      size: number,
      life: number,
      gravity = -8,
      upBias = 2.0,
    ) => {
      for (let i = 0; i < count; i++) {
        const a = Math.random() * Math.PI * 2;
        const sp = speedMin + Math.random() * (speedMax - speedMin);
        spawnParticle(
          cx + (Math.random() - 0.5) * 0.4,
          cy + (Math.random() - 0.5) * 0.4,
          cz + (Math.random() - 0.5) * 0.4,
          Math.cos(a) * sp,
          upBias + Math.random() * speedMax * 0.7,
          Math.sin(a) * sp,
          colorHex,
          size * (0.7 + Math.random() * 0.7),
          life * (0.75 + Math.random() * 0.5),
          gravity,
        );
      }
    },
    [spawnParticle],
  );

  const damageEnemy = useCallback(
    (enemy: EnemyRuntime, amount: number, knockX: number, knockZ: number, isWaterHit = false, isSteam = false) => {
      if (!enemy.alive) return;
      enemy.hp = Math.max(0, enemy.hp - amount);
      enemy.flashTimer = 0.16;
      enemy.knockVx += knockX;
      enemy.knockVz += knockZ;
      if (isWaterHit) {
        enemy.drenchedTimer = 5.5;
      }
      if (isSteam) {
        enemy.drenchedTimer = 0;
        enemy.staggerTimer = Math.max(enemy.staggerTimer, 0.85);
        combatRef.current.comboCount += 1;
        combatRef.current.comboTimer = 4.5;
        combatRef.current.bannerText = 'STEAM BURST!';
        combatRef.current.bannerTimer = 1.1;
        shakeRef.current = Math.max(shakeRef.current, 0.48);
        hitStopRef.current = 0.045;
        gameAudio.playChiptuneExplosion();
        spawnBurst(enemy.pos.x, enemy.pos.y + 1.4, enemy.pos.z, 24, '#e0f7ff', 2.5, 8.5, 0.34, 0.7, 2.5, 3.0);
        spawnBurst(enemy.pos.x, enemy.pos.y + 1.4, enemy.pos.z, 14, '#fb923c', 3.0, 9.0, 0.24, 0.5, -6, 2.5);
        setGameState((prev) => ({...prev, score: prev.score + 80}));
      }

      if (enemy.hp <= 0) {
        enemy.alive = false;
        enemy.liftY = 0;
        enemy.isAttacking = false;
        if (enemy.groupRef) enemy.groupRef.visible = false;
        spawnBurst(enemy.pos.x, 1.3, enemy.pos.z, 26, enemy.type === 'stalker' ? '#c084fc' : '#94a3b8', 2.5, 9.0, 0.3, 0.75, -14, 3.5);
        spawnBurst(enemy.pos.x, 1.3, enemy.pos.z, 12, '#fde047', 1.8, 6.0, 0.22, 0.65, -2, 3.0);
        gameAudio.playCoinPickup();
        const pts = enemy.scoreValue * (isSteam ? 2 : 1);
        combatRef.current.mana = Math.min(combatRef.current.maxMana, combatRef.current.mana + 16);
        setGameState((prev) => ({...prev, score: prev.score + pts}));

        const remaining = enemiesRef.current.filter((e) => e.alive).length;
        if (remaining === 0 && !combatRef.current.trialEnded) {
          combatRef.current.trialEnded = true;
          const isFinal = gameStateRef.current.level >= TOTAL_TRIALS;
          window.setTimeout(() => {
            if (gameStateRef.current.status !== 'PLAYING') return;
            setGameState((prev) => ({
              ...prev,
              status: isFinal ? 'VICTORY' : 'LEVEL_COMPLETE',
            }));
          }, 680);
        }
      }
    },
    [gameStateRef, setGameState, spawnBurst],
  );

  // Mouse click casts (short click left=Fire, right=Water) and drag orbits camera
  useEffect(() => {
    const dom = gl.domElement;
    let dragging = false;
    let downX = 0;
    let downY = 0;
    let lastX = 0;
    let movedDist = 0;

    const onPointerDown = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return;
      dragging = true;
      downX = e.clientX;
      downY = e.clientY;
      lastX = e.clientX;
      movedDist = 0;
    };
    const onPointerMove = (e: PointerEvent) => {
      if (!dragging || e.pointerType === 'touch') return;
      const dx = e.clientX - lastX;
      lastX = e.clientX;
      movedDist += Math.hypot(e.clientX - downX, e.clientY - downY) * 0.2;
      if (Math.abs(dx) > 0) {
        camYawRef.current -= dx * 0.0065;
      }
    };
    const onPointerUp = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return;
      if (dragging && movedDist < 12 && gameStateRef.current.status === 'PLAYING' && !isGameMenuOpen && !isHowToPlayOpen) {
        if (e.button === 0) {
          touchRef.current.taps.fire = (touchRef.current.taps.fire ?? 0) + 1;
        } else if (e.button === 2) {
          touchRef.current.taps.water = (touchRef.current.taps.water ?? 0) + 1;
        }
      }
      dragging = false;
    };
    const onContext = (e: MouseEvent) => e.preventDefault();

    dom.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    dom.addEventListener('contextmenu', onContext);
    return () => {
      dom.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      dom.removeEventListener('contextmenu', onContext);
    };
  }, [gl.domElement, gameStateRef, isGameMenuOpen, isHowToPlayOpen, touchRef]);

  // Portrait FOV widening so open valley & targets stay framed on narrow screens
  useEffect(() => {
    if (camera instanceof THREE.PerspectiveCamera) {
      const aspect = size.width / Math.max(1, size.height);
      const baseFov = getConfig('fov');
      camera.fov = aspect < 1 ? Math.min(82, baseFov / Math.pow(Math.max(aspect, 0.45), 0.45)) : baseFov;
      camera.updateProjectionMatrix();
    }
  }, [camera, size.width, size.height]);

  // Reset camera & player position cleanly on mount
  useEffect(() => {
    camera.position.set(PLAYER_SPAWN[0], getConfig('cameraY'), PLAYER_SPAWN[2] + getConfig('cameraZ'));
    camera.lookAt(PLAYER_SPAWN[0], PLAYER_EYE_HEIGHT, PLAYER_SPAWN[2] - 4);
  }, [camera]);

  useFrame(({clock}, rawDelta) => {
    const dt = Math.min(rawDelta, 0.1);
    const t = clock.elapsedTime;
    const combat = combatRef.current;

    if (!isActivePlay) {
      // Gently hover & look at the sunlit valley when on Start screen
      if (gameState.status === 'START') {
        const orbit = t * 0.14;
        camera.position.set(Math.sin(orbit) * 14, 7.2, Math.cos(orbit) * 14);
        camera.lookAt(0, 1.8, -3);
      }
      return;
    }

    // Hit-stop punch for Water Smash & Steam Burst
    if (hitStopRef.current > 0) {
      hitStopRef.current = Math.max(0, hitStopRef.current - dt);
      return;
    }

    const body = playerBodyRef.current;
    const vis = playerVisualRef.current;
    if (!body || !vis || !isBodyAlive(body)) return;

    const actions = inputRef.current.actions;
    const touch = touchRef.current;
    const usingTouch = touch.usingTouch;
    const extraAssist = assistOnRef.current;

    // Cooldowns & regeneration
    combat.fireCd = Math.max(0, combat.fireCd - dt);
    combat.waterCd = Math.max(0, combat.waterCd - dt);
    combat.dashCd = Math.max(0, combat.dashCd - dt);
    combat.invulnTime = Math.max(0, combat.invulnTime - dt);
    combat.mana = Math.min(combat.maxMana, combat.mana + getConfig('manaRegenRate') * dt);
    if (combat.comboTimer > 0) {
      combat.comboTimer -= dt;
      if (combat.comboTimer <= 0) combat.comboCount = 0;
    }
    if (combat.bannerTimer > 0) {
      combat.bannerTimer = Math.max(0, combat.bannerTimer - dt);
      if (combat.bannerTimer <= 0) combat.bannerText = '';
    }
    if (spellVisualRef.current.castTimer > 0) {
      spellVisualRef.current.castTimer = Math.max(0, spellVisualRef.current.castTimer - dt);
      if (spellVisualRef.current.castTimer === 0) spellVisualRef.current.bookMode = 'idle';
    }

    // Keyboard camera yaw orbit (Q/R)
    const orbitSpeed = getConfig('orbitSpeed');
    if (actions.orbitLeft) camYawRef.current += orbitSpeed * dt;
    if (actions.orbitRight) camYawRef.current -= orbitSpeed * dt;

    // Camera-relative movement input
    let rawMoveX = (actions.right ? 1 : 0) - (actions.left ? 1 : 0);
    let rawMoveZ = (actions.down ? 1 : 0) - (actions.up ? 1 : 0);
    if (touch.stickActive) {
      const shaped = shapeStick(touch.stickX, touch.stickY, getConfig('touchDeadZone'), getConfig('touchSteerExpo'));
      rawMoveX += shaped.x;
      rawMoveZ += shaped.y;
    }
    const rawLen = Math.hypot(rawMoveX, rawMoveZ);
    if (rawLen > 1) {
      rawMoveX /= rawLen;
      rawMoveZ /= rawLen;
    }

    const rate = rawLen > 0.05 ? getConfig('steerRate') : getConfig('steerReturnRate');
    smoothMoveXRef.current = approach(smoothMoveXRef.current, rawMoveX, rate, dt);
    smoothMoveZRef.current = approach(smoothMoveZRef.current, rawMoveZ, rate, dt);

    // Derive horizontal forward/right from camera yaw
    _camFwd.set(-Math.sin(camYawRef.current), 0, -Math.cos(camYawRef.current));
    _camRight.set(Math.cos(camYawRef.current), 0, -Math.sin(camYawRef.current));
    _moveDir.set(0, 0, 0);
    _moveDir.addScaledVector(_camRight, smoothMoveXRef.current);
    _moveDir.addScaledVector(_camFwd, -smoothMoveZRef.current);

    // Target selection (nearest alive foe inside range, slightly generous on touch/assist)
    const spellRange = getConfig('spellRange') * (extraAssist ? 1.25 : usingTouch ? 1.15 : 1.0);
    let lockedEnemy: EnemyRuntime | null = null;
    let bestDist = spellRange;
    for (const e of enemiesRef.current) {
      if (!e.alive) continue;
      const d = Math.hypot(e.pos.x - playerPosRef.current.x, e.pos.z - playerPosRef.current.z);
      if (d < bestDist) {
        bestDist = d;
        lockedEnemy = e;
      }
    }
    combat.targetId = lockedEnemy ? lockedEnemy.id : null;

    // Trigger detection (edge-triggered keyboard + tap counters from touch/mouse)
    const fireTap = touch.taps.fire ?? 0;
    const waterTap = touch.taps.water ?? 0;
    const dashTap = touch.taps.dash ?? 0;
    const wantsFire = (actions.fire && !combat.prevFire) || fireTap !== combat.prevFireTap;
    const wantsWater = (actions.water && !combat.prevWater) || waterTap !== combat.prevWaterTap;
    const wantsDash = (actions.dash && !combat.prevDash) || dashTap !== combat.prevDashTap;
    combat.prevFire = actions.fire;
    combat.prevWater = actions.water;
    combat.prevDash = actions.dash;
    combat.prevFireTap = fireTap;
    combat.prevWaterTap = waterTap;
    combat.prevDashTap = dashTap;

    // --- Arcane Dash ---
    if (wantsDash && combat.dashCd <= 0) {
      combat.dashCd = getConfig('dashCooldown');
      combat.dashTime = getConfig('dashDuration');
      combat.invulnTime = getConfig('dashDuration') + 0.14;
      if (_moveDir.lengthSq() > MOVE_EPSILON_SQ) {
        _moveDir.normalize();
        combat.dashDirX = _moveDir.x;
        combat.dashDirZ = _moveDir.z;
      } else {
        combat.dashDirX = -Math.sin(playerRotYRef.current);
        combat.dashDirZ = -Math.cos(playerRotYRef.current);
      }
      setIsDashingVisual(true);
      gameAudio.playRetroJump();
      spawnBurst(playerPosRef.current.x, 0.9, playerPosRef.current.z, 12, '#67e8f9', 1.2, 4.5, 0.2, 0.35, -1, 0.8);
    }

    // --- Cast Fire Bolt (Floating book snaps open glowing amber!) ---
    if (wantsFire && combat.fireCd <= 0 && combat.mana >= getConfig('fireManaCost')) {
      const bolt = fireBoltsRef.current.find((b) => !b.active);
      if (bolt) {
        combat.fireCd = getConfig('fireCooldown');
        combat.mana -= getConfig('fireManaCost');
        spellVisualRef.current.bookMode = 'fire';
        spellVisualRef.current.castTimer = 0.55;

        const origin = spellVisualRef.current.bookWorldPos;
        if (lockedEnemy) {
          _tmpTarget.set(lockedEnemy.pos.x, lockedEnemy.pos.y + 1.25 + lockedEnemy.liftY, lockedEnemy.pos.z);
          _tmpPos.subVectors(_tmpTarget, origin).normalize();
          playerRotYRef.current = Math.atan2(_tmpPos.x, _tmpPos.z) + Math.PI;
        } else {
          _tmpPos.set(-Math.sin(playerRotYRef.current), 0, -Math.cos(playerRotYRef.current)).normalize();
        }
        bolt.active = true;
        bolt.life = 1.6;
        bolt.targetId = lockedEnemy ? lockedEnemy.id : null;
        bolt.pos.set(origin.x, Math.max(1.1, origin.y), origin.z);
        bolt.vel.copy(_tmpPos).multiplyScalar(getConfig('fireBoltSpeed'));
        gameAudio.playArcadeLaser();
        spawnBurst(origin.x, origin.y, origin.z, 8, '#fde047', 1.5, 4.5, 0.16, 0.28, 0, 0.6);
      }
    }

    // --- Cast Water Surge (Floating book snaps open glowing cyan; water rises, rushes around foe, and smashes!) ---
    if (wantsWater && combat.waterCd <= 0 && combat.mana >= getConfig('waterManaCost')) {
      const vortex = vorticesRef.current.find((v) => !v.active);
      if (vortex) {
        combat.waterCd = getConfig('waterCooldown');
        combat.mana -= getConfig('waterManaCost');
        spellVisualRef.current.bookMode = 'water';
        spellVisualRef.current.castTimer = 1.15;

        const half = getConfig('worldHalfSize') - 2;
        if (lockedEnemy) {
          vortex.center.set(lockedEnemy.pos.x, 0, lockedEnemy.pos.z);
          vortex.targetId = lockedEnemy.id;
          playerRotYRef.current =
            Math.atan2(lockedEnemy.pos.x - playerPosRef.current.x, lockedEnemy.pos.z - playerPosRef.current.z) +
            Math.PI;
        } else {
          const fx = playerPosRef.current.x - Math.sin(playerRotYRef.current) * 6.5;
          const fz = playerPosRef.current.z - Math.cos(playerRotYRef.current) * 6.5;
          vortex.center.set(
            THREE.MathUtils.clamp(fx, -half, half),
            0,
            THREE.MathUtils.clamp(fz, -half, half),
          );
          vortex.targetId = null;
        }
        vortex.active = true;
        vortex.elapsed = 0;
        vortex.duration = getConfig('waterDuration');
        vortex.tickTimer = 0.25;
        vortex.smashed = false;
        if (vortex.rootRef) {
          vortex.rootRef.visible = true;
          vortex.rootRef.position.set(vortex.center.x, 0, vortex.center.z);
        }
        gameAudio.playPowerupChime();
        spawnBurst(vortex.center.x, 0.25, vortex.center.z, 18, '#67e8f9', 2.0, 5.5, 0.22, 0.55, -2, 3.8);
      }
    }

    // Apply player velocity to Rapier RigidBody
    const isMoving = _moveDir.lengthSq() > MOVE_EPSILON_SQ;
    const curVel = body.linvel();
    if (combat.dashTime > 0) {
      combat.dashTime -= dt;
      if (combat.dashTime <= 0) setIsDashingVisual(false);
      const ds = getConfig('dashSpeed');
      body.setLinvel(toVec3({x: combat.dashDirX * ds, y: curVel.y, z: combat.dashDirZ * ds}), true);
    } else if (isMoving) {
      const targetRotY = Math.atan2(_moveDir.x, _moveDir.z) + Math.PI;
      const turn =
        THREE.MathUtils.euclideanModulo(targetRotY - playerRotYRef.current + Math.PI, Math.PI * 2) - Math.PI;
      playerRotYRef.current += THREE.MathUtils.clamp(turn, -12 * dt, 12 * dt);
      const speed = getConfig('playerSpeed');
      body.setLinvel(toVec3({x: _moveDir.x * speed, y: curVel.y, z: _moveDir.z * speed}), true);
    } else {
      body.setLinvel(toVec3({x: 0, y: curVel.y, z: 0}), true);
    }

    const pt = body.translation();
    playerPosRef.current.set(pt.x, pt.y, pt.z);
    vis.rotation.y = playerRotYRef.current;

    const nextAnim =
      spellVisualRef.current.castTimer > 0.25
        ? 'action'
        : combat.dashTime > 0
          ? 'run'
          : isMoving
            ? 'walk'
            : 'idle';
    if (nextAnim !== playerAnim) setPlayerAnim(nextAnim);

    // Update target reticle ring underneath locked enemy
    if (targetReticleRef.current) {
      if (lockedEnemy) {
        targetReticleRef.current.visible = true;
        targetReticleRef.current.position.set(lockedEnemy.pos.x, 0.055, lockedEnemy.pos.z);
        targetReticleRef.current.rotation.z = t * 1.6;
        const s = lockedEnemy.radius * 1.45 + Math.sin(t * 6) * 0.08;
        targetReticleRef.current.scale.setScalar(s);
      } else {
        targetReticleRef.current.visible = false;
      }
    }

    // --- Update Fire Bolts ---
    for (const b of fireBoltsRef.current) {
      if (!b.active) continue;
      b.life -= dt;
      if (b.targetId !== null) {
        const tgt = enemiesRef.current.find((e) => e.id === b.targetId && e.alive);
        if (tgt) {
          _tmpTarget.set(tgt.pos.x, tgt.pos.y + 1.2 + tgt.liftY, tgt.pos.z);
          _tmpPos.subVectors(_tmpTarget, b.pos).normalize().multiplyScalar(getConfig('fireBoltSpeed'));
          b.vel.lerp(_tmpPos, Math.min(1, dt * 6));
        }
      }
      b.pos.addScaledVector(b.vel, dt);
      if (Math.random() < 0.72) {
        spawnParticle(
          b.pos.x + (Math.random() - 0.5) * 0.15,
          b.pos.y + (Math.random() - 0.5) * 0.15,
          b.pos.z + (Math.random() - 0.5) * 0.15,
          (Math.random() - 0.5) * 1.4,
          0.6 + Math.random() * 1.2,
          (Math.random() - 0.5) * 1.4,
          Math.random() > 0.4 ? '#fb923c' : '#fde047',
          0.16,
          0.26,
          -1,
        );
      }

      let hit = false;
      for (const e of enemiesRef.current) {
        if (!e.alive) continue;
        const hitR = e.radius + (extraAssist ? 0.9 : 0.6);
        const dx = b.pos.x - e.pos.x;
        const dz = b.pos.z - e.pos.z;
        const dy = b.pos.y - (e.pos.y + e.liftY + e.height * 0.48);
        if (dx * dx + dz * dz < hitR * hitR && Math.abs(dy) < e.height * 0.65 + 0.6) {
          const isSteam = e.drenchedTimer > 0;
          const dmg = getConfig('fireDamage') + (isSteam ? getConfig('steamBonusDamage') : 0);
          const len = Math.max(0.01, Math.hypot(b.vel.x, b.vel.z));
          damageEnemy(e, dmg, (b.vel.x / len) * (isSteam ? 11 : 4.5), (b.vel.z / len) * (isSteam ? 11 : 4.5), false, isSteam);
          if (!isSteam) {
            gameAudio.playSwordClash();
            spawnBurst(b.pos.x, b.pos.y, b.pos.z, 12, '#fb923c', 1.8, 5.8, 0.2, 0.36, -6, 1.5);
          }
          hit = true;
          break;
        }
      }
      if (hit || b.life <= 0) {
        b.active = false;
        if (b.groupRef) b.groupRef.visible = false;
      } else if (b.groupRef) {
        b.groupRef.visible = true;
        b.groupRef.position.copy(b.pos);
        b.groupRef.rotation.y += dt * 12;
        b.groupRef.rotation.x += dt * 8;
      }
    }

    // --- Update Water Surge Vortices (Rise -> Rush Orbit -> Smash!) ---
    for (const v of vorticesRef.current) {
      if (!v.active) continue;
      v.elapsed += dt;
      const p = Math.min(1, v.elapsed / v.duration);
      const targetEnemy =
        v.targetId !== null ? enemiesRef.current.find((e) => e.id === v.targetId && e.alive) ?? null : null;

      // Track opponent gently during rise & rush
      if (targetEnemy && p < 0.76) {
        v.center.x = approach(v.center.x, targetEnemy.pos.x, 7, dt);
        v.center.z = approach(v.center.z, targetEnemy.pos.z, 7, dt);
      }

      if (v.rootRef) {
        v.rootRef.visible = true;
        v.rootRef.position.set(v.center.x, 0, v.center.z);
      }

      const catchRadius = extraAssist ? 4.4 : 3.5;

      if (p < 0.28) {
        // Phase 1: WATER RISES from the flat ground!
        const rise = p / 0.28;
        const ease = 1 - Math.pow(1 - rise, 3);
        if (v.ringGlyphRef) {
          v.ringGlyphRef.scale.setScalar(0.5 + ease * 2.6);
          (v.ringGlyphRef.material as THREE.MeshBasicMaterial).opacity = 0.78;
        }
        if (v.columnsRef) {
          v.columnsRef.visible = true;
          v.columnsRef.scale.set(1.3 - ease * 0.12, 0.08 + ease * 1.45, 1.3 - ease * 0.12);
          v.columnsRef.rotation.y += dt * 3.5;
        }
        if (v.ribbonsRef) {
          v.ribbonsRef.visible = true;
          v.ribbonsRef.scale.set(1.4, 0.2 + ease * 0.9, 1.4);
          v.ribbonsRef.rotation.y += dt * 5.0;
        }
        if (v.orbsRef) {
          v.orbsRef.visible = true;
          v.orbsRef.position.y = 0.4 + ease * 1.4;
          v.orbsRef.rotation.y += dt * 6.0;
        }
        if (v.splashRingRef) v.splashRingRef.visible = false;
      } else if (p < 0.76) {
        // Phase 2: WATER RUSHES AROUND the opponent & lifts them!
        const orbit = (p - 0.28) / 0.48;
        const squeeze = 1.15 - orbit * 0.42;
        if (v.columnsRef) {
          v.columnsRef.visible = true;
          v.columnsRef.scale.set(squeeze, 1.55 + Math.sin(orbit * Math.PI) * 0.5, squeeze);
          v.columnsRef.rotation.y += dt * (8 + orbit * 12);
        }
        if (v.ribbonsRef) {
          v.ribbonsRef.visible = true;
          v.ribbonsRef.scale.set(squeeze * 1.08, 1.1 + orbit * 0.55, squeeze * 1.08);
          v.ribbonsRef.rotation.y -= dt * (11 + orbit * 14);
        }
        if (v.orbsRef) {
          v.orbsRef.visible = true;
          v.orbsRef.position.y = 1.4 + Math.sin(orbit * Math.PI) * 1.3;
          v.orbsRef.scale.setScalar(squeeze);
          v.orbsRef.rotation.y += dt * (14 + orbit * 10);
        }
        // Lift & gently damage enemies caught inside the rushing vortex
        v.tickTimer -= dt;
        for (const e of enemiesRef.current) {
          if (!e.alive) continue;
          const dist = Math.hypot(e.pos.x - v.center.x, e.pos.z - v.center.z);
          if (dist < catchRadius) {
            e.drenchedTimer = 5.5;
            e.liftY = Math.sin(orbit * Math.PI) * (e.type === 'warden' ? 0.9 : 1.85);
            e.pos.x = approach(e.pos.x, v.center.x, 4.0, dt);
            e.pos.z = approach(e.pos.z, v.center.z, 4.0, dt);
            if (v.tickTimer <= 0) {
              damageEnemy(e, getConfig('waterOrbitDamage'), 0, 0, true, false);
            }
          }
        }
        if (v.tickTimer <= 0) {
          v.tickTimer = 0.2;
          spawnBurst(v.center.x, 1.5, v.center.z, 5, '#67e8f9', 2.0, 4.2, 0.16, 0.35, -3, 1.6);
        }
      } else {
        // Phase 3: WATER IMPLODES & SMASHES the opponent down!
        const smashP = (p - 0.76) / 0.24;
        if (!v.smashed) {
          v.smashed = true;
          gameAudio.playChiptuneExplosion();
          gameAudio.playMeleePunch();
          shakeRef.current = Math.max(shakeRef.current, 0.56);
          hitStopRef.current = 0.055;
          spawnBurst(v.center.x, 0.9, v.center.z, 32, '#38bdf8', 2.5, 11.0, 0.28, 0.65, -13, 4.5);
          spawnBurst(v.center.x, 0.5, v.center.z, 18, '#e0f2fe', 3.0, 9.5, 0.3, 0.55, -7, 3.0);

          for (const e of enemiesRef.current) {
            if (!e.alive) continue;
            const dist = Math.hypot(e.pos.x - v.center.x, e.pos.z - v.center.z);
            if (dist < catchRadius + 0.9) {
              e.liftY = 0;
              e.staggerTimer = 1.15;
              const dx = e.pos.x - v.center.x;
              const dz = e.pos.z - v.center.z;
              const dl = Math.max(0.1, Math.hypot(dx, dz));
              damageEnemy(e, getConfig('waterSmashDamage'), (dx / dl) * 7.5, (dz / dl) * 7.5, true, false);
            }
          }
        }
        if (v.columnsRef) v.columnsRef.visible = false;
        if (v.ribbonsRef) v.ribbonsRef.visible = false;
        if (v.orbsRef) v.orbsRef.visible = false;
        if (v.ringGlyphRef) {
          (v.ringGlyphRef.material as THREE.MeshBasicMaterial).opacity = (1 - smashP) * 0.6;
        }
        if (v.splashRingRef) {
          v.splashRingRef.visible = true;
          v.splashRingRef.scale.setScalar(1.0 + smashP * 5.2);
          (v.splashRingRef.material as THREE.MeshBasicMaterial).opacity = (1 - smashP) * 0.9;
        }
      }

      if (v.elapsed >= v.duration) {
        v.active = false;
        if (v.rootRef) v.rootRef.visible = false;
        if (targetEnemy && targetEnemy.alive) targetEnemy.liftY = 0;
      }
    }

    // --- Update Enemies ---
    const halfWorld = getConfig('worldHalfSize') - 1.5;
    const assistSlow = extraAssist ? 0.85 : 1.0;

    for (const e of enemiesRef.current) {
      if (!e.alive) continue;
      e.drenchedTimer = Math.max(0, e.drenchedTimer - dt);
      e.flashTimer = Math.max(0, e.flashTimer - dt);
      e.staggerTimer = Math.max(0, e.staggerTimer - dt);
      e.attackCooldown = Math.max(0, e.attackCooldown - dt * assistSlow);

      // Decay knockback smoothly
      e.pos.x += e.knockVx * dt;
      e.pos.z += e.knockVz * dt;
      e.knockVx *= Math.exp(-9 * dt);
      e.knockVz *= Math.exp(-9 * dt);

      const dx = playerPosRef.current.x - e.pos.x;
      const dz = playerPosRef.current.z - e.pos.z;
      const dist = Math.hypot(dx, dz);
      const targetRot = Math.atan2(dx, dz) + Math.PI;
      const turn = THREE.MathUtils.euclideanModulo(targetRot - e.rotY + Math.PI, Math.PI * 2) - Math.PI;
      e.rotY += THREE.MathUtils.clamp(turn, -4.5 * dt, 4.5 * dt);

      if (e.staggerTimer <= 0 && e.liftY < 0.08) {
        if (e.isAttacking) {
          e.windupTimer += dt * assistSlow;
          const pct = Math.min(1, e.windupTimer / e.windupMax);
          if (e.ringRef) {
            e.ringRef.visible = true;
            e.ringRef.position.set(e.slamActivePos.x - e.pos.x, 0.055, e.slamActivePos.z - e.pos.z);
            e.ringRef.scale.setScalar(e.slamRadius * (0.25 + pct * 0.75));
          }
          if (e.windupTimer >= e.windupMax) {
            e.isAttacking = false;
            if (e.ringRef) e.ringRef.visible = false;
            e.attackCooldown = e.type === 'warden' ? 2.2 : 2.5;
            if (e.type === 'stalker') {
              const orb = enemyOrbsRef.current.find((o) => !o.active);
              if (orb) {
                orb.active = true;
                orb.life = 3.2;
                orb.damage = e.damage;
                orb.pos.set(e.pos.x, 1.35, e.pos.z);
                const len = Math.max(0.01, Math.hypot(dx, dz));
                const spd = (extraAssist ? 8.5 : 10.5);
                orb.vel.set((dx / len) * spd, 0, (dz / len) * spd);
              }
            } else {
              // Ground slam shockwave
              spawnBurst(e.slamActivePos.x, 0.25, e.slamActivePos.z, 18, e.type === 'warden' ? '#c084fc' : '#f87171', 2.0, 6.5, 0.22, 0.45, -8, 2.0);
              const pd = Math.hypot(playerPosRef.current.x - e.slamActivePos.x, playerPosRef.current.z - e.slamActivePos.z);
              if (pd < e.slamRadius && combat.invulnTime <= 0) {
                combat.invulnTime = 0.75;
                combat.hp = Math.max(0, combat.hp - e.damage);
                shakeRef.current = Math.max(shakeRef.current, 0.4);
                gameAudio.playGeneralDamage();
                if (combat.hp <= 0) {
                  setGameState((prev) => ({...prev, status: 'GAME_OVER'}));
                }
              }
            }
          }
        } else {
          // Move toward preferred distance
          const stopDist = e.type === 'stalker' ? 11.5 : e.radius + 1.5;
          if (dist > stopDist) {
            const len = Math.max(0.01, dist);
            const moveSpd = e.speed * assistSlow * (e.drenchedTimer > 0 ? 0.72 : 1.0);
            e.pos.x += (dx / len) * moveSpd * dt;
            e.pos.z += (dz / len) * moveSpd * dt;
          }
          // Begin attack telegraph
          const triggerDist = e.type === 'stalker' ? 20 : e.slamRadius + 0.4;
          if (dist < triggerDist && e.attackCooldown <= 0) {
            e.isAttacking = true;
            e.windupTimer = 0;
            e.slamActivePos.set(e.pos.x, 0, e.pos.z);
          }
        }
      } else {
        e.isAttacking = false;
        if (e.ringRef) e.ringRef.visible = false;
      }

      // Soft separation between enemies so they don't stack
      for (const other of enemiesRef.current) {
        if (!other.alive || other.id <= e.id) continue;
        const sx = e.pos.x - other.pos.x;
        const sz = e.pos.z - other.pos.z;
        const sd = Math.hypot(sx, sz);
        const minD = e.radius + other.radius + 0.5;
        if (sd > 0.001 && sd < minD) {
          const push = (minD - sd) * 0.5;
          const nx = sx / sd;
          const nz = sz / sd;
          e.pos.x += nx * push;
          e.pos.z += nz * push;
          other.pos.x -= nx * push;
          other.pos.z -= nz * push;
        }
      }

      e.pos.x = THREE.MathUtils.clamp(e.pos.x, -halfWorld, halfWorld);
      e.pos.z = THREE.MathUtils.clamp(e.pos.z, -halfWorld, halfWorld);

      if (e.groupRef) {
        e.groupRef.position.set(e.pos.x, 0, e.pos.z);
        const bodyObj = e.groupRef.getObjectByName('enemyBody');
        if (bodyObj) {
          bodyObj.position.y = e.liftY;
          bodyObj.rotation.y = e.rotY;
          bodyObj.rotation.z = e.liftY > 0.2 ? Math.sin(t * 14 + e.id) * 0.12 : 0;
        }
      }
      if (e.shadowRef) {
        const sc = Math.max(0.45, 1 - e.liftY * 0.18);
        e.shadowRef.scale.setScalar(sc);
      }
      if (e.bodyMatRef) {
        if (e.flashTimer > 0) {
          e.bodyMatRef.emissive.set('#ffffff');
          e.bodyMatRef.emissiveIntensity = 1.4;
        } else if (e.drenchedTimer > 0) {
          e.bodyMatRef.emissive.set('#0ea5e9');
          e.bodyMatRef.emissiveIntensity = 0.55;
        } else {
          e.bodyMatRef.emissive.set('#000000');
          e.bodyMatRef.emissiveIntensity = 0;
        }
      }
    }

    // --- Update Enemy Orbs ---
    for (const o of enemyOrbsRef.current) {
      if (!o.active) continue;
      o.life -= dt;
      o.pos.addScaledVector(o.vel, dt);
      const pd = Math.hypot(o.pos.x - playerPosRef.current.x, o.pos.z - playerPosRef.current.z);
      if (pd < 0.85 && combat.invulnTime <= 0) {
        o.active = false;
        combat.invulnTime = 0.7;
        combat.hp = Math.max(0, combat.hp - o.damage);
        shakeRef.current = Math.max(shakeRef.current, 0.35);
        gameAudio.playGeneralDamage();
        spawnBurst(o.pos.x, o.pos.y, o.pos.z, 10, '#fb923c', 1.5, 4.5, 0.18, 0.3, -5, 1.2);
        if (combat.hp <= 0) setGameState((prev) => ({...prev, status: 'GAME_OVER'}));
      } else if (o.life <= 0) {
        o.active = false;
      }
      if (o.meshRef) {
        o.meshRef.visible = o.active;
        if (o.active) o.meshRef.position.copy(o.pos);
      }
    }

    // --- Update Instanced Particle Pool ---
    const pm = particleMeshRef.current;
    if (pm) {
      const pPool = particlesRef.current;
      for (let i = 0; i < pPool.length; i++) {
        const ptcl = pPool[i];
        if (!ptcl.active) {
          _dummyObj.position.set(0, -100, 0);
          _dummyObj.scale.setScalar(0.001);
          _dummyObj.updateMatrix();
          pm.setMatrixAt(i, _dummyObj.matrix);
          continue;
        }
        ptcl.life -= dt;
        if (ptcl.life <= 0) {
          ptcl.active = false;
          _dummyObj.position.set(0, -100, 0);
          _dummyObj.scale.setScalar(0.001);
          _dummyObj.updateMatrix();
          pm.setMatrixAt(i, _dummyObj.matrix);
          continue;
        }
        ptcl.vel.y += ptcl.gravity * dt;
        ptcl.pos.addScaledVector(ptcl.vel, dt);
        if (ptcl.pos.y < 0.05) {
          ptcl.pos.y = 0.05;
          ptcl.vel.y *= -0.35;
        }
        const ratio = ptcl.life / ptcl.maxLife;
        _dummyObj.position.copy(ptcl.pos);
        _dummyObj.scale.setScalar(ptcl.size * ratio);
        _dummyObj.rotation.set(t * 2 + i, t * 3, 0);
        _dummyObj.updateMatrix();
        pm.setMatrixAt(i, _dummyObj.matrix);
        _tmpColor.copy(ptcl.color);
        pm.setColorAt(i, _tmpColor);
      }
      pm.instanceMatrix.needsUpdate = true;
      if (pm.instanceColor) pm.instanceColor.needsUpdate = true;
    }

    // --- Update Follow Camera with Portrait Pullback & Micro Shake ---
    const aspect = size.width / Math.max(1, size.height);
    const portraitPull = aspect < 1 ? Math.min(1.55, 1 / Math.sqrt(Math.max(aspect, 0.45))) : 1;
    const camDist = getConfig('cameraZ') * portraitPull;
    const camH = getConfig('cameraY') * (aspect < 1 ? 1.12 : 1);
    shakeRef.current = Math.max(0, shakeRef.current - dt * 1.9);
    const sx = (Math.random() - 0.5) * shakeRef.current;
    const sy = (Math.random() - 0.5) * shakeRef.current;

    _camDesired.set(
      playerPosRef.current.x + Math.sin(camYawRef.current) * camDist + sx,
      playerPosRef.current.y + camH + sy,
      playerPosRef.current.z + Math.cos(camYawRef.current) * camDist,
    );
    camera.position.lerp(_camDesired, Math.min(1, 6.2 * dt));
    _camLookAt.set(playerPosRef.current.x, playerPosRef.current.y + PLAYER_EYE_HEIGHT, playerPosRef.current.z);
    camera.lookAt(_camLookAt);

    // Sync HUD snapshot ref (polled at 12Hz by App.tsx)
    const hud = hudRef.current;
    hud.hp = Math.round(combat.hp);
    hud.maxHp = combat.maxHp;
    hud.mana = Math.round(combat.mana);
    hud.maxMana = combat.maxMana;
    hud.fireCdRatio = Math.min(1, combat.fireCd / Math.max(0.01, getConfig('fireCooldown')));
    hud.waterCdRatio = Math.min(1, combat.waterCd / Math.max(0.01, getConfig('waterCooldown')));
    hud.dashCdRatio = Math.min(1, combat.dashCd / Math.max(0.01, getConfig('dashCooldown')));
    hud.enemiesRemaining = enemiesRef.current.filter((e) => e.alive).length;
    hud.comboCount = combat.comboCount;
    hud.bannerText = combat.bannerText;
    hud.targetName = lockedEnemy ? getEnemyLabel(lockedEnemy.type) : '';
    hud.targetHpRatio = lockedEnemy ? lockedEnemy.hp / lockedEnemy.maxHp : 0;
    hud.targetDrenched = Boolean(lockedEnemy && lockedEnemy.drenchedTimer > 0);
  });

  return (
    <group>
      <fog attach="fog" args={[THEME.fog, 36, 98]} />
      <SunLight targetPosRef={playerPosRef} />
      <ValleyEnvironment />

      {/* Player Mage + Floating Small Spellbook */}
      <RigidBody
        ref={playerBodyRef}
        colliders={false}
        mass={1}
        type="dynamic"
        position={PLAYER_SPAWN}
        linearDamping={0}
        lockRotations>
        <CapsuleCollider args={[0.45, 0.42]} position={[0, 0.87, 0]} friction={0} />
        <group ref={playerVisualRef}>
          <MageVisual state={playerAnim} dashActive={isDashingVisual} />
          <FloatingGrimoire spellStateRef={spellVisualRef} enabled={isActivePlay} />
        </group>
      </RigidBody>

      {/* Ground target lock reticle */}
      <mesh ref={targetReticleRef} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.055, 0]} visible={false}>
        <ringGeometry args={[0.84, 1.0, 28]} />
        <meshBasicMaterial color="#38bdf8" transparent opacity={0.85} side={THREE.DoubleSide} depthWrite={false} />
      </mesh>

      {/* Elemental Guardians */}
      {enemyList.map((e) => (
        <EnemyVisual key={e.id} enemy={e} showHudLabel={isActivePlay} />
      ))}

      {/* Fire Bolt Projectile Pool */}
      {fireBoltsRef.current.map((b, i) => (
        <group
          key={`fb-${i}`}
          ref={(el) => {
            b.groupRef = el;
          }}
          visible={false}>
          <mesh>
            <sphereGeometry args={[0.28, 12, 12]} />
            <meshBasicMaterial color="#fef08a" toneMapped={false} />
          </mesh>
          <mesh>
            <octahedronGeometry args={[0.46, 0]} />
            <meshBasicMaterial color="#f97316" transparent opacity={0.8} toneMapped={false} />
          </mesh>
          <pointLight color="#fb923c" intensity={10} distance={6} decay={2} />
        </group>
      ))}

      {/* Enemy Ember Orbs */}
      {enemyOrbsRef.current.map((o, i) => (
        <mesh
          key={`eo-${i}`}
          ref={(el) => {
            o.meshRef = el;
          }}
          visible={false}>
          <sphereGeometry args={[0.3, 10, 10]} />
          <meshBasicMaterial color="#fb7185" toneMapped={false} />
        </mesh>
      ))}

      {/* Water Surge Vortex Pool: Rising Columns + Rushing Ribbons + Orbiting Drops + Smash Splash Ring */}
      {vorticesRef.current.map((v, i) => (
        <group
          key={`wv-${i}`}
          ref={(el) => {
            v.rootRef = el;
          }}
          visible={false}>
          {/* Ground glowing water rune ring */}
          <mesh
            ref={(el) => {
              v.ringGlyphRef = el;
            }}
            rotation={[-Math.PI / 2, 0, 0]}
            position={[0, 0.05, 0]}>
            <ringGeometry args={[0.72, 1.0, 32]} />
            <meshBasicMaterial color="#38bdf8" transparent opacity={0.8} side={THREE.DoubleSide} depthWrite={false} />
          </mesh>
          {/* Rising pressurized water columns */}
          <group
            ref={(el) => {
              v.columnsRef = el;
            }}>
            {[0, 1, 2, 3].map((idx) => {
              const a = (idx / 4) * Math.PI * 2;
              return (
                <mesh key={idx} position={[Math.cos(a) * 1.45, 1.25, Math.sin(a) * 1.45]}>
                  <cylinderGeometry args={[0.26, 0.42, 2.5, 10]} />
                  <meshStandardMaterial
                    color="#0ea5e9"
                    emissive="#38bdf8"
                    emissiveIntensity={1.25}
                    transparent
                    opacity={0.76}
                    roughness={0.12}
                  />
                </mesh>
              );
            })}
          </group>
          {/* Rushing horizontal wave ribbon rings */}
          <group
            ref={(el) => {
              v.ribbonsRef = el;
            }}>
            <mesh position={[0, 0.9, 0]} rotation={[Math.PI / 2 + 0.14, 0, 0]}>
              <torusGeometry args={[1.65, 0.22, 8, 28]} />
              <meshStandardMaterial color="#38bdf8" emissive="#0ea5e9" emissiveIntensity={1.3} transparent opacity={0.82} roughness={0.1} />
            </mesh>
            <mesh position={[0, 1.85, 0]} rotation={[Math.PI / 2 - 0.16, 0, 0.4]}>
              <torusGeometry args={[1.42, 0.18, 8, 28]} />
              <meshStandardMaterial color="#67e8f9" emissive="#38bdf8" emissiveIntensity={1.5} transparent opacity={0.78} roughness={0.08} />
            </mesh>
            <mesh position={[0, 2.7, 0]} rotation={[Math.PI / 2 + 0.1, 0, 0.9]}>
              <torusGeometry args={[1.1, 0.14, 8, 24]} />
              <meshStandardMaterial color="#bae6fd" emissive="#7dd3fc" emissiveIntensity={1.6} transparent opacity={0.75} roughness={0.08} />
            </mesh>
          </group>
          {/* Orbiting droplet orbs */}
          <group
            ref={(el) => {
              v.orbsRef = el;
            }}>
            {[0, 1, 2, 3, 4, 5].map((idx) => {
              const a = (idx / 6) * Math.PI * 2;
              return (
                <mesh key={idx} position={[Math.cos(a) * 1.55, (idx % 2) * 0.65 - 0.3, Math.sin(a) * 1.55]}>
                  <sphereGeometry args={[0.22, 8, 8]} />
                  <meshBasicMaterial color="#e0f2fe" />
                </mesh>
              );
            })}
          </group>
          {/* Smash implosion shockwave ring */}
          <mesh
            ref={(el) => {
              v.splashRingRef = el;
            }}
            rotation={[-Math.PI / 2, 0, 0]}
            position={[0, 0.12, 0]}
            visible={false}>
            <ringGeometry args={[0.62, 1.0, 32]} />
            <meshBasicMaterial color="#bae6fd" transparent opacity={0.9} side={THREE.DoubleSide} depthWrite={false} />
          </mesh>
        </group>
      ))}

      {/* Instanced Sparks, Droplets & Steam Burst Particles */}
      <instancedMesh ref={particleMeshRef} args={[undefined, undefined, MAX_PARTICLES]} frustumCulled={false}>
        <octahedronGeometry args={[1, 0]} />
        <meshBasicMaterial color="#ffffff" toneMapped={false} />
      </instancedMesh>
    </group>
  );
}

function canCreateWebGLContext(): boolean {
  if (typeof document === 'undefined') return true;
  try {
    const probeCanvas = document.createElement('canvas');
    probeCanvas.width = 1;
    probeCanvas.height = 1;
    const gl = probeCanvas.getContext('webgl2');
    if (!gl) return false;
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    probeCanvas.width = 0;
    probeCanvas.height = 0;
    return true;
  } catch {
    return false;
  }
}

function WebGlUnavailableFallback() {
  return (
    <div role="alert" className="w-full h-full flex items-center justify-center bg-slate-950 text-slate-200 p-6 text-center text-sm">
      3D graphics unavailable on this device or browser tab.
    </div>
  );
}

const WEBGL_CONTEXT_ERROR_RE = /webgl2? context/i;

class CanvasErrorBoundary extends Component {
  declare readonly props: {readonly children: React.ReactNode};
  state: {readonly error: Error | null} = {error: null};

  static getDerivedStateFromError(error: Error) {
    return {error};
  }

  componentDidCatch(error: Error) {
    if (WEBGL_CONTEXT_ERROR_RE.test(error?.message ?? '')) console.error(error);
  }

  render(): React.ReactNode {
    if (this.state.error) {
      if (!WEBGL_CONTEXT_ERROR_RE.test(this.state.error.message ?? '')) throw this.state.error;
      return <WebGlUnavailableFallback />;
    }
    return this.props.children;
  }
}

function CanvasSleepInvalidator({
  status,
  visible,
}: {
  readonly status: GameState['status'];
  readonly visible: boolean;
}) {
  const invalidate = useThree((s) => s.invalidate);
  const gl = useThree((s) => s.gl);
  const frameloop = useThree((s) => s.frameloop);
  const prevFrameloopRef = useRef(frameloop);

  useEffect(() => {
    const prev = prevFrameloopRef.current;
    prevFrameloopRef.current = frameloop;
    if (!visible || frameloop === 'never' || typeof invalidate !== 'function') return;
    if (status === 'PAUSED' || prev !== 'always') invalidate();
    const canvas = gl?.domElement;
    if (status !== 'PAUSED' || !canvas) return;
    const onRestore = () => invalidate();
    canvas.addEventListener('webglcontextrestored', onRestore);
    return () => canvas.removeEventListener('webglcontextrestored', onRestore);
  }, [frameloop, gl, invalidate, status, visible]);
  return null;
}

export function Game({
  gameState,
  setGameState,
  gameStateRef,
  externalInputRef,
  touchRef,
  isGameMenuOpen,
  isHowToPlayOpen,
  assistOnRef,
  hudRef,
}: {
  gameState: GameState;
  setGameState: React.Dispatch<React.SetStateAction<GameState>>;
  gameStateRef: MutableRefObject<GameState>;
  externalInputRef?: MutableRefObject<InputSnapshot>;
  touchRef: MutableRefObject<TouchState>;
  isGameMenuOpen: boolean;
  isHowToPlayOpen: boolean;
  assistOnRef: MutableRefObject<boolean>;
  hudRef: MutableRefObject<HudSnapshot>;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useInput(containerRef, {enabled: true, externalInputRef});
  const [webGlAvailable, setWebGlAvailable] = useState(canCreateWebGLContext);
  const isPageVisible = usePageVisibility();
  const pgWindow = typeof window !== 'undefined' ? (window as PlaygroundWindow) : undefined;
  const isHeadlessRenderThrottled =
    pgWindow?.__PLAYGROUND_RENDER_ON_CAPTURE__ === true ||
    typeof pgWindow?.__PLAYGROUND_WRAP_WEBGL_RENDERER__ === 'function';

  const createGlRenderer = useCallback((defaultProps: Record<string, unknown>) => {
    try {
      const context =
        !defaultProps.context && defaultProps.canvas instanceof HTMLCanvasElement
          ? (defaultProps.canvas.getContext('webgl2', {
              alpha: false,
              antialias: false,
              powerPreference: 'high-performance',
              preserveDrawingBuffer: false,
            }) ?? undefined)
          : undefined;
      const renderer = new THREE.WebGLRenderer({
        ...defaultProps,
        ...(context ? {context} : {}),
        alpha: false,
        antialias: false,
        powerPreference: 'high-performance',
        preserveDrawingBuffer: false,
      });
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.05;
      return renderer;
    } catch (err) {
      console.error(err);
      setWebGlAvailable(false);
      return new Promise<never>(() => {});
    }
  }, []);

  const pausedSim = gameState.status !== 'PLAYING' || isGameMenuOpen || isHowToPlayOpen;
  const initialCamera = useMemo(
    () => ({
      fov: getConfig('fov'),
      near: 0.2,
      far: 240,
      position: [0, getConfig('cameraY'), getConfig('cameraZ')] as [number, number, number],
    }),
    [],
  );
  const initialScene = useMemo(
    () => ({background: new THREE.Color(getConfig('backgroundColor'))}),
    [],
  );

  return (
    <div ref={containerRef} className="w-full h-full canvas-wrapper">
      {webGlAvailable ? (
        <CanvasErrorBoundary>
          <Canvas
            frameloop={
              !isPageVisible
                ? 'never'
                : (isGameMenuOpen || isHowToPlayOpen) && !isHeadlessRenderThrottled
                  ? 'demand'
                  : 'always'
            }
            shadows
            dpr={[1, 1.25]}
            camera={initialCamera}
            gl={createGlRenderer}
            scene={initialScene}>
            <CanvasSleepInvalidator status={isGameMenuOpen ? 'PAUSED' : gameState.status} visible={isPageVisible} />
            <Suspense fallback={null}>
              <ambientLight color={getConfig('ambientColor')} intensity={getConfig('ambientIntensity')} />
              <hemisphereLight
                color={getConfig('hemiSkyColor')}
                groundColor={getConfig('hemiGroundColor')}
                intensity={getConfig('hemiIntensity')}
              />
              <Physics
                gravity={[0, getConfig('gravity'), 0]}
                paused={pausedSim}
                timeStep={1 / 60}
                interpolate={false}>
                <Scene
                  gameState={gameState}
                  setGameState={setGameState}
                  inputRef={inputRef}
                  touchRef={touchRef}
                  gameStateRef={gameStateRef}
                  isGameMenuOpen={isGameMenuOpen}
                  isHowToPlayOpen={isHowToPlayOpen}
                  assistOnRef={assistOnRef}
                  hudRef={hudRef}
                />
              </Physics>
              <EffectComposer multisampling={4}>
                <Bloom luminanceThreshold={1.08} luminanceSmoothing={0.85} intensity={0.42} mipmapBlur />
              </EffectComposer>
            </Suspense>
          </Canvas>
        </CanvasErrorBoundary>
      ) : (
        <WebGlUnavailableFallback />
      )}
    </div>
  );
}
