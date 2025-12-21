const { withAndroidManifest, withMainApplication, withAppBuildGradle } = require('@expo/config-plugins');

function withTwilioVoice(config) {
  config = withAndroidManifest(config, async (config) => {
    const manifest = config.modResults.manifest;

    // Add required permissions
    const permissions = [
      'android.permission.RECORD_AUDIO',
      'android.permission.MODIFY_AUDIO_SETTINGS',
      'android.permission.BLUETOOTH',
      'android.permission.BLUETOOTH_CONNECT',
      'android.permission.FOREGROUND_SERVICE',
      'android.permission.FOREGROUND_SERVICE_MICROPHONE',
      'android.permission.POST_NOTIFICATIONS',
      'android.permission.USE_FULL_SCREEN_INTENT',
    ];

    if (!manifest['uses-permission']) {
      manifest['uses-permission'] = [];
    }

    permissions.forEach((permission) => {
      const exists = manifest['uses-permission'].some(
        (p) => p.$['android:name'] === permission
      );
      if (!exists) {
        manifest['uses-permission'].push({
          $: { 'android:name': permission },
        });
      }
    });

    // Add Twilio services to application
    const application = manifest.application[0];
    if (!application.service) {
      application.service = [];
    }

    // Add VoiceService
    const voiceServiceExists = application.service.some(
      (s) => s.$['android:name'] === 'com.twiliovoicereactnative.VoiceService'
    );
    if (!voiceServiceExists) {
      application.service.push({
        $: {
          'android:name': 'com.twiliovoicereactnative.VoiceService',
          'android:exported': 'false',
          'android:foregroundServiceType': 'microphone',
        },
        'intent-filter': [
          {
            action: [{ $: { 'android:name': 'com.twiliovoicereactnative.ACTION_INCOMING_CALL' } }],
          },
        ],
      });
    }

    return config;
  });

  config = withAppBuildGradle(config, async (config) => {
    const contents = config.modResults.contents;
    
    // Add maven repository for Twilio if not present
    if (!contents.includes('maven { url "https://repo.maven.apache.org/maven2"')) {
      config.modResults.contents = contents.replace(
        /repositories\s*\{/,
        `repositories {
        maven { url "https://repo.maven.apache.org/maven2" }`
      );
    }

    return config;
  });

  return config;
}

module.exports = withTwilioVoice;
