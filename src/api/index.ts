import type { Api } from './api';
import { createLocalApi } from './local';
import { createSupabaseApi } from './supabase';

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

/** Sin variables de Supabase la app corre en modo demo (datos en el navegador). */
export const api: Api = url && key ? createSupabaseApi(url, key) : createLocalApi();
export type { Api };
