export interface QueueToggleState {
  /** Latest `initialInQueue` received from the server. */
  base: boolean;
  /** Local confirmed or optimistic override of `base`. */
  local: boolean | null;
  pending: boolean;
  /** Visible value when an optimistic call started, used to roll back on failure. */
  before: boolean | null;
}

export type QueueToggleEvent =
  | { type: 'sync'; base: boolean }
  | { type: 'start'; target: boolean; optimistic: boolean }
  | { type: 'success'; inQueue: boolean }
  | { type: 'failure' };

export function initialQueueToggleState(base: boolean): QueueToggleState {
  return {
    base,
    local: null,
    pending: false,
    before: null,
  };
}

export function isInQueue(state: QueueToggleState): boolean {
  return state.local ?? state.base;
}

export function queueToggleReducer(
  state: QueueToggleState,
  event: QueueToggleEvent,
): QueueToggleState {
  switch (event.type) {
    case 'sync': {
      if (event.base === state.base) {
        return state;
      }
      if (state.pending && state.before !== null) {
        // An optimistic call is in flight: keep showing its target, and roll back to the newer
        // server value if it fails.
        return { ...state, base: event.base, before: event.base };
      }
      return {
        ...state,
        base: event.base,
        local: null,
      };
    }
    case 'start': {
      if (state.pending) {
        return state;
      }
      return {
        ...state,
        pending: true,
        before: event.optimistic ? isInQueue(state) : null,
        local: event.optimistic ? event.target : state.local,
      };
    }
    case 'success': {
      return {
        ...state,
        local: event.inQueue,
        pending: false,
        before: null,
      };
    }
    case 'failure': {
      return {
        ...state,
        local: state.before !== null ? state.before : state.local,
        pending: false,
        before: null,
      };
    }
  }
}
