// tslint:disable
/* eslint-disable */
import React, {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type MutableRefObject,
  type RefObject,
} from 'react';

export type OverlayTone = 'neutral' | 'danger' | 'victory';

export interface OverlayProps {
  title: string;
  description?: string;
  actionLabel: string;
  onAction: () => void;
  icon?: React.ReactNode;
  tone?: OverlayTone;
  autoFocus?: boolean;
  children?: React.ReactNode;
}

const TONE_CLASS: Record<OverlayTone, string> = {
  neutral: 'bg-black/70',
  danger: 'bg-red-900/80',
  victory: 'bg-emerald-900/80',
};

const BUTTON_CLASS: Record<OverlayTone, string> = {
  neutral: 'hover:bg-yellow-400',
  danger: 'hover:bg-red-400',
  victory: 'hover:bg-emerald-400',
};

export function useAutoFocus<T extends HTMLElement>(enabled = true) {
  const ref = useRef<T>(null);
  useEffect(() => {
    if (enabled && ref.current) {
      ref.current.focus();
    }
  }, [enabled]);
  return ref;
}

function isVisible(el: HTMLElement): boolean {
  const rect = el.getBoundingClientRect();
  if (rect.width === 0 || rect.height === 0) return false;
  const style = window.getComputedStyle(el);
  return style.visibility !== 'hidden' && style.display !== 'none' && !el.closest('[inert]');
}

function getActiveTvScope(): HTMLElement | null {
  const scopes = Array.from(document.querySelectorAll<HTMLElement>('[data-tv-scope]')).filter(isVisible);
  return scopes.length ? scopes[scopes.length - 1] : null;
}

export function useOverlayFocusNavigation(containerRef: RefObject<HTMLElement>, autoFocus = true): void {
  useEffect(() => {
    const container = containerRef.current;
    if (autoFocus && container) {
      const activeScope = getActiveTvScope();
      const isBlockedByExternalScope =
        activeScope != null && !container.contains(activeScope) && !activeScope.contains(container);
      const active = document.activeElement;
      const alreadyFocusedInside =
        active instanceof HTMLElement && active !== document.body && container.contains(active);
      if (!isBlockedByExternalScope && !alreadyFocusedInside) {
        const focusables = Array.from(
          container.querySelectorAll<HTMLElement>('button:not([disabled]), [data-tv-focusable]'),
        );
        const target =
          container.querySelector<HTMLElement>('[data-testid="start-button"]') ??
          focusables.find(isVisible) ??
          focusables[0];
        target?.focus();
      }
    }

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented) return;
      const currentContainer = containerRef.current;
      if (!currentContainer) return;
      const isDown = e.key === 'ArrowDown' || e.code === 'ArrowDown';
      const isUp = e.key === 'ArrowUp' || e.code === 'ArrowUp';
      const isRight = e.key === 'ArrowRight' || e.code === 'ArrowRight';
      const isLeft = e.key === 'ArrowLeft' || e.code === 'ArrowLeft';
      if (!isDown && !isUp && !isRight && !isLeft) return;

      const activeScope = getActiveTvScope();
      if (activeScope != null && !currentContainer.contains(activeScope) && !activeScope.contains(currentContainer)) {
        return;
      }
      const active = document.activeElement;
      if (active && active !== document.body && !(active instanceof HTMLCanvasElement) && !currentContainer.contains(active)) {
        return;
      }

      const scopeRoot = activeScope != null && currentContainer.contains(activeScope) ? activeScope : currentContainer;
      const items = Array.from(
        scopeRoot.querySelectorAll<HTMLElement>('button:not([disabled]), [data-tv-focusable]'),
      ).filter(isVisible);
      if (!items.length) return;

      const isRtl =
        typeof window.getComputedStyle === 'function'
          ? window.getComputedStyle(scopeRoot).direction === 'rtl'
          : (document.documentElement?.dir || '').toLowerCase() === 'rtl';
      const isNext = isDown || (isRtl ? isLeft : isRight);
      const index = active instanceof HTMLElement ? items.indexOf(active) : -1;
      const step = isNext ? 1 : -1;
      const next = index < 0 ? items[0] : items[(index + step + items.length) % items.length];
      e.preventDefault();
      next.focus();
      next.scrollIntoView({block: 'nearest'});
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [containerRef, autoFocus]);
}

