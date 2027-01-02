import { Table, Tbody, Td, Th, Thead, Tr, TreeRowWrapper } from '@patternfly/react-table';
import type { CostBreakdownNode } from 'api/reports/ocpReports';
import messages from 'locales/messages';
import React, { useState } from 'react';
import type { MessageDescriptor } from 'react-intl';
import { useIntl } from 'react-intl';
import { formatCurrency, formatPercentage } from 'utils/format';

import { getCostDetailsRows, getInitialExpandedPaths, getNodeCost, getPercentOfTotal } from './utils';

interface CostDetailsTableOwnProps {
  currency?: string;
  tree: CostBreakdownNode;
}

type CostDetailsTableProps = CostDetailsTableOwnProps;

// Labels of the tree's inner levels, by the last segment of their path. Leaves are price list rates and
// show the rate's name.
const levelMessages: Record<string, MessageDescriptor> = {
  gpu_distributed: messages.gpuUnallocated,
  infrastructure: messages.breakdownCostDetailsInfrastructure,
  markup: messages.markupTitle,
  overhead: messages.costDistributionLabel,
  platform_distributed: messages.platformDistributed,
  project: messages.breakdownCostDetailsProjectCost,
  total_cost: messages.totalCost,
  unattributed_network: messages.networkUnattributedDistributed,
  unattributed_storage: messages.storageUnattributedDistributed,
  usage_cost: messages.usageCostTitle,
  worker_distributed: messages.workerUnallocated,
};

// Cost details tab table. Shows the cost split by price list rate as an expandable tree, with each row's share of the total.
const CostDetailsTable: React.FC<CostDetailsTableProps> = ({ currency, tree }) => {
  const intl = useIntl();
  const [expandedPaths, setExpandedPaths] = useState<Set<string>>(() => getInitialExpandedPaths(tree));

  const rows = getCostDetailsRows(tree, expandedPaths);
  const totalCost = getNodeCost(tree);
  const units = currency || 'USD';

  // Getters

  const getLabel = (node: CostBreakdownNode) => {
    if (node.children?.length || node.path === 'total_cost') {
      const descriptor = levelMessages[node.path.split('.').pop()];
      return descriptor ? intl.formatMessage(descriptor) : node.custom_name || node.path;
    }
    return node.custom_name || node.path;
  };

  // Handlers

  const handleOnToggle = (path: string) => {
    setExpandedPaths(prev => {
      const next = new Set(prev);
      if (next.has(path)) {
        next.delete(path);
      } else {
        next.add(path);
      }
      return next;
    });
  };

  // Render

  return (
    <Table aria-label={intl.formatMessage(messages.breakdownCostDetailsTitle)} isTreeTable>
      <Thead>
        <Tr>
          <Th width={50}>{intl.formatMessage(messages.names, { count: 1 })}</Th>
          <Th width={25}>{intl.formatMessage(messages.cost)}</Th>
          <Th width={25}>{intl.formatMessage(messages.breakdownCostDetailsPercentColumn)}</Th>
        </Tr>
      </Thead>
      <Tbody>
        {rows.map((row, rowIndex) => {
          const label = getLabel(row.node);
          const treeRowProps = {
            'aria-level': row.level,
            'aria-posinset': row.posInSet,
            'aria-setsize': row.childCount,
            isExpanded: row.isExpanded,
            isHidden: row.isHidden,
          };
          return (
            <TreeRowWrapper key={row.id} row={{ props: treeRowProps }}>
              <Td
                dataLabel={intl.formatMessage(messages.names, { count: 1 })}
                treeRow={{
                  onCollapse: () => handleOnToggle(row.id),
                  props: { ...treeRowProps, toggleAriaLabel: label },
                  rowIndex,
                }}
              >
                {label}
              </Td>
              <Td dataLabel={intl.formatMessage(messages.cost)}>{formatCurrency(row.cost, units)}</Td>
              <Td dataLabel={intl.formatMessage(messages.breakdownCostDetailsPercentColumn)}>
                {intl.formatMessage(messages.percent, {
                  value: formatPercentage(getPercentOfTotal(row.cost, totalCost)),
                })}
              </Td>
            </TreeRowWrapper>
          );
        })}
      </Tbody>
    </Table>
  );
};

export { CostDetailsTable };
