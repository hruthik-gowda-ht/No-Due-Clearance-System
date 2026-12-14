import { createClient, SupabaseClient } from '@supabase/supabase-js';

const globalAny = globalThis as any;

const rawSupabaseUrl =
  (typeof import.meta !== 'undefined' && import.meta.env?.VITE_SUPABASE_URL) ||
  (typeof globalAny.process !== 'undefined' && globalAny.process.env?.VITE_SUPABASE_URL) ||
  '';

const rawSupabaseAnonKey =
  (typeof import.meta !== 'undefined' && import.meta.env?.VITE_SUPABASE_ANON_KEY) ||
  (typeof globalAny.process !== 'undefined' && globalAny.process.env?.VITE_SUPABASE_ANON_KEY) ||
  '';

const isTemplateOrPlaceholder = (value: string): boolean => {
  const clean = String(value || '').trim().toLowerCase();
  return (
    !clean ||
    clean.includes('placeholder') ||
    clean.includes('your-project-id') ||
    clean.includes('your-anon-key') ||
    clean.includes('your-')
  );
};

export const isLiveSupabaseConfigured =
  !isTemplateOrPlaceholder(rawSupabaseUrl) &&
  /^https?:\/\//i.test(rawSupabaseUrl.trim()) &&
  !isTemplateOrPlaceholder(rawSupabaseAnonKey);

const supabaseUrl = isLiveSupabaseConfigured
  ? rawSupabaseUrl.trim()
  : 'https://placeholder.supabase.co';

const supabaseAnonKey = isLiveSupabaseConfigured
  ? rawSupabaseAnonKey.trim()
  : 'placeholder-anon-key';

if (typeof globalThis.WebSocket === 'undefined') {
  (globalThis as any).WebSocket = class MockWebSocket {
    constructor() {}
    addEventListener() {}
    removeEventListener() {}
    send() {}
    close() {}
  };
}

let client: SupabaseClient;
try {
  client = createClient(supabaseUrl, supabaseAnonKey, {
    auth: {
      persistSession: isLiveSupabaseConfigured && typeof window !== 'undefined',
      autoRefreshToken: isLiveSupabaseConfigured && typeof window !== 'undefined',
    },
  });
} catch {
  client = createClient('https://placeholder.supabase.co', 'placeholder-anon-key', {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });
}

export const supabase = client;