export function useModalDialog(dialogRef: RefObject<HTMLDialogElement>): void {
  useLayoutEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    let mounted = true;
    dialog.setAttribute('closedby', 'none');
    const openModal = () => {
      if (!mounted || !dialog.isConnected) return;
      if (typeof dialog.showModal === 'function') {
        const isNativeModal = typeof dialog.matches === 'function' && dialog.matches(':modal');
        if (dialog.open && !isNativeModal) dialog.removeAttribute('open');
        if (!dialog.open) {
          try {
            dialog.showModal();
          } catch {
            dialog.setAttribute('open', '');
          }
        }
      } else if (!dialog.open) {
        dialog.setAttribute('open', '');
      }
    };
    const handleCancel = (e: Event) => {
      e.preventDefault();
    };
    const handleClose = () => {
      if (mounted && dialog.isConnected && !dialog.open) openModal();
    };
    dialog.addEventListener('cancel', handleCancel);
    dialog.addEventListener('close', handleClose);
    openModal();
    return () => {
      mounted = false;
      dialog.removeEventListener('cancel', handleCancel);
      dialog.removeEventListener('close', handleClose);
      if (dialog.open) {
        if (typeof dialog.close === 'function') dialog.close();
        else dialog.removeAttribute('open');
      }
    };
  }, [dialogRef]);
}

export function Overlay({
  title,
  description,
  actionLabel,
  onAction,
  icon,
  tone = 'neutral',
  autoFocus = true,
  children,
}: OverlayProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useModalDialog(dialogRef);
  useOverlayFocusNavigation(dialogRef, autoFocus);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      data-overlay-container=""
      data-playground-modal="true"
      className={`fixed inset-0 z-50 m-0 p-0 max-w-none max-h-none w-full h-full border-0 text-inherit backdrop:bg-transparent ${TONE_CLASS[tone]} overflow-y-auto touch-auto`}>
      <div className="min-h-full flex flex-col items-center p-4">
        <div className="m-auto flex flex-col items-center w-full max-w-md max-h-[calc(100dvh-16px)] overflow-y-auto p-5 [@media(max-height:450px)]:p-3 gap-3 [@media(max-height:450px)]:gap-1.5">
          <h1
            id={titleId}
            className="text-3xl sm:text-4xl [@media(max-height:450px)]:text-2xl leading-tight font-black text-yellow-400 text-center">
            {title}
          </h1>
          {description && (
            <p className="text-base sm:text-xl [@media(max-height:450px)]:text-sm text-center">
              {description}
            </p>
          )}
          <button
            autoFocus={autoFocus}
            onClick={onAction}
            data-testid="start-button"
            className={`min-h-[48px] bg-white text-black px-6 py-2.5 [@media(max-height:450px)]:py-2 rounded-full font-bold text-base sm:text-lg [@media(max-height:450px)]:text-sm transition-colors flex items-center justify-center gap-2 ${BUTTON_CLASS[tone]}`}>
            {icon}
            {actionLabel}
          </button>
          {children}
        </div>
      </div>
    </dialog>
  );
}

export interface MenuOverlayProps {
  children: React.ReactNode;
  tone?: OverlayTone;
  zIndex?: number;
  autoFocus?: boolean;
  backdropClassName?: string;
  layout?: 'card' | 'fill';
}

export function MenuOverlay({
  children,
  tone = 'neutral',
  zIndex = 40,
  autoFocus = true,
  backdropClassName,
  layout = 'card',
}: MenuOverlayProps): React.ReactElement {
  const containerRef = useRef<HTMLDivElement>(null);
  const fallbackTitleId = useId();
  const [titleId, setTitleId] = useState<string | undefined>(undefined);
  useOverlayFocusNavigation(containerRef, autoFocus);

  useLayoutEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const heading = container.querySelector<HTMLElement>('h1, h2, h3, [role="heading"]');
    if (heading && heading.textContent?.trim()) {
      if (!heading.id) heading.id = fallbackTitleId;
      setTitleId(heading.id);
    } else {
      setTitleId(undefined);
    }
  }, [children, fallbackTitleId]);

  useLayoutEffect(() => {
    const previousActive =
      document.activeElement instanceof HTMLElement && document.activeElement !== document.body
        ? document.activeElement
        : null;
    return () => {
      if (previousActive && previousActive.isConnected) {
        previousActive.focus();
      }
    };
  }, []);

  return (
    <div
      ref={containerRef}
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      aria-label={titleId ? undefined : 'Game menu'}
      data-overlay-container=""
      data-playground-modal="true"
      className={`absolute inset-0 ${backdropClassName ?? TONE_CLASS[tone]} overflow-y-auto touch-auto`}
      style={{zIndex}}>
      {layout === 'fill' ? (
        <div className="min-h-full w-full flex flex-col">{children}</div>
      ) : (
        <div className="min-h-full flex flex-col items-center p-4">
          <div className="m-auto w-full max-w-md flex flex-col items-center">
            {children}
          </div>
        </div>
      )}
    </div>
  );
}

export type InputAction = 'left' | 'right' | 'up' | 'down' | 'confirm' | 'cancel' | 'tap';

export interface PointerState {
  x: number;
  y: number;
  down: boolean;
}

export interface InputSnapshot {
  actions: Record<InputAction, boolean>;
  pointer: PointerState;
}

interface LogicalSize {
  width: number;
  height: number;
}

interface AndroidTvWindow extends Window {
  canHandleBackKey?: boolean;
}

