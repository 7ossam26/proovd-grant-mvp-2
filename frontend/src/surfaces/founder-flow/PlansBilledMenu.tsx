/**
 * The desktop plans editor's Billed box, as a Proovd dropdown (2026-11-30).
 *
 * The owner, of the browser's grey list under it: "make this look like the proovd dropdowns". So it opens the
 * dashboard's own menu (the chart filters, `FounderHomeFilter`): a light panel ringed in mint, the choices in the
 * page's green, the one under the pointer turning mint, and a tick by the one chosen. It unfolds down out of the box
 * as the dashboard's do. Radix gives it a menu's keys (arrows, Enter, Esc, typing a letter).
 *
 * Phones keep their own picker (`PlansPocket`): a phone's wheel is the better way to choose there.
 */

import { useLayoutEffect, useRef, useState } from 'react';
import { DropdownMenu } from 'radix-ui';
import { animateMenuOpen } from '../../components/anim.js';

export const BILLING_CHOICES = [
  { value: 'month', label: 'Every month' },
  { value: 'year', label: 'Every year' },
  // Both: the prices are monthly, and yearly is twelve times them (2026-11-30).
  { value: 'both', label: 'Monthly & yearly' },
] as const;

export function PlansBilledMenu({ value, onChoose, choices = BILLING_CHOICES }: { choices?: readonly {value:string;label:string}[]; value: string; onChoose: (value: string) => void }) {
  const [open, setOpen] = useState(false);
  const panel = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => { if (open && panel.current) animateMenuOpen(panel.current); }, [open]);
  const shown = choices.find((choice) => choice.value === value)?.label ?? (choices === BILLING_CHOICES ? BILLING_CHOICES[0].label : "Choose billing");
  return (
    <DropdownMenu.Root open={open} onOpenChange={setOpen} modal={false}>
      <DropdownMenu.Trigger asChild>
        <button type="button" className="plans-desk__box plans-desk__often" aria-label="How often it’s billed">
          <span>{shown}</span>
          <svg className="plans-desk__chev" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m3 5 4 4 4-4" /></svg>
        </button>
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content className={choices === BILLING_CHOICES ? "plans-desk-menu" : "plans-desk-menu pilot-billing-options"} side="bottom" align="start" sideOffset={8} collisionPadding={12} aria-label="How often it’s billed">
          <DropdownMenu.RadioGroup ref={panel} className="plans-desk-menu__panel" value={value} onValueChange={onChoose}>
            {choices.map((choice) => (
              <DropdownMenu.RadioItem key={choice.value} value={choice.value} className="plans-desk-menu__row">
                <span>{choice.label}</span>
                <DropdownMenu.ItemIndicator className="plans-desk-menu__tick">
                  <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m5 10.5 3.2 3.2L15 6.8" /></svg>
                </DropdownMenu.ItemIndicator>
              </DropdownMenu.RadioItem>
            ))}
          </DropdownMenu.RadioGroup>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}
