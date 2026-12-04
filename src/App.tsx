import { lazy, Suspense, useMemo } from 'react';
import { locations } from '@contentful/app-sdk';
import { useSDK } from '@contentful/react-apps-toolkit';
import ConfigScreen from './locations/ConfigScreen';

// L'éditeur d'entrée embarque tous les éditeurs de champs Contentful : chargé à la demande.
const EntryEditor = lazy(() => import('./locations/EntryEditor'));

const ComponentLocationSettings = {
  [locations.LOCATION_APP_CONFIG]: ConfigScreen,
  [locations.LOCATION_ENTRY_EDITOR]: EntryEditor,
};

const App = () => {
  const sdk = useSDK();

  const Component = useMemo(() => {
    for (const [location, component] of Object.entries(ComponentLocationSettings)) {
      if (sdk.location.is(location)) {
        return component;
      }
    }
  }, [sdk.location]);

  return Component ? (
    <Suspense fallback={null}>
      <Component />
    </Suspense>
  ) : null;
};

export default App;
