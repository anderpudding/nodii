import { describe, expect, it } from 'vitest';
import { project, rubberband, springPhysics, springs } from './motion';

describe('Apple motion helpers', () => {
  it('converts damping ratio and response into spring physics', () => {
    const { mass, stiffness, damping } = springPhysics({ dampingRatio: 1, response: 0.5 });
    expect(mass).toBe(1);
    // 임계 감쇠: damping² = 4·mass·stiffness
    expect(damping * damping).toBeCloseTo(4 * stiffness, 6);
    expect(stiffness).toBeCloseTo((2 * Math.PI) ** 2 * 4, 6);
  });

  it('keeps under-damped presets bouncier than the default', () => {
    const base = springPhysics(springs.default);
    const momentum = springPhysics(springs.momentum);
    expect(momentum.damping / Math.sqrt(momentum.stiffness)).toBeLessThan(
      base.damping / Math.sqrt(base.stiffness),
    );
  });

  it('projects a flick forward with exponential deceleration', () => {
    expect(project(0)).toBe(0);
    expect(project(1000)).toBeCloseTo(499, 0);
    expect(project(-1000)).toBeCloseTo(-499, 0);
    expect(project(1000, 0.99)).toBeLessThan(project(1000));
  });

  it('resists more the further past the edge, never beyond the dimension', () => {
    expect(rubberband(0, 100)).toBe(0);
    const near = rubberband(20, 100);
    const far = rubberband(400, 100);
    expect(near).toBeLessThan(20);
    expect(far).toBeLessThan(100);
    expect(far).toBeGreaterThan(near);
    expect(rubberband(-20, 100)).toBeCloseTo(-near, 6);
    expect(rubberband(20, 0)).toBe(0);
  });
});
