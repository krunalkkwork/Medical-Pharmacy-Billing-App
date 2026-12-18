import { StoreProvider } from './services/store';
import { ToastProvider } from './components/ui/Toast';
import { AppShell } from './layouts/AppShell';
import { useHashRoute } from './hooks/useHashRoute';
import { useTheme } from './hooks/useTheme';
import Dashboard from './modules/dashboard/Dashboard';
import Billing from './modules/billing/Billing';
import Inventory from './modules/inventory/Inventory';
import Patients from './modules/patients/Patients';
import Expiry from './modules/expiry/Expiry';
import Reports from './modules/reports/Reports';
import Suppliers from './modules/suppliers/Suppliers';
import Settings from './modules/settings/Settings';

const PAGES = { dashboard: Dashboard, billing: Billing, inventory: Inventory, patients: Patients, expiry: Expiry, reports: Reports, suppliers: Suppliers, settings: Settings };

export default function App() {
  const [route, go] = useHashRoute();
  const theme = useTheme();
  const Page = PAGES[route.page] || Dashboard;
  return (
    <StoreProvider>
      <ToastProvider>
        <AppShell route={route} go={go} theme={theme}>
          <Page route={route} go={go} key={route.page} />
        </AppShell>
      </ToastProvider>
    </StoreProvider>
  );
}
