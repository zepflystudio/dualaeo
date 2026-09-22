import http from 'node:http';
import type { AddressInfo } from 'node:net';
import zlib from 'node:zlib';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  clearSafeFetchCache,
  isPrivateAddress,
  parseRobots,
  robotsAllows,
  safeFetchText,
  SafeFetchError,
  type SafeFetchOptions,
} from '@/lib/fetch/safeFetch';

let server: http.Server;
let port = 0;

// The test server runs on 127.0.0.1, which production blocks. Tests pretend
// "public.test" resolves to it and treat only that address as public.
const publicTest = (): SafeFetchOptions => ({
  allowedPorts: [port],
  resolveHost: async (host) => (host === 'public.test' ? ['127.0.0.1'] : host === 'internal.test' ? ['10.0.0.8'] : ['127.0.0.1']),
  isBlockedIp: (ip) => ip !== '127.0.0.1' && isPrivateAddress(ip),
  cache: false,
});

beforeAll(async () => {
  server = http.createServer((request, response) => {
    const path = request.url ?? '/';
    if (path === '/ok') {
      response.writeHead(200, { 'content-type': 'text/html' });
      response.end('<html><body>hello</body></html>');
    } else if (path === '/to-private') {
      response.writeHead(302, { location: `http://internal.test:${port}/ok` });
      response.end();
    } else if (path === '/to-metadata') {
      response.writeHead(301, { location: 'http://169.254.169.254/latest/meta-data/' });
      response.end();
    } else if (path === '/loop') {
      response.writeHead(302, { location: '/loop' });
      response.end();
    } else if (path === '/big') {
      response.writeHead(200, { 'content-type': 'text/plain' });
      response.end(Buffer.alloc(3 * 1024 * 1024, 'a'));
    } else if (path === '/bomb') {
      // 5 MB of zeros compresses to a few KB; the cap applies to the decoded size.
      response.writeHead(200, { 'content-type': 'text/plain', 'content-encoding': 'gzip' });
      response.end(zlib.gzipSync(Buffer.alloc(5 * 1024 * 1024)));
    } else if (path === '/slow') {
      // Never answers.
    } else if (path === '/robots.txt') {
      response.writeHead(200, { 'content-type': 'text/plain' });
      response.end('User-agent: *\nDisallow: /private\n');
    } else if (path === '/private') {
      response.writeHead(200);
      response.end('secret');
    } else {
      response.writeHead(404);
      response.end();
    }
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  port = (server.address() as AddressInfo).port;
});

afterAll(() => {
  server.closeAllConnections();
  server.close();
});

beforeEach(() => clearSafeFetchCache());

describe('isPrivateAddress', () => {
  it('blocks private, loopback, link-local, metadata and ULA ranges', () => {
    for (const ip of ['10.1.2.3', '172.16.0.1', '172.31.255.255', '192.168.1.1', '127.0.0.1', '169.254.169.254', '0.0.0.0', '100.64.0.1', '::1', 'fd00::1', 'fe80::1', '::ffff:10.0.0.1']) {
      expect(isPrivateAddress(ip), ip).toBe(true);
    }
  });
  it('allows public addresses', () => {
    for (const ip of ['93.184.216.34', '8.8.8.8', '172.32.0.1', '2606:4700:4700::1111']) {
      expect(isPrivateAddress(ip), ip).toBe(false);
    }
  });
});

describe('safeFetchText', () => {
  it('fetches a public page', async () => {
    const result = await safeFetchText(`http://public.test:${port}/ok`, publicTest());
    expect(result.status).toBe(200);
    expect(result.body).toContain('hello');
  });

  it('refuses a private IP outright', async () => {
    await expect(safeFetchText(`http://127.0.0.1/`, { cache: false })).rejects.toMatchObject({ code: 'PRIVATE_ADDRESS' });
    await expect(safeFetchText(`http://169.254.169.254/latest/meta-data/`, { cache: false })).rejects.toMatchObject({ code: 'PRIVATE_ADDRESS' });
  });

  it('refuses a public host that resolves to a private address', async () => {
    await expect(safeFetchText(`http://internal.test:${port}/ok`, publicTest())).rejects.toMatchObject({ code: 'PRIVATE_ADDRESS' });
  });

  it('re-checks every redirect hop', async () => {
    await expect(safeFetchText(`http://public.test:${port}/to-private`, publicTest())).rejects.toMatchObject({ code: 'PRIVATE_ADDRESS' });
    await expect(safeFetchText(`http://public.test:${port}/to-metadata`, publicTest())).rejects.toBeInstanceOf(SafeFetchError);
  });

  it('stops redirect loops', async () => {
    await expect(safeFetchText(`http://public.test:${port}/loop`, publicTest())).rejects.toMatchObject({ code: 'TOO_MANY_REDIRECTS' });
  });

  it('caps the body at 2 MB, including after decompression', async () => {
    await expect(safeFetchText(`http://public.test:${port}/big`, publicTest())).rejects.toMatchObject({ code: 'TOO_LARGE' });
    await expect(safeFetchText(`http://public.test:${port}/bomb`, publicTest())).rejects.toMatchObject({ code: 'TOO_LARGE' });
  });

  it('times out', async () => {
    await expect(safeFetchText(`http://public.test:${port}/slow`, { ...publicTest(), timeoutMs: 300 })).rejects.toMatchObject({ code: 'TIMEOUT' });
  });

  it('only allows http(s) on ports 80 and 443', async () => {
    await expect(safeFetchText('file:///etc/passwd')).rejects.toMatchObject({ code: 'SCHEME' });
    await expect(safeFetchText('ftp://example.com/')).rejects.toMatchObject({ code: 'SCHEME' });
    await expect(safeFetchText('http://example.com:8080/')).rejects.toMatchObject({ code: 'PORT' });
  });

  it('respects robots.txt for our own bot when asked', async () => {
    await expect(safeFetchText(`http://public.test:${port}/private`, { ...publicTest(), respectRobots: true })).rejects.toMatchObject({ code: 'ROBOTS' });
    const ok = await safeFetchText(`http://public.test:${port}/ok`, { ...publicTest(), respectRobots: true });
    expect(ok.status).toBe(200);
  });
});

describe('robots.txt parsing', () => {
  const robots = parseRobots(
    ['User-agent: GPTBot', 'Disallow: /', '', 'User-agent: *', 'Disallow: /admin', 'Allow: /admin/public', 'Disallow:'].join('\n'),
  );

  it('applies the most specific group and the longest rule', () => {
    expect(robotsAllows(robots, 'GPTBot/1.0', '/')).toBe(false);
    expect(robotsAllows(robots, 'SomeBot', '/admin/secret')).toBe(false);
    expect(robotsAllows(robots, 'SomeBot', '/admin/public/page')).toBe(true);
    expect(robotsAllows(robots, 'SomeBot', '/pricing')).toBe(true);
  });
});
