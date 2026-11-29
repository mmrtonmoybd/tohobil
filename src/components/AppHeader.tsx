import type { ReactNode } from 'react';
import { IonButton, IonButtons, IonHeader, IonTitle, IonToolbar } from '@ionic/react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';

/**
 * Top app bar for every sub-page: back arrow, title, optional actions.
 * `onBack` overrides the default "go back one screen".
 */
export function AppHeader({
  title,
  back = true,
  onBack,
  actions,
}: {
  title: string;
  back?: boolean;
  onBack?: () => void;
  actions?: ReactNode;
}) {
  const navigate = useNavigate();
  const { t } = useTranslation();
  return (
    <IonHeader>
      <IonToolbar>
        {back && (
          <IonButtons slot="start">
            <IonButton fill="clear" aria-label={t('a11y.back')} onClick={onBack ?? (() => navigate(-1))}>
              <span className="material-symbols-rounded">arrow_back</span>
            </IonButton>
          </IonButtons>
        )}
        <IonTitle>{title}</IonTitle>
        {actions && <IonButtons slot="end">{actions}</IonButtons>}
      </IonToolbar>
    </IonHeader>
  );
}
