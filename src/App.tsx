import React from 'react';
import { AppShell } from './components/layout/AppShell';
import { FpaProvider, useFpa } from './context/FpaContext';
import { BudgetingWorkspace } from './workspaces/BudgetingWorkspace';
import { DashboardWorkspace } from './workspaces/DashboardWorkspace';
import { DataManagerWorkspace } from './workspaces/DataManagerWorkspace';
import { ForecastingWorkspace } from './workspaces/ForecastingWorkspace';
import { ProjectsWorkspace } from './workspaces/ProjectsWorkspace';
import { ReportsWorkspace } from './workspaces/ReportsWorkspace';
import { ScenariosWorkspace } from './workspaces/ScenariosWorkspace';
import { SettingsWorkspace } from './workspaces/SettingsWorkspace';
import { VarianceWorkspace } from './workspaces/VarianceWorkspace';

const WorkspaceRouter: React.FC = () => {
  const { activeWorkspace } = useFpa();

  switch (activeWorkspace) {
    case 'dashboard':
      return <DashboardWorkspace />;
    case 'forecasting':
      return <ForecastingWorkspace />;
    case 'budgeting':
      return <BudgetingWorkspace />;
    case 'scenarios':
      return <ScenariosWorkspace />;
    case 'variance':
      return <VarianceWorkspace />;
    case 'reports':
      return <ReportsWorkspace />;
    case 'data_manager':
      return <DataManagerWorkspace />;
    case 'projects':
      return <ProjectsWorkspace />;
    case 'settings':
      return <SettingsWorkspace />;
    default:
      return <DashboardWorkspace />;
  }
};

export function App() {
  return (
    <FpaProvider>
      <AppShell>
        <WorkspaceRouter />
      </AppShell>
    </FpaProvider>
  );
}

export default App;