const ACTION_KEYS: Record<string, InputAction> = {
  ArrowLeft: 'left',
  ArrowRight: 'right',
  ArrowUp: 'up',
  ArrowDown: 'down',
  a: 'left',
  A: 'left',
  KeyA: 'left',
  d: 'right',
  D: 'right',
  KeyD: 'right',
  w: 'up',
  W: 'up',
  KeyW: 'up',
  s: 'down',
  S: 'down',
  KeyS: 'down',
  Enter: 'confirm',
  ' ': 'confirm',
  Space: 'confirm',
  Escape: 'cancel',
};

const createEmptyActions = (): Record<InputAction, boolean> => ({
  left: false,
  right: false,
  up: false,
  down: false,
  confirm: false,
  cancel: false,
  tap: false,
});

const getPointerPosition = (
  event: PointerEvent,
  canvas: HTMLCanvasElement,
  logicalSize?: LogicalSize,
): {x: number; y: number} => {
  const rect = canvas.getBoundingClientRect();
  const width = logicalSize?.width ?? rect.width;
  const height = logicalSize?.height ?? rect.height;
  return {
    x: (event.clientX - rect.left) * (width / Math.max(1, rect.width)),
    y: (event.clientY - rect.top) * (height / Math.max(1, rect.height)),
  };
};

export const useInput = (
  canvasRef: RefObject<HTMLCanvasElement>,
  enabled = true,
  logicalSize?: LogicalSize,
): MutableRefObject<InputSnapshot> => {
  const inputRef = useRef<InputSnapshot>({
    actions: createEmptyActions(),
    pointer: {x: 0, y: 0, down: false},
  });

  useEffect(() => {
    if (!enabled) {
      inputRef.current.actions = createEmptyActions();
      inputRef.current.pointer = {x: 0, y: 0, down: false};
      return;
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      const action = ACTION_KEYS[event.key] ?? ACTION_KEYS[event.code];
      if (!action) return;
      const isArrowOrSpace =
        ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(event.key) ||
        ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(event.code);
      const isEscapeWithHandshake =
        (event.key === 'Escape' || event.code === 'Escape') &&
        Boolean((window as AndroidTvWindow).canHandleBackKey);
      if (isEscapeWithHandshake) {
        event.preventDefault();
      } else if (isArrowOrSpace) {
        const active = document.activeElement;
        const isUiControlFocused =
          active instanceof HTMLElement &&
          active.matches('button:not([disabled]), [data-tv-focusable], input, select, textarea');
        const hasVisibleOverlayOrModal = Array.from(
          document.querySelectorAll<HTMLElement>('[data-overlay-container], [data-tv-scope]'),
        ).some(isVisible);
        if (!isUiControlFocused && !hasVisibleOverlayOrModal) {
          event.preventDefault();
        }
      }
      inputRef.current.actions[action] = true;
    };

    const handleKeyUp = (event: KeyboardEvent) => {
      const action = ACTION_KEYS[event.key] ?? ACTION_KEYS[event.code];
      if (!action) return;
      inputRef.current.actions[action] = false;
    };

    const canvas = canvasRef.current;
    const handlePointerDown = (event: PointerEvent) => {
      if (!canvas) return;
      try {
        if (canvas.isConnected && typeof canvas.setPointerCapture === 'function') {
          canvas.setPointerCapture(event.pointerId);
        }
      } catch {}
      inputRef.current.pointer = {...getPointerPosition(event, canvas, logicalSize), down: true};
      inputRef.current.actions.tap = true;
    };

    const handlePointerMove = (event: PointerEvent) => {
      if (!canvas) return;
      inputRef.current.pointer = {
        ...getPointerPosition(event, canvas, logicalSize),
        down: inputRef.current.pointer.down,
      };
    };

    const handlePointerUp = (event: PointerEvent) => {
      if (!canvas) return;
      try {
        if (typeof canvas.releasePointerCapture === 'function' && canvas.hasPointerCapture(event.pointerId)) {
          canvas.releasePointerCapture(event.pointerId);
        }
      } catch {}
      inputRef.current.pointer = {...getPointerPosition(event, canvas, logicalSize), down: false};
      inputRef.current.actions.tap = false;
    };

    const handleBlur = () => {
      inputRef.current.actions = createEmptyActions();
      inputRef.current.pointer.down = false;
      inputRef.current.actions.tap = false;
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') handleBlur();
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    window.addEventListener('blur', handleBlur);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    if (canvas) {
      canvas.addEventListener('pointerdown', handlePointerDown);
      canvas.addEventListener('pointermove', handlePointerMove);
      canvas.addEventListener('pointerup', handlePointerUp);
      canvas.addEventListener('pointercancel', handlePointerUp);
    }

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      window.removeEventListener('blur', handleBlur);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      if (canvas) {
        canvas.removeEventListener('pointerdown', handlePointerDown);
        canvas.removeEventListener('pointermove', handlePointerMove);
        canvas.removeEventListener('pointerup', handlePointerUp);
        canvas.removeEventListener('pointercancel', handlePointerUp);
      }
    };
  }, [canvasRef, enabled, logicalSize]);

  return inputRef;
};

