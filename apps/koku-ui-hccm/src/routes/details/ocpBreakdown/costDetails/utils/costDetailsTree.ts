import type { CostBreakdownNode } from 'api/reports/ocpReports';

export interface CostDetailsRow {
  childCount: number;
  cost: number;
  id: string;
  isExpanded: boolean;
  isHidden: boolean;
  level: number;
  node: CostBreakdownNode;
  posInSet: number;
  setSize: number;
}

// The node's cost: its own rate cost plus what distribution moved to it.
export const getNodeCost = (node: CostBreakdownNode): number =>
  (Number(node?.cost_value) || 0) + (Number(node?.distributed_cost) || 0);

const isLeaf = (node: CostBreakdownNode) => !node.children?.length;

// One row per rate under each parent: the API's leaves are per namespace, node, and rate.
export const mergeRateLeaves = (node: CostBreakdownNode): CostBreakdownNode => {
  if (isLeaf(node)) {
    return node;
  }
  const merged: CostBreakdownNode[] = [];
  const byRate = new Map<string, CostBreakdownNode>();
  for (const child of node.children) {
    if (!isLeaf(child)) {
      merged.push(mergeRateLeaves(child));
      continue;
    }
    const rate = child.custom_name || child.path;
    const existing = byRate.get(rate);
    if (existing) {
      existing.cost_value = (Number(existing.cost_value) || 0) + (Number(child.cost_value) || 0);
      existing.distributed_cost = (Number(existing.distributed_cost) || 0) + (Number(child.distributed_cost) || 0);
    } else {
      const leaf = { ...child, path: `${node.path}.${rate}` };
      byRate.set(rate, leaf);
      merged.push(leaf);
    }
  }
  return { ...node, children: merged };
};

// The tree without overhead, for "Don't distribute overhead costs": the root holds the project cost only.
export const withoutOverhead = (root: CostBreakdownNode): CostBreakdownNode => {
  const children = (root.children ?? []).filter(child => child.top_category !== 'overhead');
  const cost = children.reduce((sum, child) => sum + getNodeCost(child), 0);
  return { ...root, children, cost_value: cost, distributed_cost: 0 };
};

// The paths expanded at first: the root and the level below it.
export const getInitialExpandedPaths = (root: CostBreakdownNode): Set<string> => {
  const paths = new Set<string>();
  if (root?.children?.length) {
    paths.add(root.path);
    for (const child of root.children) {
      if (child.children?.length) {
        paths.add(child.path);
      }
    }
  }
  return paths;
};

// The visible tree as table rows, parents first, children sorted by cost.
export const getCostDetailsRows = (root: CostBreakdownNode, expandedPaths: Set<string>): CostDetailsRow[] => {
  const rows: CostDetailsRow[] = [];
  const flatten = (nodes: CostBreakdownNode[], level: number, isHidden: boolean) => {
    const sorted = [...nodes].sort((a, b) => getNodeCost(b) - getNodeCost(a));
    sorted.forEach((node, index) => {
      const isExpanded = expandedPaths.has(node.path);
      rows.push({
        childCount: node.children?.length ?? 0,
        cost: getNodeCost(node),
        id: node.path,
        isExpanded,
        isHidden,
        level,
        node,
        posInSet: index + 1,
        setSize: sorted.length,
      });
      if (node.children?.length) {
        flatten(node.children, level + 1, isHidden || !isExpanded);
      }
    });
  };
  if (root?.path) {
    flatten([root], 1, false);
  }
  return rows;
};

// The node's share of the root's cost, as a percentage.
export const getPercentOfTotal = (cost: number, totalCost: number): number =>
  totalCost ? (cost / totalCost) * 100 : 0;
