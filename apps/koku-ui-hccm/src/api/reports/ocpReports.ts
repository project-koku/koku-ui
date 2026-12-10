import { axiosInstance } from 'api';

import type { Report, ReportData, ReportItem, ReportItemValue, ReportMeta, ReportValue } from './report';
import { ReportType } from './report';

export interface OcpReportItem extends ReportItem {
  capacity?: ReportValue;
  cluster?: string;
  clusters?: string[];
  compute?: ReportValue;
  gpu_name?: string;
  gpu_model?: string;
  gpu_vendor?: string;
  limit?: ReportValue;
  memory?: ReportValue;
  mig_id?: string;
  mig_profile?: string;
  node?: string;
  persistent_volume_claim?: string;
  project?: string;
  request?: ReportValue;
  storage_class?: string;
  usage?: ReportValue;
  vm_name?: string;
}

export interface GroupByClusterData extends Omit<OcpReportData, 'clusters'> {
  service: string;
}

export type GroupByGpuData = Omit<OcpReportData, 'gpu_names'>;

export interface GroupByNodeData extends Omit<OcpReportData, 'nodes'> {
  region: string;
}

export interface GroupByProjectData extends Omit<OcpReportData, 'projects'> {
  account: string;
}

export type GroupByPvcData = Omit<OcpReportData, 'persistentvolumeclaims'>;

export type GroupByVmNameData = Omit<OcpReportData, 'vm_name'>;

export interface OcpReportData extends ReportData {
  cluster_alias?: string;
  clusters?: GroupByClusterData[];
  gpu_names?: GroupByGpuData[];
  nodes?: GroupByNodeData[];
  persistentvolumeclaims?: GroupByPvcData[];
  projects?: GroupByProjectData[];
  vm_names?: GroupByVmNameData[];
}

export interface OcpReportMeta extends ReportMeta {
  total?: {
    capacity?: ReportValue;
    cost?: ReportItemValue;
    infrastructure?: ReportItemValue;
    limit?: ReportValue;
    request?: ReportValue;
    supplementary?: ReportItemValue;
    total_score?: {
      usage_efficiency_percent?: number;
      wasted_cost?: ReportValue;
    };
    usage?: ReportValue;
  };
}

export interface OcpReport extends Report {
  meta: OcpReportMeta;
  data: OcpReportData[];
}

// A node of the cost breakdown tree (`view=tree`): a price list rate's cost, or the sum of the rates below it.
export interface CostBreakdownNode {
  breakdown_category?: string;
  children?: CostBreakdownNode[];
  cost_model_rate_type?: string;
  cost_value?: number;
  custom_name?: string;
  depth?: number;
  distributed_cost?: number;
  metric_type?: string;
  parent_path?: string;
  path: string;
  top_category?: string;
}

export interface CostBreakdownData extends ReportData {
  tree?: CostBreakdownNode;
}

export interface CostBreakdownReport extends Omit<Report, 'data'> {
  data: CostBreakdownData[];
}

export const ReportTypePaths: Partial<Record<ReportType, string>> = {
  [ReportType.cost]: 'reports/openshift/costs/',
  [ReportType.costBreakdown]: 'breakdown/openshift/cost/',
  [ReportType.cpu]: 'reports/openshift/compute/',
  [ReportType.gpu]: 'reports/openshift/gpu/',
  [ReportType.memory]: 'reports/openshift/memory/',
  [ReportType.mig]: 'reports/openshift/gpu/mig_profiles/',
  [ReportType.network]: 'reports/openshift/network/',
  [ReportType.volume]: 'reports/openshift/volumes/',
  [ReportType.virtualization]: 'reports/openshift/resources/virtual-machines/',
};

export function runReport(reportType: ReportType, query: string) {
  const path = ReportTypePaths[reportType];
  return axiosInstance.get<OcpReport>(`${path}?${query}`);
}
