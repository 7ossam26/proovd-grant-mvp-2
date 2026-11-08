import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { DetailsPhone } from './DetailsPhone';

afterEach(cleanup);
function Harness({ initial = '', saved = () => {} }: { initial?: string; saved?: () => void }) {
  const [value, setValue] = useState(initial);
  return <><DetailsPhone value={value} onChange={setValue} onBlur={saved} /><output>{value}</output><button>Outside</button></>;
}
const digits = () => screen.getAllByRole('textbox') as HTMLInputElement[];
describe('Details phone editing', () => {
  it('advances between boxes and saves only when leaving the phone field', async () => {
    const user = userEvent.setup();
    const saved = vi.fn();
    render(<Harness saved={saved} />);
    await user.click(digits()[0]);
    await user.keyboard('2025550123');
    expect(digits().map(input => input.value).join('')).toBe('2025550123');
    expect(screen.getByRole('status').textContent).toBe('+12025550123');
    expect(saved).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button'));
    expect(saved).toHaveBeenCalledTimes(1);
  });
  it('pastes a formatted number and supports replacing and deleting digits', async () => {
    const user = userEvent.setup();
    render(<Harness />);
    fireEvent.paste(digits()[0], { clipboardData: { getData: () => '+1 (202) 555-0123' } });
    expect(digits().map(input => input.value).join('')).toBe('2025550123');
    await user.click(digits()[3]);
    await user.keyboard('8');
    expect(digits()[3].value).toBe('8');
    expect(document.activeElement).toBe(digits()[4]);
    await user.keyboard('{ArrowLeft}{Backspace}');
    expect(screen.getByRole('status').textContent).toBe('+1202550123');
  });
  it('does not hide or discard existing extra digits or international numbers', () => {
    const { unmount } = render(<Harness initial="+120202462133" />);
    expect(digits().map(input => input.value).join('')).toBe('20202462133');
    unmount();
    render(<Harness initial="+442079460123" />);
    expect(digits().map(input => input.value).join('')).toBe('442079460123');
  });
});
