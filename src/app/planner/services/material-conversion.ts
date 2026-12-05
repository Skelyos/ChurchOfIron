import { MaterialConversionFamily } from '../data/material-conversions';
import { Inventory, MaterialCost } from '../models/planner.model';

export interface ConversionStep {
  fromId: string;
  fromAmount: number;
  toId: string;
  toAmount: number;
}

export interface ConvertedMaterial {
  missing: number;
  steps: ConversionStep[];
}

export interface ConversionAction extends ConversionStep {
  dependsOn: number[];
}

export function planMaterialConversions(
  family: MaterialConversionFamily, required: MaterialCost, inventory: Inventory,
): Map<string, ConvertedMaterial> {
  const { items } = family;
  let available = items.map((id) => Math.max(0, Math.floor(inventory[id] ?? 0) - (required[id] ?? 0)));
  const missing = items.map((id) => Math.max(0, (required[id] ?? 0) - Math.floor(inventory[id] ?? 0)));
  const result = new Map<string, ConvertedMaterial>();

  for (let target = items.length - 1; target >= 0; target--) {
    let shortfall = missing[target];
    const steps: ConversionStep[] = [];
    if (shortfall > 0) {
      const trial = [...available];
      const trialSteps: ConversionStep[] = [];
      const produce = (index: number, amount: number): void => {
        if (index === 0 || trial[index] >= amount) return;
        const batches = amount - trial[index];
        produce(index - 1, batches * 3);
        const count = Math.min(batches, Math.floor(trial[index - 1] / 3));
        if (!count) return;
        trial[index - 1] -= count * 3;
        trial[index] += count;
        trialSteps.push({ fromId: items[index - 1], fromAmount: count * 3, toId: items[index], toAmount: count });
      };
      let capacity = trial[0];
      for (let index = 1; index <= target; index++) capacity = Math.floor(capacity / 3) + trial[index];
      produce(target, Math.min(shortfall, capacity));
      const crafted = Math.min(shortfall, trial[target]);
      if (crafted) {
        trial[target] -= crafted;
        shortfall -= crafted;
        available = trial;
        steps.push(...trialSteps);
      }

      if (family.dismantle) {
        for (let source = target + 1; source < items.length && shortfall > 0; source++) {
          const factor = 3 ** (source - target);
          let count = Math.min(available[source], Math.ceil(shortfall / factor));
          if (!count) continue;
          available[source] -= count;
          for (let index = source; index > target; index--) {
            steps.push({ fromId: items[index], fromAmount: count, toId: items[index - 1], toAmount: count * 3 });
            count *= 3;
          }
          const used = Math.min(shortfall, count);
          shortfall -= used;
          available[target] += count - used;
        }
      }
    }
    result.set(items[target], { missing: shortfall, steps });
  }
  return result;
}

export function conversionActions(
  family: MaterialConversionFamily, required: MaterialCost, inventory: Inventory,
  allocation: Map<string, ConvertedMaterial>,
): Map<string, ConversionAction[]> {
  type Lot = { amount: number; source?: number };
  const lots = new Map<string, Lot[]>(family.items.map((id) => [id, [{
    amount: Math.max(0, Math.floor(inventory[id] ?? 0) - (required[id] ?? 0)),
  }]]));
  const actions: ConversionAction[] = [];
  const actionsByTarget = new Map<string, number[]>();
  const take = (id: string, amount: number): number[] => {
    const sources = new Set<number>();
    for (const lot of lots.get(id) ?? []) {
      const count = Math.min(amount, lot.amount);
      if (count && lot.source !== undefined) sources.add(lot.source);
      lot.amount -= count;
      amount -= count;
      if (!amount) break;
    }
    if (amount) throw new Error(`Conversion plan has insufficient ${id}`);
    return [...sources];
  };
  for (const id of [...family.items].reverse()) {
    const plan = allocation.get(id);
    if (!plan) throw new Error(`Missing conversion plan for ${id}`);
    const indices: number[] = [];
    for (const step of plan.steps) {
      const dependsOn = take(step.fromId, step.fromAmount);
      const index = actions.length;
      actions.push({ ...step, dependsOn });
      lots.get(step.toId)!.push({ amount: step.toAmount, source: index });
      indices.push(index);
    }
    const initialMissing = Math.max(0, (required[id] ?? 0) - Math.floor(inventory[id] ?? 0));
    take(id, initialMissing - plan.missing);
    actionsByTarget.set(id, indices);
  }

  const result = new Map<string, ConversionAction[]>();
  for (const [id, indices] of actionsByTarget) {
    const needed = new Set<number>();
    const include = (index: number): void => {
      if (needed.has(index)) return;
      needed.add(index);
      actions[index].dependsOn.forEach(include);
    };
    indices.forEach(include);
    const ordered = [...needed].sort((a, b) => a - b);
    result.set(id, ordered.map((index) => ({
      ...actions[index],
      dependsOn: actions[index].dependsOn.map((dependency) => ordered.indexOf(dependency)),
    })));
  }
  return result;
}

export function applyConversionStep(inventory: Inventory, step: ConversionStep): Inventory {
  const owned = inventory[step.fromId] ?? 0;
  const output = inventory[step.toId] ?? 0;
  if (step.fromId === step.toId || !Number.isSafeInteger(step.fromAmount) || step.fromAmount <= 0 ||
      !Number.isSafeInteger(step.toAmount) || step.toAmount <= 0 ||
      !Number.isSafeInteger(owned) || owned < step.fromAmount ||
      !Number.isSafeInteger(output) || output < 0 || !Number.isSafeInteger(output + step.toAmount)) {
    throw new Error('The conversion cannot be applied to the current inventory.');
  }
  return { ...inventory, [step.fromId]: owned - step.fromAmount, [step.toId]: output + step.toAmount };
}
