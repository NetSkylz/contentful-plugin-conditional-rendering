import { useEffect, useState } from 'react';
import { PageAppSDK } from '@contentful/app-sdk';
import { Button, Flex, Heading, Spinner } from '@contentful/f36-components';
import { useSDK } from '@contentful/react-apps-toolkit';
import { t } from '../i18n';

/**
 * Page ouverte depuis le menu « Apps » : renvoie vers l'écran de configuration des règles.
 * Le bouton n'apparaît que si la redirection n'a pas eu lieu (ex. retour arrière, droits insuffisants).
 */
const Page = () => {
  const sdk = useSDK<PageAppSDK>();
  const [showButton, setShowButton] = useState(false);

  useEffect(() => {
    sdk.navigator.openAppConfig().catch(() => setShowButton(true));
    const timer = setTimeout(() => setShowButton(true), 2000);
    return () => clearTimeout(timer);
  }, [sdk]);

  return (
    <Flex flexDirection="column" alignItems="center" marginTop="spacing2Xl" gap="spacingM">
      {showButton ? (
        <>
          <Heading marginBottom="none">{t('config.title')}</Heading>
          <Button variant="primary" onClick={() => sdk.navigator.openAppConfig()}>
            {t('page.openConfig')}
          </Button>
        </>
      ) : (
        <Spinner />
      )}
    </Flex>
  );
};

export default Page;
