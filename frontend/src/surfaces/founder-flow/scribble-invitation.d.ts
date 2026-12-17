import type { ReactElement, ReactNode } from 'react';
export interface ScribbleInvitationProps {
  pilot?: boolean;
  busy?: boolean;
  error?: string;
  recipientName: string;
  productName: string;
  onAccept: () => void;
  renderHelp: (className: string, tabIndex: number) => ReactNode;
}
export function ScribbleInvitation(props: ScribbleInvitationProps): ReactElement;
