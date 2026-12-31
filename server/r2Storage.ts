import crypto from 'node:crypto';

const REGION = 'auto';
const SERVICE = 's3';

function required(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) throw new Error(`R2_NOT_CONFIGURED:${name}`);
  return value;
}

function config() {
  const accountId = required('R2_ACCOUNT_ID');
  return {
    accountId,
    accessKeyId: required('R2_ACCESS_KEY_ID'),
    secretAccessKey: required('R2_SECRET_ACCESS_KEY'),
    bucket: required('R2_BUCKET_NAME'),
    endpoint: `https://${accountId}.r2.cloudflarestorage.com`,
  };
}

function sha256(value: string | Buffer) {
  return crypto.createHash('sha256').update(value).digest('hex');
}

function hmac(key: Buffer | string, value: string) {
  return crypto.createHmac('sha256', key).update(value).digest();
}

function signingKey(secret: string, date: string) {
  const dateKey = hmac(`AWS4${secret}`, date);
  const regionKey = hmac(dateKey, REGION);
  const serviceKey = hmac(regionKey, SERVICE);
  return hmac(serviceKey, 'aws4_request');
}

// AWS SigV4 requires RFC 3986 encoding (including !'()*), not the
// slightly more permissive encoding performed by encodeURIComponent.
function awsEncode(value: string) {
  return encodeURIComponent(value).replace(/[!'()*]/g, (char) =>
    `%${char.charCodeAt(0).toString(16).toUpperCase()}`,
  );
}

function encodeKey(key: string) {
  return key.split('/').map(awsEncode).join('/');
}

function timestamp(date = new Date()) {
  return date.toISOString().replace(/[:-]|\\.\\d{3}/g, '');
}

function canonicalPath(bucket: string, key: string) {
  return `/${awsEncode(bucket)}/${encodeKey(key)}`;
}

function canonicalQueryString(params: Record<string, string>) {
  // SigV4 sorts the encoded parameter names and values using bytewise
  // lexical ordering. localeCompare() is locale-sensitive and is not valid here.
  return Object.entries(params)
    .map(([key, value]) => [awsEncode(key), awsEncode(value)] as const)
    .sort(([keyA, valueA], [keyB, valueB]) =>
      keyA < keyB ? -1 : keyA > keyB ? 1 :
        valueA < valueB ? -1 : valueA > valueB ? 1 : 0,
    )
    .map(([key, value]) => `${key}=${value}`)
    .join('&');
}

export async function putPrivateObject(key: string, body: Buffer, contentType: string) {
  const cfg = config();
  const now = new Date();
  const amzDate = timestamp(now);
  const date = amzDate.slice(0, 8);
  const host = `${cfg.accountId}.r2.cloudflarestorage.com`;
  const path = canonicalPath(cfg.bucket, key);
  const payloadHash = sha256(body);
  const canonicalHeaders = `content-type:${contentType}\\nhost:${host}\\nx-amz-content-sha256:${payloadHash}\\nx-amz-date:${amzDate}\\n`;
  const signedHeaders = 'content-type;host;x-amz-content-sha256;x-amz-date';
  const canonicalRequest = ['PUT', path, '', canonicalHeaders, signedHeaders, payloadHash].join('\\n');
  const scope = `${date}/${REGION}/${SERVICE}/aws4_request`;
  const stringToSign = ['AWS4-HMAC-SHA256', amzDate, scope, sha256(canonicalRequest)].join('\\n');
  const signature = hmac(signingKey(cfg.secretAccessKey, date), stringToSign).toString('hex');
  const authorization = `AWS4-HMAC-SHA256 Credential=${cfg.accessKeyId}/${scope}, SignedHeaders=${signedHeaders}, Signature=${signature}`;
  const response = await fetch(`${cfg.endpoint}${path}`, {
    method: 'PUT',
    headers: {
      authorization,
      'content-type': contentType,
      'x-amz-content-sha256': payloadHash,
      'x-amz-date': amzDate,
    },
    body: new Uint8Array(body),
  });
  if (!response.ok) {
    const detail = await response.text().catch(() => '');
    console.error('R2 upload failed:', response.status, detail.slice(0, 500));
    throw new Error('R2_UPLOAD_FAILED');
  }
}

export function createPrivateDownloadUrl(key: string, filename: string, expiresInSeconds = 600) {
  const cfg = config();
  const now = new Date();
  const amzDate = timestamp(now);
  const date = amzDate.slice(0, 8);
  const host = `${cfg.accountId}.r2.cloudflarestorage.com`;
  const path = canonicalPath(cfg.bucket, key);
  const scope = `${date}/${REGION}/${SERVICE}/aws4_request`;
  const safeFilename = filename.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 100);
  const params: Record<string, string> = {
    'X-Amz-Algorithm': 'AWS4-HMAC-SHA256',
    'X-Amz-Credential': `${cfg.accessKeyId}/${scope}`,
    'X-Amz-Date': amzDate,
    'X-Amz-Expires': String(expiresInSeconds),
    'X-Amz-SignedHeaders': 'host',
    'response-content-disposition': `attachment; filename="${safeFilename}"`,
    'response-content-type': 'application/pdf',
  };
  const canonicalQuery = canonicalQueryString(params);
  const canonicalRequest = ['GET', path, canonicalQuery, `host:${host}\\n`, 'host', 'UNSIGNED-PAYLOAD'].join('\\n');
  const stringToSign = ['AWS4-HMAC-SHA256', amzDate, scope, sha256(canonicalRequest)].join('\\n');
  const signature = hmac(signingKey(cfg.secretAccessKey, date), stringToSign).toString('hex');
  return `${cfg.endpoint}${path}?${canonicalQuery}&X-Amz-Signature=${signature}`;
}

export function isR2Configured() {
  return Boolean(
    process.env.R2_ACCOUNT_ID &&
    process.env.R2_ACCESS_KEY_ID &&
    process.env.R2_SECRET_ACCESS_KEY &&
    process.env.R2_BUCKET_NAME,
  );
}