interface Beat {
  ctx: AudioContext;
  out: GainNode;
  now: number;
}

const UNLOCK_EVENTS = ['pointerdown', 'keydown', 'touchstart', 'touchend', 'click'] as const;

function isResumableAudioState(state: AudioContextState): boolean {
  return state !== 'running' && state !== 'closed';
}

function isInterruptedAudioState(state: AudioContextState): boolean {
  return (state as string) === 'interrupted';
}

function isDocumentHidden(): boolean {
  return typeof document !== 'undefined' && document.hidden;
}

function kickstartSilentAudio(ctx: AudioContext): void {
  try {
    const silent = ctx.createBuffer(1, 1, 22050);
    const src = ctx.createBufferSource();
    src.buffer = silent;
    src.connect(ctx.destination);
    src.start(0);
  } catch {}
}

class GameAudio {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private sfxMaster: GainNode | null = null;
  private muted = false;
  private volume = 0.6;
  private unlockCleanup: (() => void) | null = null;
  private suspendedByHidden = false;

  constructor() {
    if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
      window.addEventListener('playground-mute', (e: Event) => {
        const customEvent = e as CustomEvent<{muted?: boolean}>;
        if (typeof customEvent.detail?.muted === 'boolean') {
          this.setMuted(customEvent.detail.muted);
        }
      });
    }
    if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
      document.addEventListener('visibilitychange', () => this.handleVisibilityChange());
    }
  }

  private handleVisibilityChange(): void {
    if (!this.ctx || this.ctx.state === 'closed') return;
    if (document.hidden) {
      if (this.ctx.state === 'running') {
        this.suspendedByHidden = true;
        this.suspendAndReconcile(this.ctx);
      } else if (!this.muted && isInterruptedAudioState(this.ctx.state)) {
        this.suspendedByHidden = true;
      }
      return;
    }
    const shouldResume = this.suspendedByHidden || isInterruptedAudioState(this.ctx.state);
    this.suspendedByHidden = false;
    if (shouldResume && isResumableAudioState(this.ctx.state) && !this.muted) {
      this.resumeWithUnlock(this.ctx);
    }
  }

  private suspendAndReconcile(ctx: AudioContext): void {
    if (!this.muted && isDocumentHidden()) this.suspendedByHidden = true;
    void ctx.suspend().then(() => {
      if (this.ctx !== ctx || !isResumableAudioState(ctx.state) || this.muted) return;
      if (isDocumentHidden()) {
        this.suspendedByHidden = true;
        return;
      }
      this.suspendedByHidden = false;
      this.resumeWithUnlock(ctx);
    }).catch(() => {});
  }

  private reconcilePostResume(ctx: AudioContext, onInvalid: () => void): boolean {
    if (this.ctx !== ctx || ctx.state === 'closed') {
      onInvalid();
      return false;
    }
    if (this.muted || isDocumentHidden()) {
      if (!this.muted && isDocumentHidden()) this.suspendedByHidden = true;
      if (ctx.state === 'running') this.suspendAndReconcile(ctx);
      return false;
    }
    return true;
  }

  private resumeWithUnlock(ctx: AudioContext): void {
    if (this.ctx !== ctx || ctx.state === 'closed' || this.muted || isDocumentHidden()) return;
    if (isResumableAudioState(ctx.state)) this.attachUnlock();
    void ctx.resume().then(() => {
      if (this.reconcilePostResume(ctx, () => this.unlockCleanup?.()) && ctx.state === 'running') {
        this.unlockCleanup?.();
      }
    }).catch(() => {
      if (this.ctx !== ctx || ctx.state === 'closed') this.unlockCleanup?.();
    });
  }

  private ensure(): AudioContext | null {
    if (this.ctx) return this.ctx;
    if (typeof window === 'undefined') return null;
    const Ctor = window.AudioContext || (window as unknown as {webkitAudioContext?: typeof AudioContext}).webkitAudioContext;
    if (!Ctor) return null;
    this.ctx = new Ctor();
    this.master = this.ctx.createGain();
    this.sfxMaster = this.ctx.createGain();
    this.master.gain.setValueAtTime(this.volume, this.ctx.currentTime);
    this.sfxMaster.gain.setValueAtTime(this.muted ? 0 : 1, this.ctx.currentTime);
    this.sfxMaster.connect(this.master);
    this.master.connect(this.ctx.destination);
    if (!this.muted && !isDocumentHidden()) {
      if (isResumableAudioState(this.ctx.state)) this.attachUnlock();
    } else if (this.ctx.state === 'running') {
      this.suspendAndReconcile(this.ctx);
    }
    return this.ctx;
  }

  private attachUnlock() {
    if (typeof window === 'undefined' || !this.ctx || this.ctx.state === 'closed' || this.unlockCleanup) return;
    const ctx = this.ctx;
    const cleanup = () => {
      for (const ev of UNLOCK_EVENTS) window.removeEventListener(ev, unlock);
      if (this.unlockCleanup === cleanup) this.unlockCleanup = null;
    };
    const unlock = () => {
      if (this.ctx !== ctx || ctx.state === 'running' || ctx.state === 'closed') {
        cleanup();
        return;
      }
      if (this.muted || isDocumentHidden()) return;
      kickstartSilentAudio(ctx);
      void ctx.resume().then(() => {
        if (this.reconcilePostResume(ctx, cleanup) && ctx.state === 'running') cleanup();
      }).catch(() => {
        if (this.ctx !== ctx || ctx.state === 'closed') cleanup();
      });
    };
    this.unlockCleanup = cleanup;
    for (const ev of UNLOCK_EVENTS) window.addEventListener(ev, unlock, {passive: true});
  }

  resume() {
    if (this.muted || isDocumentHidden()) return;
    const ctx = this.ensure();
    if (ctx && isResumableAudioState(ctx.state)) this.resumeWithUnlock(ctx);
  }

  private begin(): Beat | null {
    if (this.muted || isDocumentHidden()) return null;
    const ctx = this.ensure();
    const out = this.sfxMaster;
    if (!ctx || !out) return null;
    if (isResumableAudioState(ctx.state)) this.resumeWithUnlock(ctx);
    return {ctx, out, now: ctx.currentTime};
  }

  setVolume(v: number) {
    if (!Number.isFinite(v)) return;
    this.volume = Math.max(0, Math.min(1, v));
    if (this.master && this.ctx && !this.muted && Number.isFinite(this.ctx.currentTime)) {
      this.master.gain.setValueAtTime(this.volume, Math.max(0, this.ctx.currentTime));
    }
  }

  toggleMute(): boolean {
    this.setMuted(!this.muted);
    return this.muted;
  }

  setMuted(muted: boolean) {
    this.muted = muted;
    if (this.sfxMaster && this.ctx && Number.isFinite(this.ctx.currentTime)) {
      this.sfxMaster.gain.setValueAtTime(muted ? 0 : 1, Math.max(0, this.ctx.currentTime));
    }
    if (!this.ctx || this.ctx.state === 'closed') return;
    if (muted) {
      this.suspendedByHidden = false;
      if (this.ctx.state === 'running') this.suspendAndReconcile(this.ctx);
      return;
    }
    if (isResumableAudioState(this.ctx.state)) {
      if (isDocumentHidden()) {
        this.suspendedByHidden = true;
        return;
      }
      this.suspendedByHidden = false;
      this.resumeWithUnlock(this.ctx);
    }
  }

  getMuteState(): boolean {
    return this.muted;
  }

  private blip(
    b: Beat,
    at: number,
    o: {freq: number; freqTo?: number; dur: number; type?: OscillatorType; gain?: number; glide?: 'exp' | 'lin'},
  ) {
    if (!Number.isFinite(at) || !Number.isFinite(o.freq) || !Number.isFinite(o.dur) || o.dur <= 0) return;
    const {ctx, out} = b;
    const startAt = Math.max(0, at);
    const dur = o.dur;
    const isLinear = (o.glide ?? 'exp') === 'lin';
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = o.type ?? 'square';
    osc.frequency.setValueAtTime(isLinear ? o.freq : Math.max(1, o.freq), startAt);
    if (o.freqTo !== undefined && Number.isFinite(o.freqTo)) {
      if (isLinear) osc.frequency.linearRampToValueAtTime(o.freqTo, startAt + dur);
      else osc.frequency.exponentialRampToValueAtTime(Math.max(1, o.freqTo), startAt + dur);
    }
    const peak = o.gain !== undefined && Number.isFinite(o.gain) ? Math.max(0.0001, o.gain) : 0.15;
    g.gain.setValueAtTime(peak, startAt);
    g.gain.exponentialRampToValueAtTime(0.0001, startAt + dur);
    osc.connect(g);
    g.connect(out);
    osc.start(startAt);
    osc.stop(startAt + dur + 0.02);
  }

  private noiseBurst(b: Beat, at: number, o: {dur: number; gain?: number; from?: number; to?: number}) {
    if (!Number.isFinite(at) || !Number.isFinite(o.dur) || o.dur <= 0) return;
    const {ctx, out} = b;
    const startAt = Math.max(0, at);
    const dur = o.dur;
    const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(o.from !== undefined && Number.isFinite(o.from) ? Math.max(1, o.from) : 1000, startAt);
    filter.frequency.exponentialRampToValueAtTime(o.to !== undefined && Number.isFinite(o.to) ? Math.max(1, o.to) : 80, startAt + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(o.gain !== undefined && Number.isFinite(o.gain) ? Math.max(0.0001, o.gain) : 0.18, startAt);
    g.gain.exponentialRampToValueAtTime(0.0001, startAt + dur);
    src.connect(filter);
    filter.connect(g);
    g.connect(out);
    src.start(startAt);
    src.stop(startAt + dur);
  }

  private vary(amount = 0.05): number {
    return 1 + (Math.random() * 2 - 1) * amount;
  }

  playTone(o: {type?: OscillatorType; freq: number; freqTo?: number; dur?: number; gain?: number}) {
    const b = this.begin();
    if (!b) return;
    this.blip(b, b.now, {type: o.type, freq: o.freq, freqTo: o.freqTo, dur: o.dur ?? 0.15, gain: o.gain});
  }

  // INSERT_SFX_HERE
  playArcadeLaser() {
    const b = this.begin();
    if (!b) return;
    const v = this.vary();
    const dur = 0.2;
    const osc = b.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(1800 * v, b.now);
    osc.frequency.exponentialRampToValueAtTime(80 * v, b.now + dur);
    const filter = b.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.Q.value = 5;
    filter.frequency.setValueAtTime(2000 * v, b.now);
    filter.frequency.exponentialRampToValueAtTime(100 * v, b.now + dur);
    const gain = b.ctx.createGain();
    gain.gain.setValueAtTime(0.12, b.now);
    gain.gain.exponentialRampToValueAtTime(0.0001, b.now + dur);
    osc.connect(filter);
    filter.connect(gain);
    gain.connect(b.out);
    osc.start(b.now);
    osc.stop(b.now + dur);
  }

  playChiptuneExplosion() {
    const b = this.begin();
    if (!b) return;
    const v = this.vary();
    this.noiseBurst(b, b.now, {dur: 0.4, gain: 0.2, from: 1000, to: 100});
    this.blip(b, b.now, {type: 'triangle', freq: 160 * v, freqTo: 30 * v, dur: 0.35, gain: 0.25});
  }

  playPowerupChime() {
    const b = this.begin();
    if (!b) return;
    const v = this.vary();
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.51];
    notes.forEach((freq, i) => {
      this.blip(b, b.now + i * 0.06, {type: 'sine', freq: freq * v, dur: 0.15, gain: 0.06});
    });
  }

  playRetroJump() {
    const b = this.begin();
    if (!b) return;
    const v = this.vary();
    this.blip(b, b.now, {type: 'square', freq: 150 * v, freqTo: 600 * v, dur: 0.15, gain: 0.1});
  }

  playSwordClash() {
    const b = this.begin();
    if (!b) return;
    const v = this.vary();
    this.blip(b, b.now, {type: 'sine', freq: 2800 * v, dur: 0.25, gain: 0.05});
    this.blip(b, b.now, {type: 'sine', freq: 3420 * v, dur: 0.2, gain: 0.04});
    this.blip(b, b.now, {type: 'sine', freq: 4150 * v, dur: 0.15, gain: 0.03});
    this.blip(b, b.now, {type: 'sine', freq: 4980 * v, dur: 0.1, gain: 0.02});
    this.noiseBurst(b, b.now, {dur: 0.08, gain: 0.08, from: 3000, to: 800});
  }

  playMeleePunch() {
    const b = this.begin();
    if (!b) return;
    const v = this.vary();
    this.blip(b, b.now, {type: 'triangle', freq: 140 * v, freqTo: 30 * v, dur: 0.15, gain: 0.18});
    this.noiseBurst(b, b.now, {dur: 0.08, gain: 0.1, from: 600, to: 80});
  }

  playCoinPickup() {
    const b = this.begin();
    if (!b) return;
    const v = this.vary();
    this.blip(b, b.now, {type: 'square', freq: 987.77 * v, dur: 0.1, gain: 0.08});
    this.blip(b, b.now + 0.08, {type: 'square', freq: 1318.51 * v, dur: 0.2, gain: 0.08});
  }

  playVictoryFanfare() {
    const b = this.begin();
    if (!b) return;
    const v = this.vary();
    const notes = [261.63, 329.63, 392.0, 523.25];
    notes.forEach((freq, i) => {
      this.blip(b, b.now + i * 0.1, {type: 'sawtooth', freq: freq * v, dur: 0.4, gain: 0.06});
      this.blip(b, b.now + i * 0.1, {type: 'sine', freq: freq * v, dur: 0.4, gain: 0.04});
    });
    const chordTime = notes.length * 0.1;
    notes.forEach((freq) => {
      this.blip(b, b.now + chordTime, {type: 'triangle', freq: freq * v, dur: 0.8, gain: 0.06});
    });
  }

  playDefeatMotif() {
    const b = this.begin();
    if (!b) return;
    const v = this.vary();
    const notes = [311.13, 261.63, 246.94, 196.0];
    notes.forEach((freq, i) => {
      this.blip(b, b.now + i * 0.15, {type: 'sawtooth', freq: freq * v, dur: 0.3, gain: 0.08});
      this.blip(b, b.now + i * 0.15, {type: 'sine', freq: freq * 0.5 * v, dur: 0.35, gain: 0.06});
    });
  }

  playLevelUpStinger() {
    const b = this.begin();
    if (!b) return;
    const v = this.vary();
    const notes = [261.63, 329.63, 392.0, 523.25, 659.25, 783.99, 1046.5];
    notes.forEach((freq, i) => {
      this.blip(b, b.now + i * 0.07, {type: 'sine', freq: freq * v, dur: 0.25, gain: 0.06});
    });
    const tailTime = notes.length * 0.07;
    this.noiseBurst(b, b.now + tailTime, {dur: 0.8, gain: 0.05, from: 3000, to: 6000});
    for (let i = 0; i < 5; i++) {
      this.blip(b, b.now + tailTime + i * 0.1, {
        type: 'sine',
        freq: (2000 + i * 500) * this.vary(0.1),
        dur: 0.2,
        gain: 0.03,
      });
    }
  }

  playCrispClick() {
    const b = this.begin();
    if (!b) return;
    const v = this.vary();
    this.blip(b, b.now, {type: 'sine', freq: 1200 * v, dur: 0.015, gain: 0.1});
  }

  playGeneralDamage() {
    const b = this.begin();
    if (!b) return;
    this.blip(b, b.now, {type: 'sawtooth', freq: 180, dur: 0.1, gain: 0.22});
    this.blip(b, b.now + 0.1, {type: 'sawtooth', freq: 90, dur: 0.15, gain: 0.22});
  }
}

