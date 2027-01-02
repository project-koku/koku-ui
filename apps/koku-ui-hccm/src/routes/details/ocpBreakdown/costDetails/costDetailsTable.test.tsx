import { fireEvent, render, screen } from '@testing-library/react';
import type { CostBreakdownNode } from 'api/reports/ocpReports';
import React from 'react';
import { IntlProvider } from 'react-intl';
import { formatCurrency } from 'utils/format';

import { CostDetailsTable } from './costDetailsTable';

const tree: CostBreakdownNode = {
  path: 'total_cost',
  cost_value: 150,
  distributed_cost: 50,
  children: [
    {
      path: 'project',
      top_category: 'project',
      cost_value: 150,
      children: [
        {
          path: 'project.usage_cost',
          top_category: 'project',
          cost_value: 150,
          children: [{ path: 'project.usage_cost.gpu', custom_name: 'gpu_cost_per_month', cost_value: 150 }],
        },
      ],
    },
    {
      path: 'overhead',
      top_category: 'overhead',
      distributed_cost: 50,
      children: [
        {
          path: 'overhead.platform_distributed',
          top_category: 'overhead',
          distributed_cost: 50,
          children: [{ path: 'overhead.platform_distributed.node', custom_name: 'node_cost_per_month', distributed_cost: 50 }],
        },
      ],
    },
  ],
};

const renderTable = () =>
  render(
    <IntlProvider locale="en">
      <CostDetailsTable currency="USD" tree={tree} />
    </IntlProvider>
  );

describe('CostDetailsTable', () => {
  it('labels the inner levels and shows each row cost and share of the total', () => {
    renderTable();
    expect(screen.getByText('Total cost')).toBeInTheDocument();
    expect(screen.getByText('Project cost')).toBeInTheDocument();
    expect(screen.getByText('Overhead cost')).toBeInTheDocument();
    expect(screen.getByText(formatCurrency(200, 'USD'))).toBeInTheDocument();
    // The test setup renders a message with values as its default text plus the values.
    // Project cost, usage cost, and its rate are 75 %; overhead, platform distributed, and its rate 25 %.
    expect(screen.getAllByText(/"value":"75"/)).toHaveLength(3);
    expect(screen.getAllByText(/"value":"25"/)).toHaveLength(3);
  });

  it('shows the rates of a level when it is expanded', () => {
    renderTable();
    const rate = screen.getByText('gpu_cost_per_month');
    expect(rate.closest('tr')).toHaveAttribute('hidden');
    fireEvent.click(screen.getByRole('button', { name: 'Usage cost' }));
    expect(screen.getByText('gpu_cost_per_month').closest('tr')).not.toHaveAttribute('hidden');
  });
});
