import { render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PlansEditor } from './PlansEditor.js';
import { PlansPocket } from './PlansPocket.js';
import { blank, describePlansPage } from './plansPageScenarios.js';

vi.mock('./FlowPage.js', () => ({ HelpDrawer: ({ trigger }: { trigger: React.ReactNode }) => trigger, flowDirection: () => 1 }));
vi.mock('./SupportBookReader.js', () => ({ SupportBookReader: () => null }));

// Plans on a phone: the design approved 2026-11-30 (PlansPocket), the same page as the desktop's at phone size.
describePlansPage('plans on a phone, in the flow', PlansPocket);

describe('which plans page a screen gets', () => {
  const original = window.matchMedia;
  const screenOf = (width: number) => {
    window.matchMedia = ((query: string) => {
      const max = /max-width:\s*(\d+)px/.exec(query), min = /min-width:\s*(\d+)px/.exec(query);
      const matches = (max ? width <= Number(max[1]) : true) && (min ? width >= Number(min[1]) : true) && !query.includes('pointer:coarse');
      return { matches, media: query, onchange: null, addEventListener: () => {}, removeEventListener: () => {}, addListener: () => {}, removeListener: () => {}, dispatchEvent: () => false };
    }) as unknown as typeof window.matchMedia;
  };
  const props = () => ({ campaignId: 'test', index: 0, busy: false, error: null, card: blank, plans: [blank], count: 1, onPatch: vi.fn(), onAdd: vi.fn(), onNext: vi.fn(), onMove: vi.fn(), onRemove: vi.fn(), onBack: vi.fn() });
  beforeEach(() => { window.matchMedia = original; });
  afterEach(() => { window.matchMedia = original; });

  it('gives a phone the phone page, a desktop the desktop page, and a tablet the one between', () => {
    screenOf(390);
    const phone = render(<PlansEditor flow {...props()} />);
    expect(phone.container.querySelector('.plans-pocket')).not.toBeNull();
    phone.unmount();
    screenOf(1440);
    const desk = render(<PlansEditor flow {...props()} />);
    expect(desk.container.querySelector('.plans-desk')).not.toBeNull();
    desk.unmount();
    screenOf(800);
    const tablet = render(<PlansEditor flow {...props()} />);
    expect(tablet.container.querySelector('.plans-phone')).not.toBeNull();
  });
});
