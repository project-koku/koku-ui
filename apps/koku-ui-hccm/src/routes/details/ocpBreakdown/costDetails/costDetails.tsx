import { getQuery } from 'api/queries/query';
import type { CostBreakdownNode, CostBreakdownReport } from 'api/reports/ocpReports';
import { ReportPathsType, ReportType } from 'api/reports/report';
import type { AxiosError } from 'axios';
import messages from 'locales/messages';
import React, { useEffect } from 'react';
import { useIntl } from 'react-intl';
import { useDispatch, useSelector } from 'react-redux';
import type { AnyAction } from 'redux';
import type { ThunkDispatch } from 'redux-thunk';
import { ComputedReportItemValueType } from 'routes/components/charts/common';
import { NoData } from 'routes/components/page/noData';
import { NotAvailable } from 'routes/components/page/notAvailable';
import { LoadingState } from 'routes/components/state/loadingState';
import type { RootState } from 'store';
import { FetchStatus } from 'store/common';
import { reportActions, reportSelectors } from 'store/reports';

import { CostDetailsTable } from './costDetailsTable';
import { mergeRateLeaves, withoutOverhead } from './utils';

interface CostDetailsOwnProps {
  costDistribution?: string;
  currency?: string;
  groupBy?: string;
  groupByValue?: string | number;
  timeScopeValue?: number;
}

export interface CostDetailsMapProps {
  currency?: string;
  groupBy?: string;
  groupByValue?: string | number;
  timeScopeValue?: number;
}

export interface CostDetailsStateProps {
  report?: CostBreakdownReport;
  reportError?: AxiosError;
  reportFetchStatus?: FetchStatus;
}

type CostDetailsProps = CostDetailsOwnProps;

const reportPathsType = ReportPathsType.ocp;
const reportType = ReportType.costBreakdown;

// OpenShift breakdown page tab. Shows the selected project's, cluster's, or node's cost split by price list rate.
const CostDetails: React.FC<CostDetailsProps> = ({
  costDistribution,
  currency,
  groupBy,
  groupByValue,
  timeScopeValue,
}) => {
  const intl = useIntl();
  const { report, reportError, reportFetchStatus } = useMapToProps({
    currency,
    groupBy,
    groupByValue,
    timeScopeValue,
  });

  const tree: CostBreakdownNode = report?.data?.[0]?.tree;
  const hasNoData = !tree?.path;
  const isLoading = reportFetchStatus === FetchStatus.inProgress;
  // With "Don't distribute overhead costs", the tree holds the project cost only, as the rest of the page.
  const isDistributed = !costDistribution || costDistribution === ComputedReportItemValueType.distributed;

  // Render

  if (reportError) {
    return <NotAvailable />;
  }
  if (isLoading) {
    return <LoadingState />;
  }
  if (hasNoData) {
    return <NoData title={intl.formatMessage(messages.breakdownCostDetailsTitle)} />;
  }
  const merged = mergeRateLeaves(tree);
  return <CostDetailsTable currency={currency} tree={isDistributed ? merged : withoutOverhead(merged)} />;
};

const useMapToProps = ({
  currency,
  groupBy,
  groupByValue,
  timeScopeValue,
}: CostDetailsMapProps): CostDetailsStateProps => {
  const dispatch: ThunkDispatch<RootState, any, AnyAction> = useDispatch();

  const reportQuery = {
    ...(currency && { currency }),
    filter: {
      resolution: 'monthly',
      time_scope_units: 'month',
      time_scope_value: timeScopeValue ?? -1,
      ...(groupBy && groupByValue && groupByValue !== '*' && { [`exact:${groupBy}`]: groupByValue }),
    },
    view: 'tree',
  };
  const reportQueryString = getQuery(reportQuery);
  const report = useSelector((state: RootState) =>
    reportSelectors.selectReport(state, reportPathsType, reportType, reportQueryString)
  ) as unknown as CostBreakdownReport;
  const reportError = useSelector((state: RootState) =>
    reportSelectors.selectReportError(state, reportPathsType, reportType, reportQueryString)
  );
  const reportFetchStatus = useSelector((state: RootState) =>
    reportSelectors.selectReportFetchStatus(state, reportPathsType, reportType, reportQueryString)
  );

  useEffect(() => {
    if (reportFetchStatus !== FetchStatus.inProgress) {
      dispatch(reportActions.fetchReport(reportPathsType, reportType, reportQueryString));
    }
  }, [dispatch, reportQueryString]);

  return { report, reportError, reportFetchStatus };
};

export { CostDetails };
