import { ProviderType } from 'api/providers';
import { getProvidersQuery } from 'api/queries/providersQuery';
import type { Query } from 'api/queries/query';
import { getQuery, parseQuery } from 'api/queries/query';
import { ReportPathsType, ReportType } from 'api/reports/report';
import { RosType } from 'api/ros';
import { TagPathsType } from 'api/tags/tag';
import { isOnPremEnabled } from 'components/featureToggle';
import messages from 'locales/messages';
import React, { useEffect } from 'react';
import type { WrappedComponentProps } from 'react-intl';
import { injectIntl } from 'react-intl';
import { connect } from 'react-redux';
import { routes } from 'routes';
import type { BreakdownStateProps } from 'routes/details/components/breakdown';
import { BreakdownBase } from 'routes/details/components/breakdown';
import { ProviderBreakdownModal } from 'routes/details/components/providerStatus';
import { ClusterInfoModal } from 'routes/details/ocpBreakdown/clusterInfo';
import { getGroupById, getGroupByValue } from 'routes/utils/groupBy';
import { filterProviders } from 'routes/utils/providers';
import { getQueryState } from 'routes/utils/queryState';
import { getTimeScopeValue } from 'routes/utils/timeScope';
import { createMapStateToProps } from 'store/common';
import { providersQuery, providersSelectors } from 'store/providers';
import { reportActions, reportSelectors } from 'store/reports';
import { rosActions, rosSelectors } from 'store/ros';
import { uiActions } from 'store/ui';
import { formatPath } from 'utils/paths';
import {
  breadcrumbLabelKey,
  breadcrumbPathKey,
  breakdownDescKey,
  breakdownTitleKey,
  platformCategoryKey,
} from 'utils/props';
import type { RouterComponentProps } from 'utils/router';
import { withRouter } from 'utils/router';
import { getCostDistribution, getCurrency } from 'utils/sessionStorage';

import { CostDetails } from './costDetails';
import { CostOverview } from './costOverview';
import { HistoricalData } from './historicalData';
import { OcpOptimizations } from './optimizations';
import { Virtualization } from './virtualization';

interface OcpBreakdownDispatchProps {
  closeOptimizationsDrawer?: typeof uiActions.closeOptimizationsDrawer;
  fetchReport?: typeof reportActions.fetchReport;
  fetchRos?: typeof rosActions.fetchRos;
}

type OcpBreakdownOwnProps = RouterComponentProps & WrappedComponentProps;

const detailsURL = formatPath(routes.ocpDetails.path);
const reportType = ReportType.cost;
const reportPathsType = ReportPathsType.ocp;

