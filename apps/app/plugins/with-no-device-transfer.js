const fs = require('node:fs');
const path = require('node:path');
const { AndroidConfig, withAndroidManifest, withDangerousMod } = require('expo/config-plugins');

const RULES = 'rahasya_no_backup';
const NOTHING = ['root', 'file', 'database', 'sharedpref', 'external'].map((domain) => `    <exclude domain="${domain}" path="." />`).join('\n');
const XML = `<?xml version="1.0" encoding="utf-8"?>
<!-- Nothing of Rahasya's leaves the phone through Android: not to Google's cloud backup, not in a phone-to-phone
     transfer. The vault moves only as an encrypted backup file the person exports. -->
<data-extraction-rules>
  <cloud-backup>
${NOTHING}
  </cloud-backup>
  <device-transfer>
${NOTHING}
  </device-transfer>
</data-extraction-rules>
`;

/**
 * allowBackup=false stops Android's older backup, but from Android 12 a phone-to-phone transfer ignores it; these
 * extraction rules exclude everything from both.
 */
module.exports = function withNoDeviceTransfer(config) {
  config = withDangerousMod(config, [
    'android',
    async (c) => {
      const dir = path.join(c.modRequest.platformProjectRoot, 'app', 'src', 'main', 'res', 'xml');
      fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(path.join(dir, `${RULES}.xml`), XML);
      return c;
    },
  ]);
  return withAndroidManifest(config, (c) => {
    const app = AndroidConfig.Manifest.getMainApplicationOrThrow(c.modResults);
    app.$['android:allowBackup'] = 'false';
    app.$['android:fullBackupContent'] = 'false';
    app.$['android:dataExtractionRules'] = `@xml/${RULES}`;
    return c;
  });
};
