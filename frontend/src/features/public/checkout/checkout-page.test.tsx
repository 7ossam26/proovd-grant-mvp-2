/**
 * The checkout as a page of its own (2026-11-20): what is round the steps.
 *
 * The owner: "the checkout form should not be a drawer and this shouldn't look
 * like proovd", "the checkout should have its full page". So this proves the
 * page and not the steps (`checkout.test.tsx` has those):
 *
 *  - it is a named dialog that fills the window, with the Founder's own mark,
 *    a way back, three parts of progress, and none of the drawer's or
 *    Proovd's look;
 *  - it wears the campaign page's brand, and the template's defaults with none;
 *  - opening it adds an entry to the browser's history, so Back returns to the
 *    campaign page, as its own way back and Escape do;
 *  - leaving it loses nothing typed;
 *  - a page with two buttons opens one checkout, the one pressed.
 */

import { useRef } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { buildCheckoutForm } from '@proovd/shared';
import { TEMPLATE_BRAND, type PageBrand } from '../../../surfaces/campaign-page/pageBrand.js';
import { CheckoutPage, CheckoutPageButton, useCheckoutEntry } from './CheckoutPage.js';
import type { CheckoutDraft } from './CheckoutSteps.js';

afterEach(() => vi.unstubAllGlobals());

const FORM = buildCheckoutForm({ model: 'product', product: 'Lumen', company: 'Lumen Labs', founder: 'Dana', settings: null });
const fetchFormFn = async () => ({ ok: true as const, form: FORM });
const REWARD = { sku: 'TEAM', title: 'Team plan', priceCents: 9_000n, delivery: 'March 2027' };

const VIOLET: PageBrand = {
  vars: { '--brand-solid': '#9147FF', '--brand-surface': '#FFFFFF', '--brand-ink': '#1B1230', '--brand-font': '"DM Sans", Arial, sans-serif' },
  mode: 'light',
  gradient: false,
};

/** A campaign page with one Preorder button, as the two real hosts hold the checkout. */
function Host({ page }: { page: Partial<Parameters<typeof CheckoutPage>[0]> }) {
  const checkout = useCheckoutEntry();
  const draft = useRef<CheckoutDraft>({});
  return (
    <div>
      <button type="button" onClick={() => checkout.open('TEAM')}>
        Preorder
      </button>
      {checkout.at === 'TEAM' ? (
        <CheckoutPage
          campaignId="c1"
          reward={REWARD}
          model="product"
          product="Lumen"
          fetchFormFn={fetchFormFn}
          draft={draft.current}
          onClose={checkout.close}
          {...(page as object)}
        />
      ) : null}
    </div>
  );
}

function open(page: Partial<Parameters<typeof CheckoutPage>[0]> = {}) {
  const router = createMemoryRouter([{ path: '/campaign/:id', element: <Host page={page} /> }], { initialEntries: ['/campaign/c1?ref=x'] });
  render(<RouterProvider router={router} />);
  return router;
}

const checkoutPage = () => screen.findByRole('dialog', { name: 'Pre-order Team plan' });

