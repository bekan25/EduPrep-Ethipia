import crypto from 'node:crypto';

const REGION = 'auto';
const SERVICE = 's3';

function required(name: string) {
  const value = process.env[name]?.trim();
  if (!value) throw new Error(`R2_NOT_CONFIGURED:${name}`);
  return value;
}

function sha256(value: string | Buffer) {
  return crypto.createHash('sha256').update(value).digest('hex');
}

function hmac(key: Buffer | string, value: string) {
  return crypto.createHmac('sha256', key).update(value).digest();
}

function encode(value: string) {
  return encodeURIComponent(value).replace(/[!'()*]/g, (char) =>
    `%${char.charCodeAt(0).toString(16).toUpperCase()}`,
  );
}

function getConfig() {
  const accountId = required('R2_ACCOUNT_ID');
  const bucket = required('R2_BUCKET_NAME');
  return {
    accessKeyId: required('R2_ACCESS_KEY_ID'),
    secretAccessKey: required('R2_SECRET_ACCESS_KEY'),
    bucket,
    endpoint: `https://${accountId}.r2.cloudflarestorage.com`,
  };
}

function signingKey(secret: string, date: string) {
  const dateKey = hmac(`AWS4${secret}`, date);
  const regionKey = hmac(dateKey, REGION);
  const serviceKey = hmac(regionKey, SERVICE);
  return hmac(serviceKey, 'aws4_request');
}

function buildPresignedUrl(method: 'GET' | 'PUT', key: string, expiresSeconds: number) {
  const config = getConfig();
  const now = new Date();
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, '');
  const date = amzDate.slice(0, 8);
  const scope = `${date}/${REGION}/${SERVICE}/aws4_request`;
  const host = new URL(config.endpoint).host;
  const canonicalUri = `/${encode(config.bucket)}/${key.split('/').map(encode).join('/')}`;
  const params: Record<string, string> = {
    'X-Amz-Algorithm': 'AWS4-HMAC-SHA256',
    'X-Amz-Credential': `${config.accessKeyId}/${scope}`,
    'X-Amz-Date': amzDate,
    'X-Amz-Expires': String(expiresSeconds),
    'X-Amz-SignedHeaders': 'host',
  };
  const canonicalQuery = Object.entries(params)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([k, v]) => `${encode(k)}=${encode(v)}`)
    .join('&');
  const canonicalRequest = [
    method, canonicalUri, canonicalQuery, `host:${host}\n`, 'host',
    'UNSIGNED-PAYLOAD',
  ].join('\n');
  const stringToSign = [
    'AWS4-HMAC-SHA256', amzDate, scope, sha256(canonicalRequest),
  ].join('\n');
  const signature = hmac(signingKey(config.secretAccessKey, date), stringToSign).toString('hex');
  return `${config.endpoint}${canonicalUri}?${canonicalQuery}&X-Amz-Signature=${signature}`;
}

export async function putPrivatePdf(key: string, file: Buffer) {
  const url = buildPresignedUrl('PUT', key, 300);
  const response = await fetch(url, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/pdf' },
    body: new Uint8Array(file),
  });
  if (!response.ok) {
    const detail = (await response.text()).slice(0, 500);
    console.error('Cloudflare R2 upload rejected:', response.status, detail);
    throw new Error(`R2_UPLOAD_FAILED:${response.status}`);
  }
}

export function createPrivatePdfDownloadUrl(key: string) {
  return buildPresignedUrl('GET', key, 600);
}

export function isR2ConfigurationError(error: unknown) {
  return error instanceof Error && error.message.startsWith('R2_NOT_CONFIGURED:');
}
