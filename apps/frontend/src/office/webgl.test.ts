import { describe, expect, it, vi } from 'vitest';
import { isWebGLAvailable } from './webgl.ts';

const canvasWith = (getContext: () => unknown) => () =>
  ({ getContext }) as unknown as HTMLCanvasElement;

describe('isWebGLAvailable', () => {
  it('is true with WebGL 2 and releases the test context', () => {
    const loseContext = vi.fn();
    const context = { getExtension: () => ({ loseContext }) };
    expect(isWebGLAvailable(canvasWith(() => context))).toBe(true);
    expect(loseContext).toHaveBeenCalledOnce();
  });

  it('is false when WebGL 2 is missing', () => {
    expect(isWebGLAvailable(canvasWith(() => null))).toBe(false);
  });

  it('is false when the browser blocks it with an error', () => {
    const blocked = () => {
      throw new Error('blocked');
    };
    expect(isWebGLAvailable(canvasWith(blocked))).toBe(false);
  });
});
