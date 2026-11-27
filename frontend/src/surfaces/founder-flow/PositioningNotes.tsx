import { VoiceAnswerNotes, type VoiceAnswerNotesProps } from './VoiceAnswerNotes.js';
import { transcribeAudio } from '../draft/api.js';

/** Competitors and Story share the same phone editor and voice controls. */
export function PositioningNotes({ token, ...props }: Omit<VoiceAnswerNotesProps, 'label' | 'placeholder' | 'transcribe'> & { token: string }) {
  return <VoiceAnswerNotes {...props} label="Your competitors"
    placeholder="Tell us about your direct and indirect competitors…"
    transcribe={audio => transcribeAudio(token, audio)} />;
}
