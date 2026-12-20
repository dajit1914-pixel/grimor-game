// tslint:disable
/* eslint-disable */
function getRequestedPlayersCount(): number {
  const requested = Number(new URLSearchParams(window.location.search).get('players') ?? '1');
  return Number.isInteger(requested) && requested > 0 ? requested : 1;
}

export class FakePlaygroundSDK {
  private isInitialized = false;
  private onGameEvent: ((event: any) => void) | null = null;
  private onPlayerPresence: ((presence: any) => void) | null = null;
  private onLobbyStatus: ((status: any) => void) | null = null;
  private lobbyId = 'fake-lobby-123';
  private gameId = 'fake-game-456';
  private myPlayerId = 'player-1';
  private players: any[] = [];
  private playersCount = 1;

  async init(
    onGameEvent: (event: any) => void,
    onPlayerPresence: (presence: any) => void,
    onLobbyStatus?: (status: any) => void,
  ): Promise<void> {
    if (this.isInitialized) return;
    this.onGameEvent = onGameEvent;
    this.onPlayerPresence = onPlayerPresence;
    if (onLobbyStatus) this.onLobbyStatus = onLobbyStatus;
    this.isInitialized = true;
    this.playersCount = (window as any).__PLAYERS_COUNT__ || getRequestedPlayersCount() || 1;
    window.parent.postMessage({type: 'PREVIEW_READY'}, '*');
    this.players = [{playerId: 'player-1', displayName: 'Player 1 (Host)', isCurrentPlayer: true, isHost: true, score: 0}];
    for (const p of this.players) {
      this.onPlayerPresence?.({action: 'JOIN', status: 'SUCCESS', player: p});
    }
  }
  createLobby(cb: (info: any) => void): void {
    setTimeout(() => cb({lobbyId: this.lobbyId, gameId: this.gameId, minPlayers: 1, maxPlayers: 1, state: 'WAITING_FOR_PLAYERS', status: 'WAITING_FOR_PLAYERS', players: this.players}), 50);
  }
  getLobby(arg1: any, arg2?: any): void {
    const cb = typeof arg1 === 'function' ? arg1 : arg2;
    if (typeof cb === 'function') setTimeout(() => cb({lobbyId: this.lobbyId, gameId: this.gameId, players: this.players}), 50);
  }
  updatePlayerPresence(arg1: any, arg2?: any, arg3?: any): void {
    const cb = typeof arg1 === 'function' ? arg1 : typeof arg2 === 'function' ? arg2 : arg3;
    if (typeof cb === 'function') setTimeout(() => cb(true), 50);
  }
  startGame(): void {
    this.onLobbyStatus?.({status: 'GAME_IN_PROGRESS', lobbyId: this.lobbyId});
  }
  sendGameEvent(data: any): void {
    this.onGameEvent?.(data);
  }
  scoreUpdated(scoreData: any): void {
    const me = this.players.find((p) => p.playerId === this.myPlayerId);
    if (me) me.score = scoreData?.value || 0;
  }
  levelComplete(_level: number | string, _options?: {isFinal?: boolean}): void {}
  gameOver(): void {
    this.onLobbyStatus?.({status: 'GAME_ENDED', lobbyId: this.lobbyId});
  }
  pauseStateChanged(_isPaused: boolean): void {}
  showLeaderboard(): void {}
}
