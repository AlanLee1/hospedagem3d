import { describe, expect, it } from 'vitest';
import { presignUrl, signRequest } from './sigv4.js';

describe('SigV4', () => {
  // Published example of AWS "Authenticating Requests: Using Query Parameters".
  it('reproduces the AWS pre-signed GET example signature', () => {
    const url = presignUrl({
      method: 'GET', url: new URL('https://examplebucket.s3.amazonaws.com/test.txt'), now: new Date('2013-05-24T00:00:00Z'), expiresInSeconds: 86400,
      accessKeyId: 'AKIAIOSFODNN7EXAMPLE', secretAccessKey: 'wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY', region: 'us-east-1',
    });
    expect(url.searchParams.get('X-Amz-Signature')).toBe('aeeed9bbccd4d02ee5c0109b86d86835f995330da4c265957d157751f604d404');
  });

  it('signs header requests with host, content hash and date', () => {
    const headers = signRequest({ method: 'HEAD', url: new URL('http://storage:9000/b/k'), now: new Date('2026-12-12T10:00:00Z'), accessKeyId: 'AK', secretAccessKey: 'SK', region: 'us-east-1' });
    expect(headers.authorization).toMatch(/^AWS4-HMAC-SHA256 Credential=AK\/20261212\/us-east-1\/s3\/aws4_request, SignedHeaders=host;x-amz-content-sha256;x-amz-date, Signature=[0-9a-f]{64}$/);
    expect(headers['x-amz-date']).toBe('20261212T100000Z');
  });
});
