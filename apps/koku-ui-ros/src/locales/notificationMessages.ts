import { defineMessages } from 'react-intl';

/**
 * Localized copy for ROS/Kruize recommendation notification codes.
 * Codes and English defaults follow:
 * https://github.com/kruize/autotune/blob/master/design/NotificationCodes.md
 */
export default defineMessages({
  notification_111000: {
    defaultMessage: 'Recommendations Are Available',
    description: 'Kruize notification 111000 RECOMMENDATIONS_AVAILABLE',
    id: 'notification_111000',
  },
  notification_111101: {
    defaultMessage: 'Short Term Recommendations Available',
    description: 'Kruize notification 111101 SHORT_TERM_RECOMMENDATIONS_AVAILABLE',
    id: 'notification_111101',
  },
  notification_111102: {
    defaultMessage: 'Medium Term Recommendations Available',
    description: 'Kruize notification 111102 MEDIUM_TERM_RECOMMENDATIONS_AVAILABLE',
    id: 'notification_111102',
  },
  notification_111103: {
    defaultMessage: 'Long Term Recommendations Available',
    description: 'Kruize notification 111103 LONG_TERM_RECOMMENDATIONS_AVAILABLE',
    id: 'notification_111103',
  },
  notification_112101: {
    defaultMessage: 'Cost Recommendations Available',
    description: 'Kruize notification 112101 COST_RECOMMENDATIONS_AVAILABLE',
    id: 'notification_112101',
  },
  notification_112102: {
    defaultMessage: 'Performance Recommendations Available',
    description: 'Kruize notification 112102 PERFORMANCE_RECOMMENDATION_AVAILABLE',
    id: 'notification_112102',
  },
  notification_112103: {
    defaultMessage: 'Custom Model Recommendations Available',
    description: 'Kruize notification 112103 CUSTOM_MODEL_RECOMMENDATION_AVAILABLE',
    id: 'notification_112103',
  },
  notification_112104: {
    defaultMessage: 'Runtimes Recommendations Available',
    description: 'Kruize notification 112104 RUNTIMES_RECOMMENDATION_AVAILABLE',
    id: 'notification_112104',
  },
  notification_120001: {
    defaultMessage: 'There is not enough data available to generate a recommendation.',
    description: 'Kruize notification 120001 NOT_ENOUGH_DATA',
    id: 'notification_120001',
  },
  notification_128001: {
    defaultMessage: 'Accelerator Recommendations are available',
    description: 'Kruize notification 128001 ACCELERATOR_RECOMMENDATIONS_AVAILABLE',
    id: 'notification_128001',
  },
  notification_221001: {
    defaultMessage: 'Number of pods cannot be zero',
    description: 'Kruize notification 221001 NUM_PODS_CANNOT_BE_ZERO',
    id: 'notification_221001',
  },
  notification_221002: {
    defaultMessage: 'Number of pods cannot be negative',
    description: 'Kruize notification 221002 NUM_PODS_CANNOT_BE_NEGATIVE',
    id: 'notification_221002',
  },
  notification_221003: {
    defaultMessage: 'Duration hours cannot be zero',
    description: 'Kruize notification 221003 HOURS_CANNOT_BE_ZERO',
    id: 'notification_221003',
  },
  notification_221004: {
    defaultMessage: 'Duration hours cannot be negative',
    description: 'Kruize notification 221004 HOURS_CANNOT_BE_NEGATIVE',
    id: 'notification_221004',
  },
  notification_221005: {
    defaultMessage: 'Not enough data available to determine Pod Count',
    description: 'Kruize notification 221005 NOT_ENOUGH_DATA_FOR_POD_COUNT',
    id: 'notification_221005',
  },
  notification_223001: {
    defaultMessage: 'Amount field is missing in the CPU Section',
    description: 'Kruize notification 223001 AMOUNT_MISSING_IN_CPU_SECTION',
    id: 'notification_223001',
  },
  notification_223002: {
    defaultMessage: 'Invalid Amount in CPU Section',
    description: 'Kruize notification 223002 INVALID_AMOUNT_IN_CPU_SECTION',
    id: 'notification_223002',
  },
  notification_223003: {
    defaultMessage: 'Format field is missing in CPU Section',
    description: 'Kruize notification 223003 FORMAT_MISSING_IN_CPU_SECTION',
    id: 'notification_223003',
  },
  notification_223004: {
    defaultMessage: 'Invalid Format in CPU Section',
    description: 'Kruize notification 223004 INVALID_FORMAT_IN_CPU_SECTION',
    id: 'notification_223004',
  },
  notification_224001: {
    defaultMessage: 'Amount field is missing in the Memory Section',
    description: 'Kruize notification 224001 AMOUNT_MISSING_IN_MEMORY_SECTION',
    id: 'notification_224001',
  },
  notification_224002: {
    defaultMessage: 'Invalid Amount in Memory Section',
    description: 'Kruize notification 224002 INVALID_AMOUNT_IN_MEMORY_SECTION',
    id: 'notification_224002',
  },
  notification_224003: {
    defaultMessage: 'Format field is missing in Memory Section',
    description: 'Kruize notification 224003 FORMAT_MISSING_IN_MEMORY_SECTION',
    id: 'notification_224003',
  },
  notification_224004: {
    defaultMessage: 'Invalid Format in Memory Section',
    description: 'Kruize notification 224004 INVALID_FORMAT_IN_MEMORY_SECTION',
    id: 'notification_224004',
  },
  notification_321001: {
    defaultMessage: 'Pod count is derived from CPU usage metric data',
    description: 'Kruize notification 321001 POD_COUNT_DERIVED_FROM_CPU',
    id: 'notification_321001',
  },
  notification_321002: {
    defaultMessage: 'Pod count is derived from Memory usage metric data',
    description: 'Kruize notification 321002 POD_COUNT_DERIVED_FROM_MEMORY',
    id: 'notification_321002',
  },
  notification_323001: {
    defaultMessage: 'CPU Usage is less than a millicore, No CPU Recommendations can be generated',
    description: 'Kruize notification 323001 CPU_RECORDS_ARE_IDLE',
    id: 'notification_323001',
  },
  notification_323002: {
    defaultMessage: 'CPU usage is zero, No CPU Recommendations can be generated',
    description: 'Kruize notification 323002 CPU_RECORDS_ARE_ZERO',
    id: 'notification_323002',
  },
  notification_323003: {
    defaultMessage: 'CPU metrics are not available, No CPU Recommendations can be generated',
    description: 'Kruize notification 323003 CPU_RECORDS_NOT_AVAILABLE',
    id: 'notification_323003',
  },
  notification_323004: {
    defaultMessage: 'Workload is optimised wrt CPU REQUESTS, no changes needed',
    description: 'Kruize notification 323004 CPU_REQUESTS_OPTIMISED',
    id: 'notification_323004',
  },
  notification_323005: {
    defaultMessage: 'Workload is optimised wrt CPU LIMITS, no changes needed',
    description: 'Kruize notification 323005 CPU_LIMITS_OPTIMISED',
    id: 'notification_323005',
  },
  notification_323006: {
    defaultMessage: 'Workload is under-provisioned wrt CPU REQUESTS',
    description: 'Kruize notification 323006 CPU_REQUESTS_UNDER_PROVISIONED',
    id: 'notification_323006',
  },
  notification_323007: {
    defaultMessage: 'Workload is over-provisioned wrt CPU REQUESTS',
    description: 'Kruize notification 323007 CPU_REQUESTS_OVER_PROVISIONED',
    id: 'notification_323007',
  },
  notification_323008: {
    defaultMessage: 'Workload is under-provisioned wrt CPU LIMITS',
    description: 'Kruize notification 323008 CPU_LIMITS_UNDER_PROVISIONED',
    id: 'notification_323008',
  },
  notification_323009: {
    defaultMessage: 'Workload is over-provisioned wrt CPU LIMITS',
    description: 'Kruize notification 323009 CPU_LIMITS_OVER_PROVISIONED',
    id: 'notification_323009',
  },
  notification_324001: {
    defaultMessage: 'Memory usage is zero, No Memory Recommendations can be generated',
    description: 'Kruize notification 324001 MEMORY_RECORDS_ARE_ZERO',
    id: 'notification_324001',
  },
  notification_324002: {
    defaultMessage: 'Memory metrics are not available, No Memory Recommendations can be generated',
    description: 'Kruize notification 324002 MEMORY_RECORDS_NOT_AVAILABLE',
    id: 'notification_324002',
  },
  notification_324003: {
    defaultMessage: 'Workload is optimised wrt MEMORY REQUESTS, no changes needed',
    description: 'Kruize notification 324003 MEMORY_REQUESTS_OPTIMISED',
    id: 'notification_324003',
  },
  notification_324004: {
    defaultMessage: 'Workload is optimised wrt MEMORY LIMITS, no changes needed',
    description: 'Kruize notification 324004 MEMORY_LIMITS_OPTIMISED',
    id: 'notification_324004',
  },
  notification_324005: {
    defaultMessage: 'Workload is under-provisioned wrt MEMORY REQUESTS',
    description: 'Kruize notification 324005 MEMORY_REQUESTS_UNDER_PROVISIONED',
    id: 'notification_324005',
  },
  notification_324006: {
    defaultMessage: 'Workload is over-provisioned wrt MEMORY REQUESTS',
    description: 'Kruize notification 324006 MEMORY_REQUESTS_OVER_PROVISIONED',
    id: 'notification_324006',
  },
  notification_324007: {
    defaultMessage: 'Workload is under-provisioned wrt MEMORY LIMITS',
    description: 'Kruize notification 324007 MEMORY_LIMITS_UNDER_PROVISIONED',
    id: 'notification_324007',
  },
  notification_324008: {
    defaultMessage: 'Workload is over-provisioned wrt MEMORY LIMITS',
    description: 'Kruize notification 324008 MEMORY_LIMITS_OVER_PROVISIONED',
    id: 'notification_324008',
  },
  notification_328001: {
    defaultMessage: 'Accelerator is not supported by kruize',
    description: 'Kruize notification 328001 ACCELERATOR_NOT_SUPPORTED',
    id: 'notification_328001',
  },
  notification_423001: {
    defaultMessage: 'CPU Limit Not Set',
    description: 'Kruize notification 423001 CPU_LIMIT_NOT_SET',
    id: 'notification_423001',
  },
  notification_523001: {
    defaultMessage: 'CPU Request Not Set',
    description: 'Kruize notification 523001 CPU_REQUEST_NOT_SET',
    id: 'notification_523001',
  },
  notification_524001: {
    defaultMessage: 'Memory Request Not Set',
    description: 'Kruize notification 524001 MEMORY_REQUEST_NOT_SET',
    id: 'notification_524001',
  },
  notification_524002: {
    defaultMessage: 'Memory Limit Not Set',
    description: 'Kruize notification 524002 MEMORY_LIMIT_NOT_SET',
    id: 'notification_524002',
  },
});