const mapStateToProps = createMapStateToProps<OcpBreakdownOwnProps, BreakdownStateProps>((state, { intl, router }) => {
  const queryFromRoute = parseQuery<Query>(router.location.search);
  const queryStateName = 'detailsState';
  const queryState = getQueryState(router.location, queryStateName);

  const groupBy = getGroupById(queryFromRoute);
  const groupByValue = getGroupByValue(queryFromRoute);

  const costDistribution = groupBy === 'project' ? getCostDistribution() : undefined;
  const currency = getCurrency();
  const isFilterByExact = groupBy && groupByValue !== '*';
  const timeScopeValue = getTimeScopeValue(queryState);

  const query = { ...queryFromRoute };
  const reportQuery = {
    currency,
    filter: {
      resolution: 'monthly',
      time_scope_units: 'month',
      time_scope_value: timeScopeValue,
    },
    filter_by: {
      // Add filters here to apply logical OR/AND
      ...(queryState?.filter_by && queryState.filter_by),
      ...(queryFromRoute?.isPlatformCosts && { category: platformCategoryKey }),
      // Omit filters associated with the current group_by -- see https://redhat.atlassian.net/browse/COST-1131 and https://redhat.atlassian.net/browse/COST-3642
      ...(isFilterByExact && {
        [groupBy]: undefined, // Replace with "exact:" filter below -- see https://redhat.atlassian.net/browse/COST-6659
        [`exact:${groupBy}`]: groupByValue,
      }),
    },
    exclude: {
      ...(queryState?.exclude && queryState.exclude),
    },
    group_by: {
      // Required because distributed costs are only included with group_by project
      ...(groupBy && { [groupBy]: isFilterByExact ? '*' : groupByValue }),
    },
    // Todo: Uncomment to omit group_by in breakdown page
    // ...(!isFilterByExact && {
    //   group_by: {
    //     ...(groupBy && { [groupBy]: groupByValue }),
    //   },
    // }),
  };

  const reportQueryString = getQuery(reportQuery);
  const report = reportSelectors.selectReport(state, reportPathsType, reportType, reportQueryString);
  const reportError = reportSelectors.selectReportError(state, reportPathsType, reportType, reportQueryString);
  const reportFetchStatus = reportSelectors.selectReportFetchStatus(
    state,
    reportPathsType,
    reportType,
    reportQueryString
  );

  const providersQueryString = getProvidersQuery(providersQuery);
  const providers = providersSelectors.selectProviders(state, ProviderType.all, providersQueryString);
  const providersFetchStatus = providersSelectors.selectProvidersFetchStatus(
    state,
    ProviderType.all,
    providersQueryString
  );

  const title = queryFromRoute[breakdownTitleKey] ? queryFromRoute[breakdownTitleKey] : groupByValue;
  const isRosAvailable = !isOnPremEnabled || rosSelectors.selectRosAvailable(state, RosType.openApi, undefined);

  return {
    breadcrumbLabel: queryFromRoute[breadcrumbLabelKey],
    breadcrumbPath: queryFromRoute?.[breadcrumbPathKey] || formatPath(routes.ocpDetails.path),
    clusterInfoComponent: groupBy === 'cluster' ? <ClusterInfoModal clusterId={groupByValue} /> : undefined,
    dataDetailsComponent:
      groupBy === 'cluster' ? (
        <ProviderBreakdownModal clusterId={groupByValue} isOverallStatus providerType={ProviderType.ocp} />
      ) : undefined,
    costDetailsComponent:
      ['cluster', 'node', 'project'].includes(groupBy) && groupByValue !== '*' ? (
        <CostDetails
          costDistribution={costDistribution}
          currency={currency}
          groupBy={groupBy}
          groupByValue={groupByValue}
          timeScopeValue={timeScopeValue}
        />
      ) : undefined,
    costDistribution,
    costOverviewComponent: (
      <CostOverview
        costDistribution={costDistribution}
        currency={currency}
        groupBy={groupBy}
        isPlatformCosts={queryFromRoute?.isPlatformCosts}
        queryStateName={queryStateName}
        report={report}
        title={title}
      />
    ),
    currency,
    description: queryFromRoute[breakdownDescKey],
    detailsURL,
    emptyStateTitle: intl.formatMessage(messages.ocpDetailsTitle),
    groupBy,
    groupByValue,
    historicalDataComponent: (
      <HistoricalData
        costDistribution={costDistribution}
        currency={currency}
        groupBy={groupBy}
        queryStateName={queryStateName}
        timeScopeValue={timeScopeValue}
      />
    ),
    isOptimizationsTab: queryFromRoute.optimizationsTab !== undefined,
    optimizationsComponent:
      isRosAvailable && groupBy === 'project' && groupByValue !== '*' ? <OcpOptimizations /> : undefined,
    providers: filterProviders(providers, ProviderType.ocp),
    providersFetchStatus,
    providerType: ProviderType.ocp,
    query,
    queryState,
    queryStateName,
    report,
    reportError,
    reportFetchStatus,
    reportType,
    reportPathsType,
    reportQueryString,
    showCostDistribution: groupBy === 'project',
    tagPathsType: TagPathsType.ocp,
    timeScopeValue,
    title,
    virtualizationComponent: (
      <Virtualization costDistribution={costDistribution} currency={currency} queryStateName={queryStateName} />
    ),
  };
});

const mapDispatchToProps: OcpBreakdownDispatchProps = {
  closeOptimizationsDrawer: uiActions.closeOptimizationsDrawer,
  fetchReport: reportActions.fetchReport,
  fetchRos: rosActions.fetchRos,
};

type OcpBreakdownProps = BreakdownStateProps & OcpBreakdownDispatchProps;

const OcpBreakdown: React.FC<OcpBreakdownProps> = ({ fetchRos, ...props }) => {
  useEffect(() => {
    if (isOnPremEnabled && fetchRos) {
      fetchRos(RosType.openApi);
    }
  }, [fetchRos]);

  return <BreakdownBase {...props} />;
};

export default injectIntl(
  withRouter(
    connect(mapStateToProps, mapDispatchToProps)(OcpBreakdown) as unknown as React.ComponentType<OcpBreakdownOwnProps>
  )
);
