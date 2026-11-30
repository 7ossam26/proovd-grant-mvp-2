/**
 * The Admin's phone box (2026-11-30, the owner: "make it so the admin can't put in a number that is wrong also give
 * the admin the option to leave it blank when setting up").
 */
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { CreateFounderDialog } from './CreateFounderDialog.js';
import { formatUsPhone, usPhoneDigits } from './FounderPhoneInput.js';

describe('a Founder phone number, as the Admin types it', () => {
  it('takes only what a US or Canada number can be', () => {
    expect(usPhoneDigits('+1 (212) 555-0148')).toBe('2125550148');
    expect(usPhoneDigits('1 212 555 0148')).toBe('2125550148');
    expect(usPhoneDigits('212555')).toBe('212555');
    // Extra digits, another country, and an area code or exchange starting 0 or 1.
    expect(usPhoneDigits('+1 (325) 460-415222')).toBeNull();
    expect(usPhoneDigits('+44 20 7946 0958')).toBeNull();
    expect(usPhoneDigits('012')).toBeNull();
    expect(usPhoneDigits('2121')).toBeNull();
    expect(formatUsPhone('212')).toBe('+1 (212');
    expect(formatUsPhone('2125550148')).toBe('+1 (212) 555-0148');
  });

  it('shapes the number, refuses one with extra digits, and stops a part-written one', async () => {
    const onSubmit = vi.fn(async () => {});
    render(<CreateFounderDialog onSubmit={onSubmit} onClose={() => {}} onRefuse={() => {}} />);
    const phone = screen.getByLabelText('Phone');
    expect(screen.getByText(/^Optional\./)).toBeInTheDocument();

    fireEvent.change(phone, { target: { value: '2125550148' } });
    expect(phone).toHaveValue('+1 (212) 555-0148');
    // One digit more is not taken, and the line under the box says why.
    fireEvent.change(phone, { target: { value: '+1 (212) 555-01489' } });
    expect(phone).toHaveValue('+1 (212) 555-0148');
    expect(screen.getByRole('alert')).toHaveTextContent('10 digits after +1');

    fireEvent.change(phone, { target: { value: '+1 (212) 55' } });
    fireEvent.change(screen.getByLabelText('Founder name'), { target: { value: 'Maya Hassan' } });
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'maya@example.com' } });
    fireEvent.change(screen.getByLabelText('Business'), { target: { value: 'Maya Labs' } });
    fireEvent.submit(phone.closest('form')!);
    expect(onSubmit).not.toHaveBeenCalled();
    expect(screen.getByRole('alert')).toHaveTextContent('Enter all 10 digits, or leave the phone number empty.');

    // Finished, it goes in as +1 and the ten digits.
    fireEvent.change(phone, { target: { value: '+1 (212) 555-0148' } });
    fireEvent.submit(phone.closest('form')!);
    expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ phone: '+12125550148' }));
  });
});
