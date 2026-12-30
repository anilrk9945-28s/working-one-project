import { useEffect, useRef, useState } from 'react';
import api, { getErrorMessage } from '../services/api';

declare global {
  interface Window {
    google?: {
      accounts: {
        id: {
          initialize: (config: {
            client_id: string;
            callback: (response: { credential?: string }) => void;
            auto_select?: boolean;
          }) => void;
          renderButton: (
            parent: HTMLElement,
            options: {
              theme?: 'outline' | 'filled_blue' | 'filled_black';
              size?: 'large' | 'medium' | 'small';
              shape?: 'rectangular' | 'pill' | 'circle' | 'square';
              text?: 'signin_with' | 'signup_with' | 'continue_with' | 'signin';
              width?: number;
              logo_alignment?: 'left' | 'center';
            }
          ) => void;
        };
      };
    };
  }
}

interface AuthConfigResponse {
  google_enabled: boolean;
  google_client_id: string | null;
}

let cachedClientId: string | null | undefined = undefined;
let scriptLoadPromise: Promise<void> | null = null;

function loadGoogleScript(): Promise<void> {
  if (typeof window !== 'undefined' && window.google?.accounts?.id) {
    return Promise.resolve();
  }
  if (scriptLoadPromise) {
    return scriptLoadPromise;
  }
  scriptLoadPromise = new Promise<void>((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>(
      'script[src="https://accounts.google.com/gsi/client"]'
    );
    if (existing) {
      existing.addEventListener('load', () => resolve(), { once: true });
      existing.addEventListener('error', () => reject(new Error('Failed to load Google Sign-In')), {
        once: true,
      });
      return;
    }
    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.defer = true;
    script.onload = () => resolve();
    script.onerror = () => reject(new Error('Failed to load Google Sign-In'));
    document.head.appendChild(script);
  });
  return scriptLoadPromise;
}

async function fetchGoogleClientId(): Promise<string | null> {
  const buildTimeId = (import.meta.env.VITE_GOOGLE_CLIENT_ID || '').trim();
  if (buildTimeId) {
    cachedClientId = buildTimeId;
    return buildTimeId;
  }
  if (cachedClientId !== undefined) {
    return cachedClientId;
  }
  try {
    const res = await api.get<AuthConfigResponse>('/auth/config');
    cachedClientId = res.data.google_client_id || null;
  } catch {
    cachedClientId = null;
  }
  return cachedClientId;
}

interface GoogleSignInButtonProps {
  text?: 'signin_with' | 'signup_with' | 'continue_with';
  onCredential: (credential: string) => Promise<void>;
  onError: (message: string) => void;
  disabled?: boolean;
}

export default function GoogleSignInButton({
  text = 'continue_with',
  onCredential,
  onError,
  disabled = false,
}: GoogleSignInButtonProps) {
  const buttonRef = useRef<HTMLDivElement | null>(null);
  const onCredentialRef = useRef(onCredential);
  const onErrorRef = useRef(onError);
  onCredentialRef.current = onCredential;
  onErrorRef.current = onError;

  const [clientId, setClientId] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const [checking, setChecking] = useState(true);

  useEffect(() => {
    let active = true;
    fetchGoogleClientId()
      .then(async (id) => {
        if (!active) return;
        setClientId(id);
        setChecking(false);
        if (!id) return;
        await loadGoogleScript();
        if (!active || !window.google?.accounts?.id || !buttonRef.current) return;
        window.google.accounts.id.initialize({
          client_id: id,
          callback: async (response) => {
            if (!response?.credential) {
              onErrorRef.current('Google did not return a sign-in token. Please try again.');
              return;
            }
            try {
              await onCredentialRef.current(response.credential);
            } catch (err) {
              onErrorRef.current(getErrorMessage(err, 'Google sign-in failed'));
            }
          },
        });
        buttonRef.current.innerHTML = '';
        const targetWidth = Math.min(Math.max(buttonRef.current.parentElement?.clientWidth || 320, 240), 400);
        window.google.accounts.id.renderButton(buttonRef.current, {
          theme: 'filled_black',
          size: 'large',
          shape: 'pill',
          text,
          width: targetWidth,
          logo_alignment: 'left',
        });
        setReady(true);
      })
      .catch(() => {
        if (!active) return;
        setChecking(false);
        setReady(false);
      });
    return () => {
      active = false;
    };
  }, [text]);

  const handleFallbackClick = () => {
    if (!clientId) {
      onError(
        'Google Sign-In is not configured yet. Add GOOGLE_CLIENT_ID in Vercel Settings -> Environment Variables and redeploy.'
      );
      return;
    }
    onError('Google Sign-In could not load. Please disable script blockers or use email login.');
  };

  return (
    <div className="w-full space-y-2">
      <div className="relative flex items-center py-1">
        <div className="flex-grow border-t border-white/10" />
        <span className="flex-shrink mx-3 text-[11px] uppercase tracking-wider text-[#B0B0B0]/70 font-semibold">
          or
        </span>
        <div className="flex-grow border-t border-white/10" />
      </div>

      {clientId ? (
        <div
          className={`flex justify-center min-h-[44px] ${disabled ? 'opacity-50 pointer-events-none' : ''}`}
        >
          <div ref={buttonRef} className={ready ? 'flex justify-center w-full' : 'hidden'} />
          {!ready && (
            <button
              type="button"
              disabled={checking}
              onClick={handleFallbackClick}
              className="w-full py-2.5 px-4 rounded-full bg-white/[0.06] hover:bg-white/[0.1] border border-white/15 text-sm font-semibold text-[#FFFFFF] flex items-center justify-center gap-2.5 transition"
            >
              <GoogleGlyph />
              <span>{checking ? 'Loading Google Sign-In...' : 'Continue with Google'}</span>
            </button>
          )}
        </div>
      ) : (
        <button
          type="button"
          disabled={disabled || checking}
          onClick={handleFallbackClick}
          className="w-full py-2.5 px-4 rounded-full bg-white/[0.06] hover:bg-white/[0.1] border border-white/15 text-sm font-semibold text-[#FFFFFF] flex items-center justify-center gap-2.5 transition disabled:opacity-50"
        >
          <GoogleGlyph />
          <span>Continue with Google</span>
        </button>
      )}
    </div>
  );
}

function GoogleGlyph() {
  return (
    <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.52 12.27c0-.85-.08-1.68-.22-2.48H12v4.69h6.46c-.28 1.5-1.12 2.77-2.39 3.62v3.01h3.87c2.26-2.08 3.58-5.15 3.58-8.84z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.07 7.93-2.9l-3.87-3.01c-1.07.72-2.45 1.15-4.06 1.15-3.13 0-5.78-2.11-6.73-4.95H1.28v3.1C3.25 21.31 7.31 24 12 24z"
      />
      <path
        fill="#FBBC05"
        d="M5.27 14.29A7.19 7.19 0 0 1 4.9 12c0-.8.14-1.57.37-2.29V6.61H1.28A11.98 11.98 0 0 0 0 12c0 1.94.46 3.77 1.28 5.39l3.99-3.1z"
      />
      <path
        fill="#EA4335"
        d="M12 4.76c1.76 0 3.34.61 4.58 1.79l3.44-3.44C17.95 1.19 15.24 0 12 0 7.31 0 3.25 2.69 1.28 6.61l3.99 3.1C6.22 6.87 8.87 4.76 12 4.76z"
      />
    </svg>
  );
}