export const gameAudio = new GameAudio();

export const clamp = (value: number, min: number, max: number): number => Math.max(min, Math.min(max, value));

export const shuffle = <T,>(items: T[]): T[] => {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
};

export const formatTime = (seconds: number): string => {
  const clamped = Math.max(0, Math.floor(seconds));
  const minutes = Math.floor(clamped / 60);
  const remaining = clamped % 60;
  return `${minutes}:${remaining.toString().padStart(2, '0')}`;
};

export const prepareCanvas = (ctx: CanvasRenderingContext2D, width: number, height: number): void => {
  const scale = Math.min(window.devicePixelRatio || 1, 2);
  const displayWidth = Math.floor(width * scale);
  const displayHeight = Math.floor(height * scale);
  if (ctx.canvas.width !== displayWidth || ctx.canvas.height !== displayHeight) {
    ctx.canvas.width = displayWidth;
    ctx.canvas.height = displayHeight;
  }
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
};

export const createFixedStepper = (stepMs: number, maxSubSteps = 5) => {
  let lastTime = 0;
  let accumulator = 0;
  return (time: number, onStep: (deltaSeconds: number) => void): void => {
    if (lastTime === 0) {
      lastTime = time;
      return;
    }
    const frameMs = Math.min(time - lastTime, stepMs * maxSubSteps);
    lastTime = time;
    accumulator += frameMs;
    let steps = 0;
    while (accumulator >= stepMs && steps < maxSubSteps) {
      onStep(stepMs / 1000);
      accumulator -= stepMs;
      steps += 1;
    }
  };
};

