'use client';

/**
 * SegmentIntlProvider: legt die Übersetzungen eines Bereichs zu den globalen.
 *
 * Ein verschachtelter NextIntlClientProvider ersetzt die Messages des äußeren,
 * statt sie zu ergänzen. Damit die globalen Teile (Root-Layout) nicht ein
 * zweites Mal in der Seiten-Nutzlast stehen, kommen vom Server nur die Teile
 * des Bereichs; zusammengeführt wird hier im Browser.
 */

import { useMemo } from 'react';
import { NextIntlClientProvider, useLocale, useMessages } from 'next-intl';
import { mergeMessages, type ClientMessages } from '@/i18n/client-messages';

export default function SegmentIntlProvider({
  messages,
  children,
}: {
  messages: ClientMessages;
  children: React.ReactNode;
}) {
  const locale = useLocale();
  const parent = useMessages() as ClientMessages;
  const merged = useMemo(() => mergeMessages(parent, messages), [parent, messages]);
  return (
    <NextIntlClientProvider locale={locale} messages={merged}>
      {children}
    </NextIntlClientProvider>
  );
}
