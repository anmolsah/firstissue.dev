import { createClient } from '@supabase/supabase-js';
import { existsSync } from 'node:fs';
import process from 'node:process';

export function connectIndex() {
  if (existsSync('.env')) process.loadEnvFile('.env');
  const url = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
  const secret = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const key = process.env.OPENROUTER_API_KEY;
  if (!url || !secret || !key) throw new Error('Missing Supabase URL, service role key or OpenRouter key');
  const client = createClient(url, secret, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  return { client, key };
}

export async function readInventory(client) {
  const rows = [];
  for (;;) {
    const { data, error } = await client.from('kb_source_inventory')
      .select('source,chunk_count,managed,digest').order('source').range(rows.length, rows.length + 499);
    if (error || !data) throw new Error('Cannot read source inventory. Check the KB migration and service role.');
    if (!data.length) return rows;
    rows.push(...data);
  }
}

export async function publish(client, rpc, params) {
  const { error } = await client.rpc(rpc, params);
  if (error) throw new Error('KB transaction failed (' + (error.code || 'check connection') + ')');
}
