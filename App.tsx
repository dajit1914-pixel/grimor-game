// tslint:disable
/* eslint-disable */
import {Pause, Play, RotateCw, Volume2, VolumeX, Zap} from 'lucide-react';
import React, {useCallback, useEffect, useRef, useState} from 'react';
import {TOTAL_TRIALS, getConfig} from './constants';
import {Game} from './Game';
import {createInitialInputSnapshot, type InputSnapshot} from './input';
import {
  FloatingStick,
  TapButton,
  createTouchState,
  useTouchMode,
  useTouchReset,
} from './TouchControls';
import {type HudSnapshot} from './types';
import BackgroundMusic from './musicPlayer';
import {GameState, MenuOverlay, gameAudio} from './utils/helper';
import {
  usePlayground,
  usePlaygroundGameLifecycle,
  usePlaygroundResume,
} from './playgroundSdk';

function createInitialHud(): HudSnapshot {
  const maxHp = getConfig('maxHealth');
  const maxMana = getConfig('maxMana');
  return {
    hp: maxHp,
    maxHp,
    mana: maxMana,
    maxMana,
    fireCdRatio: 0,
    waterCdRatio: 0,
    dashCdRatio: 0,
    enemiesRemaining: 3,
    comboCount: 0,
    bannerText: '',
    targetName: '',
    targetHpRatio: 0,
    targetDrenched: false,
  };
}

