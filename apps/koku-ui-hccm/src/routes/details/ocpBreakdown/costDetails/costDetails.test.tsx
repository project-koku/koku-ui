import { render, screen } from '@testing-library/react';
import React from 'react';
import { IntlProvider } from 'react-intl';
import { FetchStatus } from 'store/common';

import { CostDetails } from './costDetails';

const mockSelectReport = jest.fn();
const mockSelectReportError = jest.fn();
const mockSelectReportFetchStatus = jest.fn();
const mockFetchReport = jest.fn((...args: unknown[]) => ({ type: 'MOCK_FETCH_REPORT', args }));

jest.mock('react-redux', () => ({
  ...jest.requireActual('react-redux'),
  useDispatch: () => jest.fn(),
  useSelector: (selector: (state: unknown) => unknown) => selector({}),
}));

jest.mock('store/reports', () => ({
  reportActions: { fetchReport: (...args: unknown[]) => mockFetchReport(...args) },
  reportSelectors: {
    selectReport: (...args: unknown[]) => mockSelectReport(...args),
    selectReportError: (...args: unknown[]) => mockSelectReportError(...args),
    selectReportFetchStatus: (...args: unknown[]) => mockSelectReportFetchStatus(...args),
  },
}));

jest.mock('./costDetailsTable', () => ({
  CostDetailsTable: ({ tree }: { tree: { children?: { path: string }[] } }) => (
    <div data-testid="cost-details-table">{tree.children.map(child => child.path).join(',')}</div>
  ),
}));

jest.mock('routes/components/page/noData', () => ({ NoData: () => <div data-testid="no-data" /> }));
jest.mock('routes/components/page/notAvailable', () => ({ NotAvailable: () => <div data-testid="not-available" /> }));
jest.mock('routes/components/state/loadingState', () => ({ LoadingState: () => <div data-testid="loading" /> }));

const tree = {
  path: 'total_cost',
  children: [
    { path: 'project', top_category: 'project', cost_value: 70, children: [{ path: 'project.cpu', cost_value: 70 }] },
    { path: 'overhead', top_category: 'overhead', distributed_cost: 30, children: [{ path: 'overhead.node', distributed_cost: 30 }] },
  ],
};

const renderCostDetails = (props = {}) =>
  render(
    <IntlProvider locale="en">
      <CostDetails groupBy="project" groupByValue="London" timeScopeValue={-2} {...props} />
    </IntlProvider>
  );

describe('CostDetails', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockSelectReport.mockReturnValue({ data: [{ date: '2026-10', tree }] });
    mockSelectReportError.mockReturnValue(undefined);
    mockSelectReportFetchStatus.mockReturnValue(FetchStatus.complete);
  });

  it('requests the tree of the selected project and month', () => {
    renderCostDetails();
    const queryString = mockFetchReport.mock.calls[0][2] as string;
    // Exact: "openshift" must not match "openshift-gpu-demo" too
    expect(decodeURIComponent(queryString)).toContain('filter[exact:project]=London');
    expect(decodeURIComponent(queryString)).toContain('filter[time_scope_value]=-2');
    expect(queryString).toContain('view=tree');
  });

  it('requests the costs in the selected currency, again when it changes', () => {
    const { rerender } = renderCostDetails({ currency: 'USD' });
    expect(mockFetchReport.mock.calls[0][2]).toContain('currency=USD');
    rerender(
      <IntlProvider locale="en">
        <CostDetails currency="EUR" groupBy="project" groupByValue="London" timeScopeValue={-2} />
      </IntlProvider>
    );
    expect(mockFetchReport).toHaveBeenCalledTimes(2);
    expect(mockFetchReport.mock.calls[1][2]).toContain('currency=EUR');
  });

  it('shows the whole tree when costs are distributed', () => {
    renderCostDetails({ costDistribution: 'distributed' });
    expect(screen.getByTestId('cost-details-table')).toHaveTextContent('project,overhead');
  });

  it('leaves the overhead out when costs are not distributed', () => {
    renderCostDetails({ costDistribution: 'total' });
    expect(screen.getByTestId('cost-details-table')).toHaveTextContent('project');
    expect(screen.getByTestId('cost-details-table')).not.toHaveTextContent('overhead');
  });

  it('shows the empty, loading, and error states', () => {
    mockSelectReport.mockReturnValue({ data: [{ date: '2026-10', tree: {} }] });
    const { unmount } = renderCostDetails();
    expect(screen.getByTestId('no-data')).toBeInTheDocument();
    unmount();

    mockSelectReportFetchStatus.mockReturnValue(FetchStatus.inProgress);
    const loading = renderCostDetails();
    expect(screen.getByTestId('loading')).toBeInTheDocument();
    loading.unmount();

    mockSelectReportFetchStatus.mockReturnValue(FetchStatus.complete);
    mockSelectReportError.mockReturnValue({ message: 'boom' });
    renderCostDetails();
    expect(screen.getByTestId('not-available')).toBeInTheDocument();
  });
});
