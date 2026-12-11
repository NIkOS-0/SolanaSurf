const {withAndroidManifest, withDangerousMod, AndroidConfig} = require('expo/config-plugins');
const fs = require('node:fs/promises');
const path = require('node:path');

// MWA uses a loopback WebSocket. A USB demo also uses loopback via adb reverse.
module.exports = function withLocalNetwork(config) {
  config = withAndroidManifest(config, mod => {
    const app = AndroidConfig.Manifest.getMainApplicationOrThrow(mod.modResults);
    app.$['android:networkSecurityConfig'] = '@xml/surf_network_security';
    return mod;
  });
  return withDangerousMod(config, ['android', async mod => {
    const hosts = new Set(['localhost','127.0.0.1']);
    if (process.env.SURF_ALLOW_CLEARTEXT === '1' && process.env.EXPO_PUBLIC_API_URL) {
      const url = new URL(process.env.EXPO_PUBLIC_API_URL);
      if (url.protocol === 'http:' && /^[a-zA-Z0-9.-]+$/.test(url.hostname)) hosts.add(url.hostname);
    }
    const dir = path.join(mod.modRequest.platformProjectRoot, 'app/src/main/res/xml');
    await fs.mkdir(dir, {recursive:true});
    const domains = [...hosts].map(host => `    <domain includeSubdomains="false">${host}</domain>`).join('\n');
    await fs.writeFile(path.join(dir,'surf_network_security.xml'),
      `<network-security-config>\n  <base-config cleartextTrafficPermitted="false"/>\n  <domain-config cleartextTrafficPermitted="true">\n${domains}\n  </domain-config>\n</network-security-config>\n`);
    return mod;
  }]);
};
