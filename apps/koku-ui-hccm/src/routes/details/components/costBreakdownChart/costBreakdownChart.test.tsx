import { render, screen } from '@testing-library/react';
import React from 'react';

import CostBreakdownChart from './costBreakdownChart';

jest.mock('react-intl', () => {
  const actual = jest.requireActual('react-intl');
  const ReactLib = require('react');
  return {
    __esModule: true,
    ...actual,
    injectIntl: (Comp: any) => (props: any) =>
      ReactLib.createElement(Comp, {
        ...props,
        intl: {
          formatMessage: (m: { defaultMessage?: string; id?: string }) => m.defaultMessage || m.id || '',
        },
      }),
  };
});

jest.mock('@patternfly/react-charts/echarts', () => {
  const ReactLib = require('react');
  return {
    Charts: ({ themeColor }) =>
      ReactLib.createElement('div', {
        'data-testid': themeColor === 'skeleton' ? 'skeleton-chart' : 'sankey-chart',
      }),
    ThemeColor: { green: 'green', skeleton: 'skeleton' },
  };
});

jest.mock('echarts/core', () => ({ use: jest.fn() }));
jest.mock('echarts/charts', () => ({ SankeyChart: {} }));
jest.mock('echarts/components', () => ({ TitleComponent: {}, TooltipComponent: {} }));
jest.mock('echarts/renderers', () => ({ SVGRenderer: {} }));

jest.mock('routes/components/charts/common', () => ({
  ComputedReportItemValueType: { distributed: 'distributed' },
  getResizeObserver: () => () => undefined,
}));

const zeroReport = {
  meta: {
    total: {
      cost: {
        raw: { value: 0 },
        markup: { value: 0 },
        usage: { value: 0 },
      },
    },
  },
} as any;

const nonZeroReport = {
  meta: {
    total: {
      cost: {
        raw: { value: 21.25 },
        markup: { value: 0 },
        usage: { value: 0 },
      },
    },
  },
} as any;

const renderChart = (props: Record<string, unknown> = {}) =>
  render(<CostBreakdownChart currency="USD" id="cost-breakdown" {...props} />);

describe('CostBreakdownChart', () => {
  test('shows skeleton while report is loading', () => {
    renderChart();
    expect(screen.getByTestId('skeleton-chart')).toBeInTheDocument();
    expect(screen.queryByText('No data')).not.toBeInTheDocument();
  });

  test('shows No data when all link values are zero', async () => {
    renderChart({ report: zeroReport });
    expect(await screen.findByText('No data')).toBeInTheDocument();
    expect(screen.queryByTestId('skeleton-chart')).not.toBeInTheDocument();
    expect(screen.queryByTestId('sankey-chart')).not.toBeInTheDocument();
  });

  test('renders Sankey when at least one link value is non-zero', async () => {
    renderChart({ report: nonZeroReport });
    expect(await screen.findByTestId('sankey-chart')).toBeInTheDocument();
    expect(screen.queryByText('No data')).not.toBeInTheDocument();
    expect(screen.queryByTestId('skeleton-chart')).not.toBeInTheDocument();
  });
});