export interface Position {
  x: number;
  y: number;
}

export interface Entity extends Position {
  id: string;
  type: string;
  width: number;
  height: number;
  vx: number;
  vy: number;
  [key: string]: any;
}

export type GamePhase = 'START' | 'PLAYING' | 'PAUSED' | 'GAME_OVER' | 'VICTORY' | 'LEVEL_COMPLETE';

export interface GameState {
  status: GamePhase;
  score: number;
  level: number;
  timer?: number;
  moves?: number;
  lives?: number;
  [key: string]: any;
}

export interface MusicTrack {
  name: string;
  url: string;
  description: string;
}

declare global {
  interface Window {
    PlaygroundSDK: any;
  }
}

export interface SpriteConfig {
  url: string;
  frameWidth?: number;
  frameHeight?: number;
  frameCount?: number;
}

export function useAssets(manifest: Record<string, string>) {
  const [assets, setAssets] = useState<Record<string, HTMLImageElement | null>>({});
  const [isReady, setIsReady] = useState(false);
  const manifestStr = JSON.stringify(manifest);

  useEffect(() => {
    const currentManifest = JSON.parse(manifestStr) as Record<string, string>;
    const urls = Object.entries(currentManifest);
    if (urls.length === 0) {
      setIsReady(true);
      return;
    }
    let loadedCount = 0;
    const loadedAssets: Record<string, HTMLImageElement | null> = {};
    urls.forEach(([id, url]) => {
      const img = new Image();
      let retriedWithoutCors = false;
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        loadedAssets[id] = img;
        loadedCount++;
        if (loadedCount === urls.length) {
          setAssets(loadedAssets);
          setIsReady(true);
        }
      };
      img.onerror = () => {
        if (!retriedWithoutCors) {
          retriedWithoutCors = true;
          img.removeAttribute('crossorigin');
          img.src = url;
          return;
        }
        loadedAssets[id] = null;
        loadedCount++;
        if (loadedCount === urls.length) {
          setAssets(loadedAssets);
          setIsReady(true);
        }
      };
      img.src = url;
    });
  }, [manifestStr]);

  return {assets, isReady};
}

