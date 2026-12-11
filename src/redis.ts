import { CONFIG } from './config';

async function sendCommand(url: string, token: string, command: any[]): Promise<any> {
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(command),
  });
  if (!res.ok) throw new Error(`Redis HTTP Error: ${res.status}`);
  return await res.json();
}

export async function redisGet(key: string): Promise<string | null> {
  try {
    // ১. প্রথমে Primary তে চেষ্টা
    const data = await sendCommand(CONFIG.REDIS.PRIMARY_URL, CONFIG.REDIS.PRIMARY_TOKEN, ['GET', key]);
    return data.result || null;
  } catch (e) {
    // ২. Primary ফেইল করলে Backup তে চেষ্টা
    try {
      const data = await sendCommand(CONFIG.REDIS.BACKUP_URL, CONFIG.REDIS.BACKUP_TOKEN, ['GET', key]);
      return data.result || null;
    } catch (e2) {
      return null; // দুইটাই ফেইল হলে null
    }
  }
}

export async function redisSet(key: string, value: string, ttlSeconds: number): Promise<void> {
  try {
    // ১. Primary তে সেভ
    await sendCommand(CONFIG.REDIS.PRIMARY_URL, CONFIG.REDIS.PRIMARY_TOKEN, ['SET', key, value, 'EX', ttlSeconds]);
  } catch (e) {
    // ২. Primary লিমিট শেষ হলে Backup তে সেভ
    try {
      await sendCommand(CONFIG.REDIS.BACKUP_URL, CONFIG.REDIS.BACKUP_TOKEN, ['SET', key, value, 'EX', ttlSeconds]);
    } catch (e2) {
      console.error('Both Redis instances failed to set key:', key);
    }
  }
}
