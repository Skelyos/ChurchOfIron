import { MaterialConversionFamily } from '../data/material-conversions';
import { applyConversionStep, conversionActions, planMaterialConversions } from './material-conversion';

describe('material tier conversion planning', () => {
  const family: MaterialConversionFamily = { game: 'zzz', items: ['low', 'mid', 'high'], dismantle: true };

  it('reserves exact-tier needs before crafting toward the highest shortage', () => {
    const result = planMaterialConversions(family, { low: 2, mid: 1, high: 1 }, { low: 11, mid: 1 });
    expect(result.get('low')?.missing).toBe(0);
    expect(result.get('mid')?.missing).toBe(0);
    expect(result.get('high')).toEqual({ missing: 0, steps: [
      { fromId: 'low', fromAmount: 9, toId: 'mid', toAmount: 3 },
      { fromId: 'mid', fromAmount: 3, toId: 'high', toAmount: 1 },
    ] });
  });

  it('uses surplus for the highest shortage first without using it twice', () => {
    const result = planMaterialConversions(family, { mid: 1, high: 1 }, { low: 9 });
    expect(result.get('high')?.missing).toBe(0);
    expect(result.get('mid')?.missing).toBe(1);
  });

  it('dismantles surplus only, retains remainders and reports concrete steps', () => {
    const result = planMaterialConversions(family, { high: 1, mid: 2, low: 1 }, { high: 2 });
    expect(result.get('high')?.missing).toBe(0);
    expect(result.get('mid')).toEqual({ missing: 0, steps: [
      { fromId: 'high', fromAmount: 1, toId: 'mid', toAmount: 3 },
    ] });
    expect(result.get('low')).toEqual({ missing: 0, steps: [
      { fromId: 'mid', fromAmount: 1, toId: 'low', toAmount: 3 },
    ] });
  });

  it('does not dismantle when the game only supports upgrading', () => {
    const result = planMaterialConversions({ ...family, game: 'wuwa', dismantle: false }, { mid: 2 }, { high: 1 });
    expect(result.get('mid')).toEqual({ missing: 2, steps: [] });
  });

  it('does not spend incomplete batches or partially craft an unfillable higher tier', () => {
    const result = planMaterialConversions(family, { high: 1, mid: 1 }, { low: 5 });
    expect(result.get('high')?.missing).toBe(1);
    expect(result.get('mid')).toEqual({ missing: 0, steps: [
      { fromId: 'low', fromAmount: 3, toId: 'mid', toAmount: 1 },
    ] });
  });

  it('does not craft unnecessary intermediate items when only part of a shortage can be filled', () => {
    const result = planMaterialConversions(family, { high: 2, low: 2 }, { mid: 3, low: 5 });
    expect(result.get('high')).toEqual({ missing: 1, steps: [
      { fromId: 'mid', fromAmount: 3, toId: 'high', toAmount: 1 },
    ] });
    expect(result.get('low')?.missing).toBe(0);
  });

  it('includes prerequisite steps from earlier suggestions without unrelated conversions', () => {
    const required = { high: 1, mid: 2, low: 1 };
    const inventory = { high: 2 };
    const plan = planMaterialConversions(family, required, inventory);
    const actions = conversionActions(family, required, inventory, plan);
    expect(actions.get('low')).toEqual([
      { fromId: 'high', fromAmount: 1, toId: 'mid', toAmount: 3, dependsOn: [] },
      { fromId: 'mid', fromAmount: 1, toId: 'low', toAmount: 3, dependsOn: [0] },
    ]);
  });

  it('applies each step atomically and rejects insufficient or invalid inventory', () => {
    const step = { fromId: 'low', fromAmount: 9, toId: 'mid', toAmount: 3 };
    const inventory = { low: 9, mid: 2, high: 4 };
    expect(applyConversionStep(inventory, step)).toEqual({ low: 0, mid: 5, high: 4 });
    expect(inventory).toEqual({ low: 9, mid: 2, high: 4 });
    expect(() => applyConversionStep({ low: 8 }, step)).toThrowError(/current inventory/);
    expect(() => applyConversionStep({ low: 9 }, { ...step, toAmount: -1 })).toThrowError(/current inventory/);
  });
});
