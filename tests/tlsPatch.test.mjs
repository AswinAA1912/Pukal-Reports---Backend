import { describe, it } from 'node:test';
import assert from 'node:assert';
import { PassThrough } from 'node:stream';
import { createRequire } from 'node:module';
import { resolveSafeServerName } from '../config/patchTediousTls.mjs';

const require = createRequire(import.meta.url);
const mssqlRequire = createRequire(require.resolve('mssql'));
const MessageIO = mssqlRequire('tedious/lib/message-io');

const noopDebug = {
    log: () => {},
    packet: () => {},
    data: () => {}
};

describe('Tedious TLS IP servername patch', () => {
    it('resolveSafeServerName strips IPv4 and IPv6 literals and keeps DNS hostnames', () => {
        assert.strictEqual(resolveSafeServerName('103.14.120.9'), undefined);
        assert.strictEqual(resolveSafeServerName('::1'), undefined);
        assert.strictEqual(resolveSafeServerName('sql.example.com'), 'sql.example.com');
        assert.strictEqual(resolveSafeServerName(undefined), undefined);
    });

    it('strips IPv4 literal servername so startTls does not throw ERR_INVALID_ARG_VALUE', async () => {
        const socket = new PassThrough();
        const messageIo = new MessageIO(socket, 4096, noopDebug);

        const firstChunk = new Promise((resolve) => {
            socket.once('data', (chunk) => {
                socket.end();
                resolve(chunk);
            });
        });

        const tlsPromise = messageIo.startTls({}, '103.14.120.9', true).catch((err) => err);
        const chunk = await firstChunk;
        const result = await tlsPromise;

        assert.ok(chunk.length > 0, 'Expected TLS ClientHello wrapped in PRELOGIN packet');
        assert.strictEqual(chunk.includes(Buffer.from('103.14.120.9')), false);
        assert.notStrictEqual(result?.code, 'ERR_INVALID_ARG_VALUE');
    });

    it('strips IPv6 literal servername so startTls does not throw ERR_INVALID_ARG_VALUE', async () => {
        const socket = new PassThrough();
        const messageIo = new MessageIO(socket, 4096, noopDebug);

        const firstChunk = new Promise((resolve) => {
            socket.once('data', (chunk) => {
                socket.end();
                resolve(chunk);
            });
        });

        const tlsPromise = messageIo.startTls({}, '::1', true).catch((err) => err);
        const chunk = await firstChunk;
        const result = await tlsPromise;

        assert.ok(chunk.length > 0, 'Expected TLS ClientHello wrapped in PRELOGIN packet');
        assert.strictEqual(chunk.includes(Buffer.from('103.14.120.9')), false);
        assert.notStrictEqual(result?.code, 'ERR_INVALID_ARG_VALUE');
    });

    it('preserves DNS hostnames in startTls', async () => {
        const socket = new PassThrough();
        const messageIo = new MessageIO(socket, 4096, noopDebug);

        const firstChunk = new Promise((resolve) => {
            socket.once('data', (chunk) => {
                socket.end();
                resolve(chunk);
            });
        });

        const tlsPromise = messageIo.startTls({}, 'sql.example.com', true).catch((err) => err);
        const chunk = await firstChunk;
        const result = await tlsPromise;

        assert.ok(chunk.length > 0);
        assert.strictEqual(chunk.includes(Buffer.from('sql.example.com')), true);
        assert.notStrictEqual(result?.code, 'ERR_INVALID_ARG_VALUE');
    });
});
