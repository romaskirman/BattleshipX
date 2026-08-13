import { useEffect, useRef, useState, useCallback } from "react";
import { getSocket } from "@/lib/socket";
import type { GameStateView, PlacementInput } from "@/lib/game-view-types";

interface UseGameSocketOptions {
  code: string | null | undefined;
  playerId: string | null | undefined;
  onRematchReady?: (newCode: string) => void;
  onOpponentLeft?: () => void;
  onTurnTimeout?: () => void;
}

interface UseGameSocketResult {
  state: GameStateView | null;
  error: string | null;
  connected: boolean;
  place: (placements: PlacementInput[]) => void;
  randomize: () => Promise<PlacementInput[]>;
  fire: (x: number, y: number) => void;
  leave: () => void;
  requestRematch: () => void;
  clearError: () => void;
}

/**
 * Owns the socket.io lifecycle for a single game: joins the room, keeps
 * `state` in sync with server broadcasts, and exposes typed emitters for
 * every player action. One instance per mounted game/placement/battle page.
 */
export function useGameSocket({
  code,
  playerId,
  onRematchReady,
  onOpponentLeft,
  onTurnTimeout,
}: UseGameSocketOptions): UseGameSocketResult {
  const [state, setState] = useState<GameStateView | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [connected, setConnected] = useState(false);
  const callbacksRef = useRef({ onRematchReady, onOpponentLeft, onTurnTimeout });
  callbacksRef.current = { onRematchReady, onOpponentLeft, onTurnTimeout };

  useEffect(() => {
    if (!code || !playerId) return;
    const socket = getSocket();

    const join = () => socket.emit("join_game", { code, playerId });

    const handleConnect = () => {
      setConnected(true);
      join();
    };
    const handleDisconnect = () => setConnected(false);
    const handleState = (payload: GameStateView) => setState(payload);
    const handleError = (payload: { message: string }) => setError(payload.message);
    const handleRematch = (payload: { code: string }) => callbacksRef.current.onRematchReady?.(payload.code);
    const handleOpponentLeft = () => callbacksRef.current.onOpponentLeft?.();
    const handleTurnTimeout = () => callbacksRef.current.onTurnTimeout?.();

    socket.on("connect", handleConnect);
    socket.on("disconnect", handleDisconnect);
    socket.on("game_state", handleState);
    socket.on("error_msg", handleError);
    socket.on("rematch_ready", handleRematch);
    socket.on("opponent_left", handleOpponentLeft);
    socket.on("turn_timeout", handleTurnTimeout);

    if (socket.connected) {
      setConnected(true);
      join();
    }

    return () => {
      socket.off("connect", handleConnect);
      socket.off("disconnect", handleDisconnect);
      socket.off("game_state", handleState);
      socket.off("error_msg", handleError);
      socket.off("rematch_ready", handleRematch);
      socket.off("opponent_left", handleOpponentLeft);
      socket.off("turn_timeout", handleTurnTimeout);
    };
  }, [code, playerId]);

  const place = useCallback(
    (placements: PlacementInput[]) => {
      if (!code || !playerId) return;
      getSocket().emit("place_ships", { code, playerId, placements });
    },
    [code, playerId],
  );

  const randomize = useCallback((): Promise<PlacementInput[]> => {
    return new Promise((resolve, reject) => {
      if (!code || !playerId) {
        reject(new Error("Игра не найдена."));
        return;
      }
      const socket = getSocket();
      const timeout = setTimeout(() => {
        socket.off("random_placement", handler);
        reject(new Error("Сервер не ответил."));
      }, 5000);
      function handler(payload: { placements: PlacementInput[] }) {
        clearTimeout(timeout);
        socket.off("random_placement", handler);
        resolve(payload.placements);
      }
      socket.on("random_placement", handler);
      socket.emit("randomize_ships", { code, playerId });
    });
  }, [code, playerId]);

  const fire = useCallback(
    (x: number, y: number) => {
      if (!code || !playerId) return;
      getSocket().emit("fire", { code, playerId, x, y });
    },
    [code, playerId],
  );

  const leave = useCallback(() => {
    if (!code || !playerId) return;
    getSocket().emit("leave_game", { code, playerId });
  }, [code, playerId]);

  const requestRematch = useCallback(() => {
    if (!code || !playerId) return;
    getSocket().emit("request_rematch", { code, playerId });
  }, [code, playerId]);

  const clearError = useCallback(() => setError(null), []);

  return { state, error, connected, place, randomize, fire, leave, requestRematch, clearError };
}
