import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { Text } from '../../components/Text';
import { t } from '@nodii/i18n';
import { saveErrorReporting, useErrorReporting } from '../../../lib/error-reporting';
import { metrics as m, useTheme } from '../../../lib/theme';
import { useToast } from '../../components/Toast';
import { ProfileSwitch } from '../social/ProfilePrivacy';
import { settingsStyles as s } from './styles';

/** 오류 보고를 이 기기에서 바로 켜고 끈다. */
export function ErrorReportingSwitch() {
  const { colors } = useTheme();
  const toast = useToast();
  const enabled = useErrorReporting((state) => state.enabled);
  const [saving, setSaving] = useState(false);
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityLabel={t('settings.errorReports')}
      accessibilityState={{ checked: enabled, disabled: saving }}
      disabled={saving}
      onPress={() => {
        setSaving(true);
        void saveErrorReporting(!enabled)
          .catch(() => toast(() => t('settings.errorReports.saveFailed')))
          .finally(() => setSaving(false));
      }}
      style={({ pressed }) => [
        s.row,
        s.horizontal,
        { borderBottomColor: colors.line, opacity: pressed ? m.pressedOpacity : 1 },
      ]}
    >
      <View style={{ flex: 1 }}>
        <Text style={[s.body, { color: colors.ink }]}>{t('settings.errorReports')}</Text>
        <Text style={[s.supporting, { color: colors.muted }]}>
          {t('settings.errorReports.help')}
        </Text>
      </View>
      <ProfileSwitch checked={enabled} />
    </Pressable>
  );
}
