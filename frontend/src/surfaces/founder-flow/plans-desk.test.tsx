import { vi } from 'vitest';
import { PlansDesk } from './PlansDesk.js';
import { describePlansPage } from './plansPageScenarios.js';

vi.mock('./FlowPage.js', () => ({ HelpDrawer: ({ trigger }: { trigger: React.ReactNode }) => trigger, flowDirection: () => 1 }));

describePlansPage('the desktop plans page', PlansDesk);
