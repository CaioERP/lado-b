import { describe, expect, it } from 'vitest';
import { initialQueueToggleState, isInQueue, queueToggleReducer } from './queue-toggle';

describe('queueToggleReducer', () => {
  it('starts from the server value', () => {
    expect(isInQueue(initialQueueToggleState(false))).toBe(false);
    expect(isInQueue(initialQueueToggleState(true))).toBe(true);
  });

  it('keeps a confirmed save until the server value changes', () => {
    let state = initialQueueToggleState(false);

    state = queueToggleReducer(state, { type: 'start', target: true, optimistic: false });
    expect(isInQueue(state)).toBe(false);

    state = queueToggleReducer(state, { type: 'success', inQueue: true });
    expect(isInQueue(state)).toBe(true);

    const sameBase = queueToggleReducer(state, { type: 'sync', base: false });
    expect(sameBase).toBe(state);
    expect(isInQueue(sameBase)).toBe(true);

    state = queueToggleReducer(state, { type: 'sync', base: true });
    expect(isInQueue(state)).toBe(true);

    state = queueToggleReducer(state, { type: 'sync', base: false });
    expect(isInQueue(state)).toBe(false);
  });

  it('applies an optimistic toggle and reverts to the previous value on failure', () => {
    let state = initialQueueToggleState(true);

    state = queueToggleReducer(state, { type: 'start', target: false, optimistic: true });
    expect(isInQueue(state)).toBe(false);
    expect(state.pending).toBe(true);

    state = queueToggleReducer(state, { type: 'failure' });
    expect(isInQueue(state)).toBe(true);
    expect(state.pending).toBe(false);
  });

  it('ignores a second start while pending', () => {
    const pending = queueToggleReducer(initialQueueToggleState(false), {
      type: 'start',
      target: true,
      optimistic: false,
    });

    const duplicate = queueToggleReducer(pending, {
      type: 'start',
      target: true,
      optimistic: false,
    });
    expect(duplicate).toBe(pending);
  });

  it('keeps the visible value on a non optimistic failure', () => {
    const started = queueToggleReducer(initialQueueToggleState(false), {
      type: 'start',
      target: true,
      optimistic: false,
    });
    const failed = queueToggleReducer(started, { type: 'failure' });
    expect(isInQueue(failed)).toBe(false);
    expect(failed.pending).toBe(false);

    // Also preserves an existing local override when a subsequent non-optimistic action fails.
    const saved = queueToggleReducer(started, { type: 'success', inQueue: true });
    const removing = queueToggleReducer(saved, {
      type: 'start',
      target: false,
      optimistic: false,
    });
    const failedRemove = queueToggleReducer(removing, { type: 'failure' });
    expect(isInQueue(failedRemove)).toBe(true);
    expect(failedRemove.pending).toBe(false);
  });

  it('rolls an optimistic add back to false', () => {
    let state = initialQueueToggleState(false);
    state = queueToggleReducer(state, { type: 'start', target: true, optimistic: true });
    expect(isInQueue(state)).toBe(true);
    state = queueToggleReducer(state, { type: 'failure' });
    expect(isInQueue(state)).toBe(false);
  });

  it('rolls an optimistic toggle back to a previously confirmed value', () => {
    let state = initialQueueToggleState(true);
    state = queueToggleReducer(state, { type: 'start', target: false, optimistic: true });
    state = queueToggleReducer(state, { type: 'success', inQueue: false });
    state = queueToggleReducer(state, { type: 'start', target: true, optimistic: true });
    state = queueToggleReducer(state, { type: 'failure' });
    expect(isInQueue(state)).toBe(false);
  });

  it('trusts the server answer over the optimistic target on success', () => {
    let state = initialQueueToggleState(false);
    state = queueToggleReducer(state, { type: 'start', target: true, optimistic: true });
    state = queueToggleReducer(state, { type: 'success', inQueue: false });
    expect(isInQueue(state)).toBe(false);
  });

  it('keeps the optimistic target when the server value changes mid-call', () => {
    let state = initialQueueToggleState(true);
    state = queueToggleReducer(state, { type: 'start', target: false, optimistic: true });
    state = queueToggleReducer(state, { type: 'success', inQueue: false });
    state = queueToggleReducer(state, { type: 'start', target: true, optimistic: true });

    state = queueToggleReducer(state, { type: 'sync', base: false });
    expect(isInQueue(state)).toBe(true);

    state = queueToggleReducer(state, { type: 'failure' });
    expect(isInQueue(state)).toBe(false);
  });

  it('drops the local value when the server value changes during a non optimistic call', () => {
    let state = initialQueueToggleState(false);
    state = queueToggleReducer(state, { type: 'start', target: true, optimistic: false });
    state = queueToggleReducer(state, { type: 'sync', base: true });
    expect(isInQueue(state)).toBe(true);
    expect(state.pending).toBe(true);
  });
});
