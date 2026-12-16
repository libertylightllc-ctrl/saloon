/**
 * The website (usePush.ts is the phones'). Kept apart so the website does not download and start the phone's device
 * and push libraries (speed project, 13 Dec 2026). Website notifications (16 Dec 2026): when this browser has them
 * on, it is signed up again for whoever is signed in now, in their language; and a tapped notification opens its
 * screen inside the page that is already open (public/sw.js asks; nothing typed is lost to a reload).
 */
import { useRouter, type Href } from 'expo-router';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';

import { useWorkspace } from '@/features/auth/session';
import { refresh } from '@/features/webPush/webPush';

export function usePush(businessId: string): void {
  const router = useRouter();
  const { branch } = useWorkspace();
  const { i18n } = useTranslation();
  const language = i18n.language;

  useEffect(() => {
    void refresh({ businessId, branchId: branch.id, language }).catch(() => undefined);
  }, [businessId, branch.id, language]);

  useEffect(() => {
    if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;
    const worker = navigator.serviceWorker;
    const onMessage = (event: MessageEvent) => {
      const message = event.data as { saloqo?: string; url?: unknown } | null;
      if (message?.saloqo !== 'open' || typeof message.url !== 'string' || !/^\/(?![/\\])/.test(message.url)) return;
      event.ports[0]?.postMessage('opened');
      router.push(message.url as Href);
    };
    worker.addEventListener('message', onMessage);
    worker.startMessages();
    return () => worker.removeEventListener('message', onMessage);
  }, [router]);
}
