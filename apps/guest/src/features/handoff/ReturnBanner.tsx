import { Button, StatusBanner } from '@resort3d/ui';
import { useI18n } from '../../app/i18n';

/** C2 ReturnBanner: the guest came back from the resort's checkout; the state was restored from the URL. */
export function ReturnBanner(props: { refreshing: boolean; onRefresh: () => void; onDismiss: () => void }) {
  const { t } = useI18n();
  return (
    <StatusBanner
      tone="info"
      text={`**${t('return.title')}.** ${t('return.text')}`}
      testId="return-banner"
      dismissLabel={t('return.dismiss')}
      onDismiss={props.onDismiss}
      action={
        <Button variant="link" loading={props.refreshing} onClick={props.onRefresh}>
          {t('return.refresh')}
        </Button>
      }
    />
  );
}
