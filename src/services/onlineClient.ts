import type { GameCategory, Move, OnlineRoom, UserProfile } from '../types/game';

type LobbyListener = (rooms: OnlineRoom[]) => void;
type RoomListener = (room: OnlineRoom | null) => void;
type ErrorListener = (messageUz: string) => void;
type StatusListener = (connected: boolean) => void;

class OnlineClient {
  private ws: WebSocket | null = null;
  private reconnectTimer: number | null = null;
  private lobbyListeners = new Set<LobbyListener>();
  private roomListeners = new Set<RoomListener>();
  private errorListeners = new Set<ErrorListener>();
  private statusListeners = new Set<StatusListener>();

  private currentRooms: OnlineRoom[] = [];
  private currentRoom: OnlineRoom | null = null;
  private watchedRoomId: string | null = null;
  private watchedPlayerId: string | null = null;
  private connected = false;

  public connect() {
    if (typeof window === 'undefined') return;
    if (this.ws && (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)) {
      return;
    }

    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const url = `${protocol}//${window.location.host}/ws`;
    const socket = new WebSocket(url);
    this.ws = socket;

    socket.onopen = () => {
      this.connected = true;
      this.notifyStatus();
      socket.send(JSON.stringify({ type: 'lobby:subscribe' }));
      if (this.watchedRoomId) {
        socket.send(
          JSON.stringify({
            type: 'room:watch',
            roomId: this.watchedRoomId,
            playerId: this.watchedPlayerId,
          })
        );
      }
    };

    socket.onmessage = (event) => {
      try {
        const msg = JSON.parse(String(event.data)) as {
          type: string;
          rooms?: OnlineRoom[];
          room?: OnlineRoom;
          messageUz?: string;
        };

        if (msg.type === 'lobby:update' && Array.isArray(msg.rooms)) {
          this.currentRooms = msg.rooms;
          this.lobbyListeners.forEach((fn) => fn(this.currentRooms));
          if (this.watchedRoomId) {
            const match = msg.rooms.find((r) => r.id === this.watchedRoomId) || null;
            if (match) {
              this.currentRoom = match;
              this.roomListeners.forEach((fn) => fn(match));
            }
          }
        } else if (
          (msg.type === 'room:created' ||
            msg.type === 'room:joined' ||
            msg.type === 'room:state') &&
          msg.room
        ) {
          this.watchedRoomId = msg.room.id;
          this.currentRoom = msg.room;
          this.roomListeners.forEach((fn) => fn(msg.room!));
        } else if (msg.type === 'error' && msg.messageUz) {
          this.errorListeners.forEach((fn) => fn(msg.messageUz!));
        }
      } catch {
        // ignore malformed packets
      }
    };

    socket.onclose = () => {
      this.connected = false;
      this.notifyStatus();
      if (this.reconnectTimer === null) {
        this.reconnectTimer = window.setTimeout(() => {
          this.reconnectTimer = null;
          this.connect();
        }, 1500);
      }
    };

    socket.onerror = () => {
      socket.close();
    };
  }

  private send(payload: unknown) {
    this.connect();
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(payload));
    } else {
      // Wait briefly for socket open
      window.setTimeout(() => {
        if (this.ws && this.ws.readyState === WebSocket.OPEN) {
          this.ws.send(JSON.stringify(payload));
        }
      }, 250);
    }
  }

  private notifyStatus() {
    this.statusListeners.forEach((fn) => fn(this.connected));
  }

  public isConnected(): boolean {
    return this.connected;
  }

  public subscribeLobby(fn: LobbyListener): () => void {
    this.connect();
    this.lobbyListeners.add(fn);
    fn(this.currentRooms);
    return () => {
      this.lobbyListeners.delete(fn);
    };
  }

  public subscribeRoom(fn: RoomListener): () => void {
    this.roomListeners.add(fn);
    fn(this.currentRoom);
    return () => {
      this.roomListeners.delete(fn);
    };
  }

  public subscribeErrors(fn: ErrorListener): () => void {
    this.errorListeners.add(fn);
    return () => {
      this.errorListeners.delete(fn);
    };
  }

  public subscribeStatus(fn: StatusListener): () => void {
    this.statusListeners.add(fn);
    fn(this.connected);
    return () => {
      this.statusListeners.delete(fn);
    };
  }

  public createRoom(player: UserProfile, category: GameCategory) {
    this.watchedPlayerId = player.id;
    this.send({
      type: 'room:create',
      player: {
        id: player.id,
        name: player.nickname,
        countryCode: player.countryCode,
        elo: player.elo,
      },
      category,
    });
  }

  public joinRoom(codeOrId: string, player: UserProfile) {
    this.watchedPlayerId = player.id;
    this.send({
      type: 'room:join',
      codeOrId,
      player: {
        id: player.id,
        name: player.nickname,
        countryCode: player.countryCode,
        elo: player.elo,
      },
    });
  }

  public leaveRoom() {
    this.watchedRoomId = null;
    this.currentRoom = null;
    this.send({ type: 'room:leave' });
    this.roomListeners.forEach((fn) => fn(null));
  }

  public sendMove(roomId: string, playerId: string, move: Move) {
    this.send({ type: 'room:move', roomId, playerId, move });
  }

  public resign(roomId: string, playerId: string) {
    this.send({ type: 'room:resign', roomId, playerId });
  }

  public sendChat(roomId: string, sender: UserProfile, text: string) {
    this.send({
      type: 'room:chat',
      roomId,
      senderId: sender.id,
      senderName: sender.nickname,
      text,
    });
  }

  public deleteRoom(roomId: string, playerId: string) {
    this.send({ type: 'room:delete', roomId, playerId });
  }
}

export const onlineClient = new OnlineClient();
