import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PlansGuide } from './PlansGuide.js';
vi.mock('./SupportBookshelf.js',()=>({SingleSupportBook:()=> <aside aria-label="Plans bookshelf"/>}));
vi.mock('./SupportBookReader.js',()=>({SupportBookReader:({onClose}:{onClose:()=>void})=> <button onClick={onClose}>Close reader</button>}));
afterEach(()=>{cleanup();vi.useRealTimers();});
describe('plans guide recommendation',()=>{
 it('waits eight seconds, animates out, then reveals the shelf',()=>{
  vi.useFakeTimers();
  render(<PlansGuide campaignId="test"/>);
  act(()=>vi.advanceTimersByTime(7999));
  expect(screen.getByRole('dialog')).toHaveAttribute('data-closing','false');
  expect(screen.queryByRole('complementary')).not.toBeInTheDocument();
  act(()=>vi.advanceTimersByTime(1));
  expect(screen.getByRole('dialog')).toHaveAttribute('data-closing','true');
  act(()=>vi.advanceTimersByTime(350));
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  expect(screen.getByRole('complementary',{name:'Plans bookshelf'})).toBeInTheDocument();
 });
 it('allows early dismissal with the close control',()=>{
  vi.useFakeTimers();
  render(<PlansGuide campaignId="test"/>);
  fireEvent.click(screen.getByRole('button',{name:'Close guide recommendation'}));
  act(()=>vi.advanceTimersByTime(350));
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  expect(screen.getByRole('complementary')).toBeInTheDocument();
 });
 it('keeps the reader open beyond the recommendation timer',()=>{
  vi.useFakeTimers();
  render(<PlansGuide campaignId="test"/>);
  fireEvent.click(screen.getByRole('button',{name:'Read Features that sell more'}));
  act(()=>vi.advanceTimersByTime(9000));
  expect(screen.getByRole('button',{name:'Close reader'})).toBeInTheDocument();
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
 });
});