export function drawAsset(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement | null | undefined,
  x: number,
  y: number,
  w: number,
  h: number,
  fallbackDraw: (ctx: CanvasRenderingContext2D) => void,
) {
  if (img && img.complete && img.naturalWidth > 0) ctx.drawImage(img, x, y, w, h);
  else fallbackDraw(ctx);
}

export function drawBackground(
  ctx: CanvasRenderingContext2D,
  bgImg: HTMLImageElement | null | undefined,
  canvasWidth: number,
  canvasHeight: number,
  fallbackColor = '#222222',
  camX = 0,
  camY = 0,
) {
  if (bgImg && bgImg.complete && bgImg.naturalWidth > 0) {
    const bgX = (camX * 0.5) % canvasWidth;
    const bgY = (camY * 0.5) % canvasHeight;
    ctx.drawImage(bgImg, -bgX, -bgY, canvasWidth, canvasHeight);
    ctx.drawImage(bgImg, -bgX + canvasWidth, -bgY, canvasWidth, canvasHeight);
    ctx.drawImage(bgImg, -bgX, -bgY + canvasHeight, canvasWidth, canvasHeight);
    ctx.drawImage(bgImg, -bgX + canvasWidth, -bgY + canvasHeight, canvasWidth, canvasHeight);
  } else {
    ctx.fillStyle = fallbackColor;
    ctx.fillRect(0, 0, canvasWidth, canvasHeight);
  }
}