export default function App() {
  // --- PLAYGROUND SDK INTEGRATION ---
  const {sdk, isReady} = usePlayground();
  const sharedInputRef = useRef<InputSnapshot>(createInitialInputSnapshot());
  const touchRef = useRef(createTouchState());
  const showTouchControls = useTouchMode(touchRef);
  const hudRef = useRef<HudSnapshot>(createInitialHud());

  // Do not remove: Playground save/resume
  const {initialLevel, initialScore, persistenceEnabled, autoStartPending} =
    usePlaygroundResume({
      isReady,
      onAutoStart: () => {
        if (gameStateRef.current.status === 'START') {
          initGame();
        }
      },
    });

  const startLevel = Math.min(Math.max(1, initialLevel), TOTAL_TRIALS);
  const startScore = initialScore;

  const levelStartScoreRef = useRef(startScore);
  const prevLevelRef = useRef(startLevel);
  const runWonRef = useRef(false);

  const [gameState, setGameState] = useState<GameState>({
    status: 'START',
    score: startScore,
    level: startLevel,
  });
  const gameStateRef = useRef(gameState);
  gameStateRef.current = gameState;

  const [gameKey, setGameKey] = useState(0);
  const [isGameMenuOpen, setIsGameMenuOpen] = useState(false);
  const [isHowToPlayOpen, setIsHowToPlayOpen] = useState(false);
  const [howToReturnTo, setHowToReturnTo] = useState<'START' | 'MENU'>('START');
  const [sfxMuted, setSfxMuted] = useState(false);
  const [musicMuted, setMusicMuted] = useState(false);
  const [assistOn, setAssistOn] = useState(false);
  const assistOnRef = useRef(assistOn);
  assistOnRef.current = assistOn;

  const [hud, setHud] = useState<HudSnapshot>(() => createInitialHud());

  // Must come after gameState & isGameMenuOpen declarations
  useTouchReset(touchRef, gameState.status, showTouchControls, isGameMenuOpen);

  useEffect(() => {
    if (gameState.level !== prevLevelRef.current) {
      prevLevelRef.current = gameState.level;
      levelStartScoreRef.current = gameStateRef.current.score;
    }
  }, [gameState.level]);

  useEffect(() => {
    if (gameState.status === 'VICTORY') {
      runWonRef.current = true;
      gameAudio.playVictoryFanfare();
    } else if (gameState.status === 'GAME_OVER') {
      gameAudio.playDefeatMotif();
    } else if (gameState.status === 'LEVEL_COMPLETE') {
      gameAudio.playLevelUpStinger();
    }
  }, [gameState.status]);

  useEffect(() => {
    (window as unknown as Record<string, unknown>).canHandleBackKey = [
      'PLAYING',
      'PAUSED',
    ].includes(gameState.status);
  }, [gameState.status]);

  // Escape key toggles Game Menu / closes How to Play while keeping status PLAYING
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' && e.code !== 'Escape') return;
      if (isHowToPlayOpen) {
        e.preventDefault();
        setIsHowToPlayOpen(false);
        return;
      }
      if (gameStateRef.current.status === 'PLAYING') {
        e.preventDefault();
        setIsGameMenuOpen((open) => !open);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isHowToPlayOpen]);

  // Poll HUD snapshot at ~12 Hz (never triggers 60Hz re-renders)
  useEffect(() => {
    if (gameState.status !== 'PLAYING' || isGameMenuOpen || isHowToPlayOpen) return;
    const id = window.setInterval(() => {
      setHud({...hudRef.current});
    }, 85);
    return () => window.clearInterval(id);
  }, [gameState.status, isGameMenuOpen, isHowToPlayOpen]);

  const startRun = useCallback(
    (level: number, score: number) => {
      const clampedLevel = Math.min(Math.max(1, level), TOTAL_TRIALS);
      levelStartScoreRef.current = score;
      prevLevelRef.current = clampedLevel;
      runWonRef.current = false;
      Object.assign(sharedInputRef.current, createInitialInputSnapshot());
      const freshHud = createInitialHud();
      hudRef.current = freshHud;
      setHud(freshHud);
      setIsGameMenuOpen(false);
      setIsHowToPlayOpen(false);
      setGameState((prev) => ({
        ...prev,
        status: 'PLAYING',
        level: clampedLevel,
        score,
      }));
      setGameKey((prev) => prev + 1);
      sdk.startGame();
    },
    [sdk],
  );

  const initGame = useCallback(() => {
    gameAudio.resume();
    gameAudio.playCrispClick();
    if (persistenceEnabled && !runWonRef.current) {
      startRun(gameStateRef.current.level, levelStartScoreRef.current);
    } else {
      startRun(1, 0);
    }
  }, [startRun, persistenceEnabled]);

  const resetGame = useCallback(() => {
    gameAudio.resume();
    gameAudio.playCrispClick();
    startRun(1, 0);
  }, [startRun]);

  const advanceNextTrial = useCallback(() => {
    gameAudio.resume();
    gameAudio.playCrispClick();
    const nextLvl = Math.min(TOTAL_TRIALS, gameStateRef.current.level + 1);
    startRun(nextLvl, gameStateRef.current.score);
  }, [startRun]);

  const quitToMenu = useCallback(() => {
    gameAudio.playCrispClick();
    setIsGameMenuOpen(false);
    setIsHowToPlayOpen(false);
    setGameState((prev) => ({...prev, status: 'START'}));
  }, []);

  const openHowToPlay = useCallback((source: 'START' | 'MENU') => {
    gameAudio.playCrispClick();
    setHowToReturnTo(source);
    setIsHowToPlayOpen(true);
  }, []);

  usePlaygroundGameLifecycle(gameState, sdk);

  // Auto-start when ?autoplay is in URL
  const hasAutoplayed = useRef(false);
  useEffect(() => {
    if (!hasAutoplayed.current && new URLSearchParams(window.location.search).has('autoplay')) {
      hasAutoplayed.current = true;
      initGame();
    }
  }, [initGame]);

  const isMusicPlaying = ['PLAYING', 'PAUSED', 'LEVEL_COMPLETE'].includes(gameState.status);
  const hpPct = Math.max(0, Math.min(100, (hud.hp / Math.max(1, hud.maxHp)) * 100));
  const manaPct = Math.max(0, Math.min(100, (hud.mana / Math.max(1, hud.maxMana)) * 100));

  return (
    <div
      className="fixed inset-0 overflow-hidden touch-none flex flex-col bg-sky-200 text-white select-none"
      style={{fontFamily: getConfig('fontFamily')}}>
      <BackgroundMusic
        url={getConfig('backgroundMusicUrl')}
        isPlaying={isMusicPlaying}
        isMuted={musicMuted}
        volume={getConfig('defaultMusicVolume')}
      />

      {/* Compact Top HUD Header (zero overflow at 360px, Menu exclusively top-right) */}
      {gameState.status === 'PLAYING' && (
        <header className="w-full max-w-full overflow-x-hidden flex flex-wrap items-center justify-between gap-x-1.5 gap-y-1 px-2 sm:px-3 py-1.5 bg-slate-900/75 backdrop-blur-sm border-b border-sky-200/20 z-20 shrink-0 pointer-events-none">
          <div className="flex flex-wrap items-center gap-x-1.5 gap-y-1 min-w-0">
            <div className="px-1.5 py-0.5 rounded bg-slate-800/90 border border-amber-300/40 text-[10px] sm:text-xs font-bold text-amber-200 whitespace-nowrap">
              <span className="max-[400px]:hidden">SCORE </span>
              {gameState.score}
            </div>
            <div className="px-1.5 py-0.5 rounded bg-slate-800/90 border border-sky-300/40 text-[10px] sm:text-xs font-bold text-sky-200 whitespace-nowrap">
              T{gameState.level}/{TOTAL_TRIALS}
              <span className="max-[400px]:hidden"> · {hud.enemiesRemaining} FOES</span>
            </div>
            <div className="flex items-center gap-1 px-1.5 py-0.5 rounded bg-slate-800/90 border border-emerald-400/40 text-[10px] sm:text-xs whitespace-nowrap">
              <span className="text-emerald-300 font-bold">HP</span>
              <div className="w-12 sm:w-16 h-2 rounded-full bg-slate-950 overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-emerald-500 to-lime-400 transition-all duration-100"
                  style={{width: `${hpPct}%`}}
                />
              </div>
              <span className="max-[400px]:hidden text-emerald-100 font-mono">{hud.hp}</span>
            </div>
            <div className="flex items-center gap-1 px-1.5 py-0.5 rounded bg-slate-800/90 border border-cyan-400/40 text-[10px] sm:text-xs whitespace-nowrap">
              <span className="text-cyan-300 font-bold">MP</span>
              <div className="w-10 sm:w-14 h-2 rounded-full bg-slate-950 overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-sky-500 to-cyan-300 transition-all duration-100"
                  style={{width: `${manaPct}%`}}
                />
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              gameAudio.playCrispClick();
              setIsGameMenuOpen((open) => !open);
            }}
            data-testid="menu-button"
            className="shrink-0 pointer-events-auto px-2.5 py-1 min-h-[34px] rounded-lg bg-slate-800/95 hover:bg-slate-700 border border-amber-300/50 text-amber-100 text-xs font-bold flex items-center gap-1 transition-colors">
            <Pause size={14} />
            <span>Menu</span>
          </button>
        </header>
      )}

      {/* 3D Canvas Container */}
      <div className="flex-1 w-full min-h-0 relative overflow-hidden">
        <Game
          key={gameKey}
          gameState={gameState}
          setGameState={setGameState}
          gameStateRef={gameStateRef}
          externalInputRef={sharedInputRef}
          touchRef={touchRef}
          isGameMenuOpen={isGameMenuOpen}
          isHowToPlayOpen={isHowToPlayOpen}
          assistOnRef={assistOnRef}
          hudRef={hudRef}
        />

        {/* Slim non-blocking Event Banner (Steam Burst / Trial start) */}
        {gameState.status === 'PLAYING' && !isGameMenuOpen && !isHowToPlayOpen && hud.bannerText && (
          <div className="absolute top-3 left-1/2 -translate-x-1/2 pointer-events-none z-10">
            <div className="px-3 py-1 rounded-full bg-slate-900/75 border border-cyan-300/60 text-cyan-100 text-xs font-bold tracking-wider uppercase whitespace-nowrap shadow-md">
              {hud.bannerText}
            </div>
          </div>
        )}

        {/* Desktop Spell Cooldown Bar (hidden on touch mode so zero bottom-corner overlap!) */}
        {gameState.status === 'PLAYING' && !isGameMenuOpen && !isHowToPlayOpen && !showTouchControls && (
          <div className="absolute bottom-3 left-1/2 -translate-x-1/2 pointer-events-none z-10 flex items-center gap-2">
            <SpellChip label="FIRE" keyHint="F" cdRatio={hud.fireCdRatio} colorClass="border-orange-400/80 bg-orange-950/75 text-orange-200" fillClass="bg-orange-400/45" />
            <SpellChip label="WATER" keyHint="E" cdRatio={hud.waterCdRatio} colorClass="border-sky-400/80 bg-sky-950/75 text-sky-200" fillClass="bg-sky-400/45" />
            <SpellChip label="DASH" keyHint="SPC" cdRatio={hud.dashCdRatio} colorClass="border-teal-300/80 bg-teal-950/75 text-teal-200" fillClass="bg-teal-300/45" />
            <div className="hidden sm:flex items-center px-2 py-1 rounded-lg bg-slate-900/65 border border-white/15 text-[10px] text-slate-200 whitespace-nowrap">
              WASD Move · Q/R Orbit
            </div>
          </div>
        )}
      </div>

      {/* Two-Thumb Touch Controls (DOM sibling outside <Game /> / .canvas-wrapper) */}
      {showTouchControls && gameState.status === 'PLAYING' && !isGameMenuOpen && !isHowToPlayOpen && (
        <div className="absolute inset-0 z-30 pointer-events-none">
          <FloatingStick
            touch={touchRef}
            radius={getConfig('stickRadiusPx')}
            axis="xy"
            className="left-8 w-[calc(50%-40px)] max-w-[200px] h-[45%] max-h-[200px] min-h-[120px]"
            style={{bottom: 'calc(28px + env(safe-area-inset-bottom, 0px))'}}
          />
          <div
            className="absolute right-8 flex flex-wrap justify-end items-end gap-2.5 max-w-[calc(50%-40px)]"
            style={{bottom: 'calc(28px + env(safe-area-inset-bottom, 0px))'}}>
            <TapButton
              touch={touchRef}
              name="dash"
              className="min-w-[52px] min-h-[52px] w-14 h-14 sm:w-16 sm:h-16 rounded-full border-2 border-teal-200 bg-teal-600/80 text-white text-[11px] font-bold shrink-0 shadow-lg flex items-center justify-center">
              DASH
            </TapButton>
            <TapButton
              touch={touchRef}
              name="fire"
              className="min-w-[56px] min-h-[56px] w-16 h-16 sm:w-16 sm:h-16 rounded-full border-2 border-amber-200 bg-orange-600/85 text-white text-[11px] font-bold shrink-0 shadow-lg flex items-center justify-center">
              FIRE
            </TapButton>
            <TapButton
              touch={touchRef}
              name="water"
              className="min-w-[56px] min-h-[56px] w-16 h-16 sm:w-20 sm:h-20 rounded-full border-2 border-cyan-100 bg-sky-600/85 text-white text-[11px] font-bold shrink-0 shadow-lg flex items-center justify-center">
              WATER
            </TapButton>
          </div>
        </div>
      )}

      {/* START Overlay (gated on !autoStartPending for Save/Resume) */}
      {gameState.status === 'START' && !autoStartPending && !isHowToPlayOpen && (
        <MenuOverlay tone="neutral" zIndex={40} backdropClassName="bg-slate-950/60 backdrop-blur-[2px]">
          <div className="w-full max-w-md max-h-[calc(100dvh-16px)] overflow-y-auto flex flex-col items-center bg-slate-900/95 border-2 border-sky-400/50 rounded-2xl p-5 [@media(max-height:450px)]:p-3 gap-3 [@media(max-height:450px)]:gap-1.5 shadow-2xl">
            <div className="px-2.5 py-0.5 rounded-full bg-sky-500/20 border border-sky-300/40 text-sky-200 text-[10px] font-bold uppercase tracking-widest [@media(max-height:450px)]:hidden">
              Elemental Open Valley
            </div>
            <h1 className="text-3xl sm:text-4xl [@media(max-height:450px)]:text-2xl leading-tight font-black text-amber-300 text-center tracking-wide">
              {getConfig('title')}
            </h1>
            <p className="text-xs sm:text-sm text-sky-100/90 text-center line-clamp-2">
              Wield a floating spellbook across a sunlit valley. Raise rushing water vortices and unleash blazing fire bolts.
            </p>
            <div className="w-full grid grid-cols-1 [@media(max-height:450px)]:grid-cols-2 gap-2">
              <button
                type="button"
                onClick={initGame}
                autoFocus
                data-testid="start-button"
                className="min-h-[48px] w-full bg-gradient-to-r from-sky-500 to-cyan-400 hover:from-sky-400 hover:to-cyan-300 text-slate-950 px-5 py-2.5 [@media(max-height:450px)]:py-2 rounded-xl font-black text-base sm:text-lg [@media(max-height:450px)]:text-sm transition-colors flex items-center justify-center gap-2 shadow-lg">
                <Play size={20} />
                START GAME
              </button>
              <button
                type="button"
                onClick={() => openHowToPlay('START')}
                className="min-h-[48px] w-full bg-slate-800 hover:bg-slate-700 border border-amber-300/40 text-amber-100 px-5 py-2.5 [@media(max-height:450px)]:py-2 rounded-xl font-bold text-sm transition-colors flex items-center justify-center">
                How to Play
              </button>
            </div>
          </div>
        </MenuOverlay>
      )}

      {/* PAUSE / GAME MENU Overlay (ONLY Resume full-width above 2-col grid) */}
      {isGameMenuOpen && !isHowToPlayOpen && (
        <MenuOverlay tone="neutral" zIndex={45} backdropClassName="bg-slate-950/80">
          <div className="w-full max-w-md max-h-[calc(100dvh-16px)] overflow-y-auto flex flex-col items-center bg-slate-900 border-2 border-amber-300/50 rounded-2xl p-5 [@media(max-height:450px)]:p-3 gap-3 [@media(max-height:450px)]:gap-1.5 shadow-2xl">
            <h2 className="text-3xl sm:text-4xl [@media(max-height:450px)]:text-2xl leading-tight font-black text-amber-300 text-center">
              Game Menu
            </h2>
            <button
              type="button"
              autoFocus
              onClick={() => {
                gameAudio.playCrispClick();
                setIsGameMenuOpen(false);
              }}
              className="min-h-[48px] w-full bg-sky-500 hover:bg-sky-400 text-slate-950 px-4 py-2.5 [@media(max-height:450px)]:py-2 rounded-xl font-black text-base sm:text-lg [@media(max-height:450px)]:text-sm transition-colors flex items-center justify-center gap-2">
              <Play size={20} />
              Resume
            </button>
            <div className="w-full grid grid-cols-2 gap-2 [@media(max-height:450px)]:gap-1.5">
              <button
                type="button"
                onClick={() => {
                  gameAudio.playCrispClick();
                  setIsGameMenuOpen(false);
                  startRun(gameStateRef.current.level, levelStartScoreRef.current);
                }}
                className="min-h-[48px] px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-600 text-white text-xs sm:text-sm font-bold flex items-center justify-center gap-1.5">
                <RotateCw size={15} />
                Try Level Again
              </button>
              <button
                type="button"
                onClick={quitToMenu}
                className="min-h-[48px] px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-600 text-rose-200 text-xs sm:text-sm font-bold flex items-center justify-center">
                Quit to Menu
              </button>
              <button
                type="button"
                onClick={() => {
                  const muted = gameAudio.toggleMute();
                  setSfxMuted(muted);
                }}
                className="min-h-[48px] px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-600 text-sky-100 text-xs sm:text-sm font-bold flex items-center justify-center gap-1.5">
                {sfxMuted ? <VolumeX size={15} /> : <Volume2 size={15} />}
                SFX: {sfxMuted ? 'Off' : 'On'}
              </button>
              <button
                type="button"
                onClick={() => setMusicMuted((m) => !m)}
                className="min-h-[48px] px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-600 text-sky-100 text-xs sm:text-sm font-bold flex items-center justify-center gap-1.5">
                {musicMuted ? <VolumeX size={15} /> : <Volume2 size={15} />}
                Music: {musicMuted ? 'Off' : 'On'}
              </button>
              <button
                type="button"
                onClick={() => {
                  gameAudio.playCrispClick();
                  setAssistOn((a) => !a);
                }}
                className="min-h-[48px] px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-600 text-amber-100 text-xs sm:text-sm font-bold flex items-center justify-center gap-1.5">
                <Zap size={15} />
                Assist: {assistOn ? 'On' : 'Off'}
              </button>
              <button
                type="button"
                onClick={() => openHowToPlay('MENU')}
                className="min-h-[48px] px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-sky-400/50 text-sky-200 text-xs sm:text-sm font-bold flex items-center justify-center">
                How to Play
              </button>
            </div>
          </div>
        </MenuOverlay>
      )}

      {/* HOW TO PLAY Overlay (higher z-index & dark solid card, returns to exact source screen) */}
      {isHowToPlayOpen && (
        <MenuOverlay tone="neutral" zIndex={60} backdropClassName="bg-black/90">
          <div className="w-full max-w-md max-h-[calc(100dvh-16px)] overflow-y-auto flex flex-col items-center bg-slate-900 border-2 border-cyan-300/60 rounded-2xl p-5 [@media(max-height:450px)]:p-3 gap-3 [@media(max-height:450px)]:gap-1.5 shadow-2xl">
            <h2 className="text-2xl sm:text-3xl [@media(max-height:450px)]:text-xl font-black text-cyan-300 text-center">
              How to Play
            </h2>
            <div className="w-full flex flex-col gap-1.5 text-xs sm:text-sm text-slate-100">
              <div className="flex justify-between gap-2 bg-slate-800 px-3 py-1.5 rounded-lg">
                <span className="font-bold text-amber-200">Move</span>
                <span className="text-right">WASD / Arrows / Left Stick</span>
              </div>
              <div className="flex justify-between gap-2 bg-slate-800 px-3 py-1.5 rounded-lg">
                <span className="font-bold text-orange-300">Fire Bolt</span>
                <span className="text-right">F / J / Left Click / FIRE</span>
              </div>
              <div className="flex justify-between gap-2 bg-slate-800 px-3 py-1.5 rounded-lg">
                <span className="font-bold text-sky-300">Water Surge</span>
                <span className="text-right">E / K / Right Click / WATER</span>
              </div>
              <div className="flex justify-between gap-2 bg-slate-800 px-3 py-1.5 rounded-lg">
                <span className="font-bold text-teal-300">Arcane Dash</span>
                <span className="text-right">Space / Shift / DASH</span>
              </div>
              <div className="flex justify-between gap-2 bg-slate-800 px-3 py-1.5 rounded-lg">
                <span className="font-bold text-slate-300">Orbit Camera</span>
                <span className="text-right">Q / R or Mouse Drag</span>
              </div>
            </div>
            <p className="text-xs text-cyan-100/90 text-center">
              Cast Water Surge so water rises, rushes around your opponent, and smashes them. Strike a soaked foe with Fire Bolt for a Steam Burst combo.
            </p>
            <button
              type="button"
              autoFocus
              onClick={() => {
                gameAudio.playCrispClick();
                setIsHowToPlayOpen(false);
                if (howToReturnTo === 'MENU') setIsGameMenuOpen(true);
              }}
              className="min-h-[48px] w-full bg-cyan-400 hover:bg-cyan-300 text-slate-950 px-5 py-2.5 rounded-xl font-black text-sm sm:text-base transition-colors">
              Close
            </button>
          </div>
        </MenuOverlay>
      )}

      {/* LEVEL COMPLETE (Trials 1 & 2) */}
      {gameState.status === 'LEVEL_COMPLETE' && (
        <MenuOverlay tone="victory" zIndex={50} backdropClassName="bg-emerald-950/80">
          <div className="w-full max-w-md max-h-[calc(100dvh-16px)] overflow-y-auto flex flex-col items-center bg-slate-900 border-2 border-emerald-400/70 rounded-2xl p-5 [@media(max-height:450px)]:p-3 gap-3 [@media(max-height:450px)]:gap-1.5 shadow-2xl">
            <h2 className="text-3xl sm:text-4xl [@media(max-height:450px)]:text-2xl leading-tight font-black text-emerald-300 text-center">
              Trial {gameState.level} Cleared
            </h2>
            <p className="text-sm text-emerald-100 text-center">Score: {gameState.score}</p>
            <button
              type="button"
              autoFocus
              onClick={advanceNextTrial}
              data-testid="start-button"
              className="min-h-[48px] w-full bg-emerald-400 hover:bg-emerald-300 text-slate-950 px-5 py-2.5 rounded-xl font-black text-base transition-colors flex items-center justify-center gap-2">
              <Play size={20} />
              Next Trial
            </button>
          </div>
        </MenuOverlay>
      )}

      {/* GAME OVER */}
      {gameState.status === 'GAME_OVER' && (
        <MenuOverlay tone="danger" zIndex={50} backdropClassName="bg-rose-950/80">
          <div className="w-full max-w-md max-h-[calc(100dvh-16px)] overflow-y-auto flex flex-col items-center bg-slate-900 border-2 border-rose-400/70 rounded-2xl p-5 [@media(max-height:450px)]:p-3 gap-3 [@media(max-height:450px)]:gap-1.5 shadow-2xl">
            <h2 className="text-3xl sm:text-4xl [@media(max-height:450px)]:text-2xl leading-tight font-black text-rose-300 text-center">
              Defeated
            </h2>
            <p className="text-sm text-rose-100 text-center">Final Score: {gameState.score}</p>
            <div className="w-full grid grid-cols-1 [@media(max-height:450px)]:grid-cols-2 gap-2">
              <button
                type="button"
                autoFocus
                onClick={initGame}
                data-testid="start-button"
                className="min-h-[48px] w-full bg-rose-400 hover:bg-rose-300 text-slate-950 px-5 py-2.5 rounded-xl font-black text-base transition-colors flex items-center justify-center gap-2">
                <RotateCw size={18} />
                TRY AGAIN
              </button>
              <button
                type="button"
                onClick={quitToMenu}
                className="min-h-[48px] w-full bg-slate-800 hover:bg-slate-700 border border-slate-600 text-white px-5 py-2.5 rounded-xl font-bold text-sm transition-colors">
                Main Menu
              </button>
            </div>
          </div>
        </MenuOverlay>
      )}

      {/* VICTORY */}
      {gameState.status === 'VICTORY' && (
        <MenuOverlay tone="victory" zIndex={50} backdropClassName="bg-emerald-950/80">
          <div className="w-full max-w-md max-h-[calc(100dvh-16px)] overflow-y-auto flex flex-col items-center bg-slate-900 border-2 border-amber-300/80 rounded-2xl p-5 [@media(max-height:450px)]:p-3 gap-3 [@media(max-height:450px)]:gap-1.5 shadow-2xl">
            <h2 className="text-3xl sm:text-4xl [@media(max-height:450px)]:text-2xl leading-tight font-black text-amber-300 text-center">
              Vale Restored!
            </h2>
            <p className="text-sm text-emerald-100 text-center">Final Score: {gameState.score}</p>
            <div className="w-full grid grid-cols-1 [@media(max-height:450px)]:grid-cols-2 gap-2">
              <button
                type="button"
                autoFocus
                onClick={resetGame}
                data-testid="start-button"
                className="min-h-[48px] w-full bg-amber-300 hover:bg-amber-200 text-slate-950 px-5 py-2.5 rounded-xl font-black text-base transition-colors flex items-center justify-center gap-2">
                <RotateCw size={18} />
                PLAY AGAIN
              </button>
              <button
                type="button"
                onClick={quitToMenu}
                className="min-h-[48px] w-full bg-slate-800 hover:bg-slate-700 border border-slate-600 text-white px-5 py-2.5 rounded-xl font-bold text-sm transition-colors">
                Main Menu
              </button>
            </div>
          </div>
        </MenuOverlay>
      )}
    </div>
  );
}

function SpellChip({
  label,
  keyHint,
  cdRatio,
  colorClass,
  fillClass,
}: {
  label: string;
  keyHint: string;
  cdRatio: number;
  colorClass: string;
  fillClass: string;
}) {
  const ready = cdRatio <= 0.01;
  return (
    <div
      className={`relative overflow-hidden px-2.5 py-1 rounded-lg border text-[10px] sm:text-xs font-bold flex items-center gap-1.5 whitespace-nowrap ${colorClass} ${ready ? 'opacity-100' : 'opacity-70'}`}>
      {!ready && (
        <div
          className={`absolute inset-y-0 left-0 pointer-events-none ${fillClass}`}
          style={{width: `${Math.round(cdRatio * 100)}%`}}
        />
      )}
      <span className="relative z-10 px-1 py-0 rounded bg-black/40 text-[9px] font-mono">
        {keyHint}
      </span>
      <span className="relative z-10">{label}</span>
    </div>
  );
}
