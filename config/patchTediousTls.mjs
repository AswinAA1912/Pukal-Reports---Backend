import net from 'node:net';
import { createRequire } from 'node:module';

const PATCHED = Symbol.for('pukal.tedious.startTlsIpFix');

const require = createRequire(import.meta.url);
const mssqlRequire = createRequire(require.resolve('mssql'));
const MessageIO = mssqlRequire('tedious/lib/message-io');

/**
 * Return undefined when hostname is an IP literal so Node's tls.connect omits SNI.
 */
export const resolveSafeServerName = (hostname) => {
    if (typeof hostname !== 'string') return hostname;
    const trimmed = hostname.trim();
    return net.isIP(trimmed) ? undefined : hostname;
};

if (MessageIO?.prototype?.startTls && !MessageIO.prototype.startTls[PATCHED]) {
    const originalStartTls = MessageIO.prototype.startTls;

    const patchedStartTls = function startTls(credentialsDetails, hostname, trustServerCertificate) {
        return originalStartTls.call(this, credentialsDetails, resolveSafeServerName(hostname), trustServerCertificate);
    };

    patchedStartTls[PATCHED] = true;
    MessageIO.prototype.startTls = patchedStartTls;
}