describe('the checkout is a page of its own', () => {
  it('fills the window as a named dialog with the Founder’s mark, a way back and three parts of progress, and nothing of the drawer', async () => {
    const user = userEvent.setup();
    open({ logo: { src: '/files/logo.png', alt: 'Lumen logo' }, brand: VIOLET });
    expect(screen.queryByRole('dialog')).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Preorder' }));

    const page = await checkoutPage();
    expect(page).toHaveClass('co-page');
    expect(page).toHaveAttribute('aria-modal', 'true');
    // Not the drawer, and none of Proovd's own parts: no dark panel, no Proovd button, field or switch.
    expect(document.querySelector('.drawer, .mode-drawer, .scrim')).toBeNull();
    expect(page.querySelector('.btn, .input, .option, .toggle, .field')).toBeNull();
    expect(within(page).queryByAltText('Proovd')).toBeNull();

    // The Founder's own logo at the top, and the quiet way back.
    expect(within(page).getByAltText('Lumen logo')).toHaveAttribute('src', '/files/logo.png');
    expect(within(page).getByRole('button', { name: 'Back to Lumen' })).toBeInTheDocument();
    // Three parts, the first done.
    const parts = [...page.querySelectorAll('.co-progress > span')].map((part) => part.getAttribute('data-done'));
    expect(parts).toEqual(['true', 'false', 'false']);
    // The steps are in it, from the owner's line.
    expect(await within(page).findByText('Help Dana out with building Lumen Labs the way you want it')).toBeInTheDocument();
    expect(within(page).getByText('Step 1 of 3')).toBeInTheDocument();
    // Proovd is named once, plainly, at the foot.
    expect(page.querySelector('.co-foot')).toHaveTextContent('Pre-orders on this page are run by Proovd. Card details are handled by Stripe.');
    // Focus is in the page, on its column and not on the way out of it.
    expect(page.querySelector('.co-main')).toHaveFocus();
  });

  it('wears the campaign page’s brand as the page’s own properties, and the template’s defaults with none', async () => {
    const user = userEvent.setup();
    const gradient: PageBrand = { ...VIOLET, vars: { ...VIOLET.vars, '--brand-solid-gradient': 'linear-gradient(120deg, #FF7A18, #AF002D)' }, mode: 'dark', gradient: true };
    open({ brand: gradient });
    await user.click(screen.getByRole('button', { name: 'Preorder' }));
    const page = await checkoutPage();
    expect(page.style.getPropertyValue('--brand-solid')).toBe('#9147FF');
    expect(page.style.getPropertyValue('--brand-ink')).toBe('#1B1230');
    expect(page.style.getPropertyValue('--brand-font')).toBe('"DM Sans", Arial, sans-serif');
    expect(page.style.getPropertyValue('--brand-solid-gradient')).toBe('linear-gradient(120deg, #FF7A18, #AF002D)');
    expect(page).toHaveAttribute('data-brand-mode', 'dark');
    expect(page).toHaveAttribute('data-brand-gradient', 'true');
  });

  it('with no brand and no logo picture, is near-black on white with the product’s name as its text logo', async () => {
    const user = userEvent.setup();
    open();
    await user.click(screen.getByRole('button', { name: 'Preorder' }));
    const page = await checkoutPage();
    expect(page.style.getPropertyValue('--brand-ink')).toBe(TEMPLATE_BRAND.vars['--brand-ink']);
    expect(page.style.getPropertyValue('--brand-surface')).toBe('#ffffff');
    expect(page).toHaveAttribute('data-brand-mode', 'light');
    expect(page).not.toHaveAttribute('data-brand-gradient');
    expect(page.querySelector('img')).toBeNull();
    expect(page.querySelector('.co-logo--text')).toHaveTextContent('Lumen');
  });

  it('moves its progress on with the steps', async () => {
    const user = userEvent.setup();
    open();
    await user.click(screen.getByRole('button', { name: 'Preorder' }));
    const page = await checkoutPage();
    await user.type(await within(page).findByLabelText('Name'), 'Sam Okafor');
    await user.type(within(page).getByLabelText('Email'), 'sam@example.com');
    await user.type(within(page).getByLabelText('Billing postal code'), '10001');
    await user.click(within(page).getByRole('button', { name: 'Continue' }));
    expect(within(page).getByText('Step 2 of 3')).toBeInTheDocument();
    expect([...page.querySelectorAll('.co-progress > span')].map((part) => part.getAttribute('data-done'))).toEqual(['true', 'true', 'false']);
  });
});

