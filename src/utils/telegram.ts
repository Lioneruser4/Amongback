export interface UserIdentity {
  telegramId: string;
  name: string;
  fromTelegram: boolean;
}

interface TelegramWebApp {
  initDataUnsafe?: {
    user?: {
      id?: number;
      first_name?: string;
      last_name?: string;
      username?: string;
    };
  };
  ready?: () => void;
  expand?: () => void;
  disableVerticalSwipes?: () => void;
  requestFullscreen?: () => void;
  lockOrientation?: () => void;
  setHeaderColor?: (color: string) => void;
  setBackgroundColor?: (color: string) => void;
}

function getTg(): TelegramWebApp | undefined {
  return (window as unknown as { Telegram?: { WebApp?: TelegramWebApp } }).Telegram?.WebApp;
}

export function initTelegramIdentity(): UserIdentity {
  const tg = getTg();
  try {
    tg?.ready?.();
    tg?.expand?.();
    tg?.disableVerticalSwipes?.();
    tg?.setHeaderColor?.('#110f0a');
    tg?.setBackgroundColor?.('#110f0a');
  } catch {
    // Ignore outside Telegram
  }

  const tgUser = tg?.initDataUnsafe?.user;
  if (tgUser?.id) {
    const fullName = [tgUser.first_name, tgUser.last_name].filter(Boolean).join(' ').trim();
    const display = (fullName || tgUser.username || `Oyuncu${tgUser.id}`).slice(0, 20);
    return {
      telegramId: `tg_${tgUser.id}`,
      name: display,
      fromTelegram: true,
    };
  }

  // Browser fallback with persisted ID & editable name
  let storedId = '';
  let storedName = '';
  try {
    storedId = localStorage.getItem('sk_user_id') || '';
    storedName = localStorage.getItem('sk_user_name') || '';
  } catch {
    // ignore storage errors
  }

  if (!storedId) {
    storedId = `web_${Math.floor(100000 + Math.random() * 899999)}`;
    try {
      localStorage.setItem('sk_user_id', storedId);
    } catch {
      // ignore
    }
  }
  if (!storedName) {
    storedName = `Misafir_${storedId.slice(-4)}`;
  }

  return {
    telegramId: storedId,
    name: storedName,
    fromTelegram: false,
  };
}

export function saveUserName(name: string) {
  try {
    localStorage.setItem('sk_user_name', name.trim().slice(0, 20));
  } catch {
    // ignore
  }
}

export async function enterLandscapeFullscreen() {
  const tg = getTg();
  try {
    tg?.expand?.();
    tg?.requestFullscreen?.();
  } catch {
    // ignore
  }

  const el = document.documentElement as HTMLElement & {
    webkitRequestFullscreen?: () => Promise<void>;
  };
  try {
    if (!document.fullscreenElement) {
      if (el.requestFullscreen) await el.requestFullscreen();
      else if (el.webkitRequestFullscreen) await el.webkitRequestFullscreen();
    }
  } catch {
    // ignore inside sandboxed iframe
  }

  try {
    const orientation = screen.orientation as ScreenOrientation & {
      lock?: (type: string) => Promise<void>;
    };
    await orientation?.lock?.('landscape');
  } catch {
    // iOS Safari / desktop browsers may reject orientation lock
  }
}
