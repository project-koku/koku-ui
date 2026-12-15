import type { CostBreakdownNode } from 'api/reports/ocpReports';

import {
  getCostDetailsRows,
  getInitialExpandedPaths,
  getNodeCost,
  getPercentOfTotal,
  mergeRateLeaves,
  withoutOverhead,
} from './costDetailsTree';

// London, October, from the RTU demo: two nodes share the GPU rate.
const tree = (): CostBreakdownNode => ({
  path: 'total_cost',
  cost_value: 10347.85,
  distributed_cost: 6113.38,
  children: [
    {
      path: 'project',
      top_category: 'project',
      cost_value: 10347.85,
      children: [
        {
          path: 'project.usage_cost',
          top_category: 'project',
          cost_value: 10347.85,
          children: [
            { path: 'project.usage_cost.London.compute_1.gpu', custom_name: 'gpu', cost_value: 6000 },
            { path: 'project.usage_cost.London.compute_4.gpu', custom_name: 'gpu', cost_value: 4000 },
            { path: 'project.usage_cost.London.compute_4.cpu', custom_name: 'cpu', cost_value: 347.85 },
          ],
        },
      ],
    },
    {
      path: 'overhead',
      top_category: 'overhead',
      distributed_cost: 6113.38,
      children: [
        {
          path: 'overhead.gpu_distributed',
          top_category: 'overhead',
          distributed_cost: 6113.38,
          children: [{ path: 'overhead.gpu_distributed.usage_cost.London.compute_4.gpu', custom_name: 'gpu', distributed_cost: 6113.38 }],
        },
      ],
    },
  ],
});

describe('costDetailsTree', () => {
  it('adds the own and the distributed cost of a node', () => {
    expect(getNodeCost(tree())).toBeCloseTo(16461.23, 2);
    expect(getNodeCost({ path: 'x' })).toBe(0);
  });

  it('merges the leaves of one rate under a parent', () => {
    const usage = mergeRateLeaves(tree()).children[0].children[0];
    expect(usage.children.map(child => [child.custom_name, getNodeCost(child)])).toEqual([
      ['gpu', 10000],
      ['cpu', 347.85],
    ]);
  });

  it('drops the overhead when costs are not distributed', () => {
    const root = withoutOverhead(tree());
    expect(root.children.map(child => child.path)).toEqual(['project']);
    expect(getNodeCost(root)).toBeCloseTo(10347.85, 2);
  });

  it('expands the root and the level below it at first', () => {
    expect([...getInitialExpandedPaths(tree())]).toEqual(['total_cost', 'project', 'overhead']);
  });

  it('flattens the visible tree, largest cost first, and hides collapsed children', () => {
    const rows = getCostDetailsRows(mergeRateLeaves(tree()), new Set(['total_cost', 'project']));
    expect(rows.map(row => [row.id, row.level, row.isHidden])).toEqual([
      ['total_cost', 1, false],
      ['project', 2, false],
      ['project.usage_cost', 3, false],
      ['project.usage_cost.gpu', 4, true],
      ['project.usage_cost.cpu', 4, true],
      ['overhead', 2, false],
      ['overhead.gpu_distributed', 3, true],
      ['overhead.gpu_distributed.gpu', 4, true],
    ]);
  });

  it('gives the share of the total as a percentage', () => {
    expect(getPercentOfTotal(25, 200)).toBe(12.5);
    expect(getPercentOfTotal(25, 0)).toBe(0);
  });
});
