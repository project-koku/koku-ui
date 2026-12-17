import type { MessageDescriptor } from '@formatjs/intl';
import { Switch, Tooltip } from '@patternfly/react-core';
import type { SettingsCurrencyData } from 'api/settings';
import { SettingsType } from 'api/settings';
import type { AxiosError } from 'axios';
import messages from 'locales/messages';
import React, { useEffect, useState } from 'react';
import { useIntl } from 'react-intl';
import { useDispatch, useSelector } from 'react-redux';
import type { AnyAction } from 'redux';
import type { ThunkDispatch } from 'redux-thunk';
import type { RootState } from 'store';
import { FetchStatus } from 'store/common';
import { settingsActions, settingsSelectors } from 'store/settings';
import { getAccountCurrency, getCurrency, setCurrency } from 'utils/sessionStorage';

interface EnableRateOwnProps {
  canWrite?: boolean;
  isDisabled?: boolean;
  isDispatch?: boolean;
  onEnable?: (isEnabled) => void;
  settings?: SettingsCurrencyData;
}

export interface EnableRateMapProps {
  isEnabled?: boolean;
}

interface EnableRateStateProps {
  settingsError?: AxiosError;
  settingsFetchStatus?: FetchStatus;
}

type EnableRateProps = EnableRateOwnProps;

const isCurrencyEnableable = (settings?: SettingsCurrencyData) => {
  if (typeof settings?.is_enableable === 'boolean') {
    return settings.is_enableable;
  }
  // APIs without is_enableable: a dynamic rate, or any static rate as base, was treated as ready.
  return Boolean(settings?.static_rates?.length) || settings?.has_dynamic_rate !== false;
};

// Enable/disable switch on an exchange-rate catalog row.
const EnableRate: React.FC<EnableRateProps> = ({ canWrite, isDisabled, isDispatch = true, onEnable, settings }) => {
  const dispatch: ThunkDispatch<RootState, any, AnyAction> = useDispatch();
  const intl = useIntl();

  const [isEnabled, setEnabled] = useState(settings?.enabled);
  const [isEnabledBaseline] = useState(settings?.enabled);
  const [isFinish, setIsFinish] = useState(false);

  const { settingsError, settingsFetchStatus } = useMapToProps({ isEnabled });

  // Getters

  const getTooltip = (children: any, msg: MessageDescriptor) => {
    return (
      <Tooltip content={intl.formatMessage(msg)}>
        <span style={{ display: 'inline-block' }} tabIndex={0}>
          {children}
        </span>
      </Tooltip>
    );
  };

  const getEnableToggle = () => {
    const canDisable = Boolean(settings?.is_disableable);
    const canEnable = isCurrencyEnableable(settings);
    const isToggleDisabled = !canWrite || Boolean(isDisabled) || (isEnabled ? !canDisable : !canEnable);

    const enableToggle = (
      <Switch
        aria-label={intl.formatMessage(messages.exchangeRateEnableAriaLabel)}
        id={`currency-enable-${settings?.code ?? ''}`}
        isChecked={isEnabled}
        isDisabled={isToggleDisabled}
        onChange={(_evt, checked: boolean) => handleOnChange(checked)}
      />
    );

    if (!canWrite) {
      return getTooltip(enableToggle, messages.readOnlyPermissions);
    } else if (isEnabled && !canDisable) {
      return getTooltip(enableToggle, messages.exchangeRateDisabled);
    } else if (!isEnabled && !canEnable) {
      return getTooltip(enableToggle, messages.exchangeRateRequiresStatic);
    } else {
      return enableToggle;
    }
  };

  // Handlers

  const handleOnChange = (checked: boolean) => {
    if (settings?.code && settingsFetchStatus !== FetchStatus.inProgress) {
      if (isDispatch) {
        setIsFinish(true);
        setEnabled(checked);

        dispatch(
          settingsActions.updateCurrencySettings({
            settingsType: checked ? SettingsType.currencyEnable : SettingsType.currencyDisable,
            code: settings.code,
          })
        );
      } else {
        onEnable?.(checked);
      }
    }
  };

  // Effects

  useEffect(() => {
    setEnabled(settings?.enabled);
  }, [settings?.code, settings?.enabled]);

  useEffect(() => {
    if (isFinish && settingsFetchStatus === FetchStatus.complete) {
      setIsFinish(false);

      if (!settingsError) {
        if (!isEnabled && settings?.code === getCurrency()) {
          setCurrency(getAccountCurrency());
        }
        onEnable?.(isEnabled);
      } else {
        setEnabled(isEnabledBaseline); // Restore baseline upon failure
      }
    }
  }, [isEnabled, isFinish, onEnable, settings?.code, settingsError, settingsFetchStatus]);

  // Render

  return getEnableToggle();
};

const useMapToProps = ({ isEnabled }: EnableRateMapProps): EnableRateStateProps => {
  const settingsType = isEnabled ? SettingsType.currencyEnable : SettingsType.currencyDisable;

  const settingsError = useSelector((state: RootState) =>
    settingsSelectors.selectSettingsError(state, settingsType, undefined)
  );
  const settingsFetchStatus = useSelector((state: RootState) =>
    settingsSelectors.selectSettingsFetchStatus(state, settingsType, undefined)
  );

  return {
    settingsError,
    settingsFetchStatus,
  };
};

export { EnableRate };
