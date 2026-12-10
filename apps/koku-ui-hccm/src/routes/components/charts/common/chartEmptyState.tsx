import { Bullseye, EmptyState, EmptyStateVariant } from '@patternfly/react-core';
import messages from 'locales/messages';
import React from 'react';
import type { WrappedComponentProps } from 'react-intl';

import { styles } from './chartEmptyState.styles';

interface ChartEmptyStateProps {
  intl: WrappedComponentProps['intl'];
}

/** In-card empty state when a chart has nothing plottable to draw */
export const ChartEmptyState: React.FC<ChartEmptyStateProps> = ({ intl }) => (
  <Bullseye style={styles.container}>
    <EmptyState headingLevel="h4" titleText={intl.formatMessage(messages.noData)} variant={EmptyStateVariant.sm} />
  </Bullseye>
);
