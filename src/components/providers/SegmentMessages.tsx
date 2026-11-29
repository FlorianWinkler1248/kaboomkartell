import { getMessages } from 'next-intl/server';
import {
  SEGMENT_CLIENT_NAMESPACES,
  pickMessages,
  type ClientMessageSegment,
  type ClientMessages,
} from '@/i18n/client-messages';
import SegmentIntlProvider from './SegmentIntlProvider';

/**
 * SegmentMessages: reicht die Übersetzungen eines Bereichs an dessen
 * Client-Komponenten (Plan 5.1). Welche Teile das sind, steht in
 * src/i18n/client-messages.ts; eingehängt wird im layout.tsx des Bereichs.
 */
export default async function SegmentMessages({
  segment,
  children,
}: {
  segment: ClientMessageSegment;
  children: React.ReactNode;
}) {
  const messages = (await getMessages()) as ClientMessages;
  return (
    <SegmentIntlProvider messages={pickMessages(messages, SEGMENT_CLIENT_NAMESPACES[segment])}>
      {children}
    </SegmentIntlProvider>
  );
}