const MOBILE_MAX_WIDTH_PX = 768;
const MOBILE_LANDSCAPE_MAX_WIDTH_PX = 960;
const MOBILE_LANDSCAPE_MAX_HEIGHT_PX = 540;

function computeIsMobile(): boolean {
  if (typeof window === 'undefined') return false;
  const ua = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent);
  const isIpadOs = /Macintosh/i.test(navigator.userAgent) && navigator.maxTouchPoints > 1;
  const coarsePointer = typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;
  const hasTouch = (navigator.maxTouchPoints ?? 0) > 0 || 'ontouchstart' in window;
  const touchPhoneLandscape =
    hasTouch && window.innerWidth <= MOBILE_LANDSCAPE_MAX_WIDTH_PX && window.innerHeight <= MOBILE_LANDSCAPE_MAX_HEIGHT_PX;
  const small = window.innerWidth < MOBILE_MAX_WIDTH_PX;
  return ua || isIpadOs || coarsePointer || touchPhoneLandscape || small;
}

export function useIsMobile(): boolean {
  const [isMobile, setIsMobile] = useState(computeIsMobile);
  useEffect(() => {
    const update = () => setIsMobile(computeIsMobile());
    window.addEventListener('resize', update);
    window.addEventListener('orientationchange', update);
    const mql = typeof window.matchMedia === 'function' ? window.matchMedia('(pointer: coarse)') : null;
    mql?.addEventListener?.('change', update);
    return () => {
      window.removeEventListener('resize', update);
      window.removeEventListener('orientationchange', update);
      mql?.removeEventListener?.('change', update);
    };
  }, []);
  return isMobile;
}

export function usePageVisibility(): boolean {
  const [visible, setVisible] = useState<boolean>(() => (typeof document === 'undefined' ? true : !document.hidden));
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const handleVisibilityChange = () => setVisible(!document.hidden);
    const handlePageHide = () => setVisible(false);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    if (typeof window !== 'undefined') {
      window.addEventListener('pageshow', handleVisibilityChange);
      window.addEventListener('pagehide', handlePageHide);
    }
    handleVisibilityChange();
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      if (typeof window !== 'undefined') {
        window.removeEventListener('pageshow', handleVisibilityChange);
        window.removeEventListener('pagehide', handlePageHide);
      }
    };
  }, []);
  return visible;
}
export function createSeededRandom(seed: number = 12345) {
  let value = seed;
  return function () {
    value = (value * 16807) % 2147483647;
    return (value - 1) / 2147483646;
  };
    }
export function isBodyAlive(body: any): boolean {
  return body != null && body.isValid();
    }
export function toVec3(value: any): [number, number, number] {
  if (Array.isArray(value)) {
    return [value[0] ?? 0, value[1] ?? 0, value[2] ?? 0];
  }

  if (value && typeof value === 'object') {
    return [value.x ?? 0, value.y ?? 0, value.z ?? 0];
  }

  return [0, 0, 0];
    }