describe('it behaves as a page does', () => {
  it('adds an entry to the browser’s history when it opens, so Back returns to the campaign page', async () => {
    const user = userEvent.setup();
    const router = open();
    await user.click(screen.getByRole('button', { name: 'Preorder' }));
    await checkoutPage();
    // A new entry, on the address the page already had.
    expect(router.state.historyAction).toBe('PUSH');
    expect(router.state.location.pathname + router.state.location.search).toBe('/campaign/c1?ref=x');
    expect(router.state.location.state).toEqual({ proovdCheckout: 'TEAM' });

    // The browser's Back button.
    await act(async () => {
      await router.navigate(-1);
    });
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(router.state.location.state).toBeNull();
    // And Forward comes back to it.
    await act(async () => {
      await router.navigate(1);
    });
    expect(await checkoutPage()).toBeInTheDocument();
  });

  it('goes back to the campaign page from its own way back and from Escape, at once, and keeps what was typed', async () => {
    const user = userEvent.setup();
    const router = open();
    await user.click(screen.getByRole('button', { name: 'Preorder' }));
    let page = await checkoutPage();
    await user.type(await within(page).findByLabelText('Name'), 'Sam Okafor');

    await user.click(within(page).getByRole('button', { name: 'Back to Lumen' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(router.state.location.state).toBeNull();

    // Preorder again: nothing was asked on the way out, and nothing was lost.
    await user.click(screen.getByRole('button', { name: 'Preorder' }));
    page = await checkoutPage();
    expect(await within(page).findByLabelText('Name')).toHaveValue('Sam Okafor');

    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(screen.queryByText(/discard|lose/i)).toBeNull();
  });

  it('opens one checkout a press: a second press while it is open adds no second entry', async () => {
    function Twice() {
      const checkout = useCheckoutEntry();
      return (
        <button type="button" onClick={() => { checkout.open('TEAM'); checkout.open('TEAM'); }}>
          Preorder {checkout.at ?? 'nothing'}
        </button>
      );
    }
    const router = createMemoryRouter([{ path: '/', element: <Twice /> }]);
    render(<RouterProvider router={router} />);
    const user = userEvent.setup();
    await user.click(screen.getByRole('button'));
    await screen.findByRole('button', { name: 'Preorder TEAM' });
    await user.click(screen.getByRole('button'));
    await act(async () => {
      await router.navigate(-1);
    });
    // One step back is all the way back.
    expect(await screen.findByRole('button', { name: 'Preorder nothing' })).toBeInTheDocument();
  });
});

describe('a Founder’s preview says so in its name', () => {
  it('is named a preview for whoever cannot see the page', async () => {
    function PreviewHost() {
      const checkout = useCheckoutEntry();
      return (
        <div>
          <button type="button" onClick={() => checkout.open('TEAM')}>Preorder</button>
          {checkout.at ? <CheckoutPage preview campaignId="c1" reward={REWARD} product="Lumen" fetchFormFn={fetchFormFn} onClose={checkout.close} /> : null}
        </div>
      );
    }
    const router = createMemoryRouter([{ path: '/', element: <PreviewHost /> }]);
    render(<RouterProvider router={router} />);
    await userEvent.setup().click(screen.getByRole('button', { name: 'Preorder' }));
    const page = await screen.findByRole('dialog', { name: 'Preview: pre-order Team plan' });
    expect(await within(page).findByText('Preview · Step 1 of 3')).toBeInTheDocument();
  });
});

describe('a page that draws its own buttons', () => {
  it('opens the checkout for the button pressed, and only that one', async () => {
    const user = userEvent.setup();
    const router = createMemoryRouter([
      {
        path: '/',
        element: (
          <div>
            {(['Reserve Team plan', 'Reserve'] as const).map((label) => (
              <CheckoutPageButton
                key={label}
                campaignId="c1"
                reward={REWARD}
                model="product"
                product="Lumen"
                fetchFormFn={fetchFormFn}
                trigger={(press) => (
                  <button type="button" onClick={press}>
                    {label}
                  </button>
                )}
              />
            ))}
          </div>
        ),
      },
    ]);
    render(<RouterProvider router={router} />);
    await user.click(screen.getByRole('button', { name: 'Reserve' }));
    expect(await screen.findAllByRole('dialog')).toHaveLength(1);
    const page = await checkoutPage();
    // No framed page to take a brand from: the template's own.
    expect(page.style.getPropertyValue('--brand-solid')).toBe(TEMPLATE_BRAND.vars['--brand-solid']);
    await user.click(within(page).getByRole('button', { name: 'Back to Lumen' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });
});
