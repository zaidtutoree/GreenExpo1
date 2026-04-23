const { withDangerousMod, withMainApplication } = require("expo/config-plugins");
const fs = require("fs");
const path = require("path");

const AUDIO_ROUTE_MODULE = `package com.greencaller.app

import android.content.Context
import android.media.AudioDeviceInfo
import android.media.AudioManager
import android.os.Build
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod

class AudioRouteModule(reactContext: ReactApplicationContext) : ReactContextBaseJavaModule(reactContext) {

    override fun getName(): String = "AudioRouteModule"

    @ReactMethod
    fun setSpeaker(enabled: Boolean, promise: Promise) {
        try {
            val audioManager = reactApplicationContext.getSystemService(Context.AUDIO_SERVICE) as AudioManager

            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                val devices = audioManager.availableCommunicationDevices
                if (enabled) {
                    val speaker = devices.firstOrNull { it.type == AudioDeviceInfo.TYPE_BUILTIN_SPEAKER }
                    if (speaker != null) {
                        val result = audioManager.setCommunicationDevice(speaker)
                        promise.resolve(result)
                    } else {
                        promise.reject("NO_SPEAKER", "No built-in speaker found")
                    }
                } else {
                    val earpiece = devices.firstOrNull { it.type == AudioDeviceInfo.TYPE_BUILTIN_EARPIECE }
                    if (earpiece != null) {
                        val result = audioManager.setCommunicationDevice(earpiece)
                        promise.resolve(result)
                    } else {
                        audioManager.clearCommunicationDevice()
                        promise.resolve(true)
                    }
                }
            } else {
                audioManager.mode = AudioManager.MODE_IN_COMMUNICATION
                @Suppress("DEPRECATION")
                audioManager.isSpeakerphoneOn = enabled
                promise.resolve(true)
            }
        } catch (e: Exception) {
            promise.reject("AUDIO_ERROR", e.message, e)
        }
    }
}
`;

const AUDIO_ROUTE_PACKAGE = `package com.greencaller.app

import com.facebook.react.ReactPackage
import com.facebook.react.bridge.NativeModule
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.uimanager.ViewManager

class AudioRoutePackage : ReactPackage {
    override fun createNativeModules(reactContext: ReactApplicationContext): List<NativeModule> {
        return listOf(AudioRouteModule(reactContext))
    }

    override fun createViewManagers(reactContext: ReactApplicationContext): List<ViewManager<*, *>> {
        return emptyList()
    }
}
`;

function withAudioRoute(config) {
  // Step 1: Write the Kotlin files and fix build.gradle
  config = withDangerousMod(config, [
    "android",
    async (config) => {
      const projectRoot = config.modRequest.projectRoot;
      const targetDir = path.join(
        projectRoot,
        "android",
        "app",
        "src",
        "main",
        "java",
        "com",
        "greencaller",
        "app"
      );

      fs.mkdirSync(targetDir, { recursive: true });

      fs.writeFileSync(
        path.join(targetDir, "AudioRouteModule.kt"),
        AUDIO_ROUTE_MODULE
      );
      fs.writeFileSync(
        path.join(targetDir, "AudioRoutePackage.kt"),
        AUDIO_ROUTE_PACKAGE
      );

      // Patch notifee build.gradle to use exact version instead of '+' (avoids jitpack timeout)
      const notifeeBuildGradle = path.join(
        projectRoot,
        "node_modules",
        "@notifee",
        "react-native",
        "android",
        "build.gradle"
      );
      if (fs.existsSync(notifeeBuildGradle)) {
        let contents = fs.readFileSync(notifeeBuildGradle, "utf8");
        if (contents.includes("version: '+'")) {
          contents = contents.replace(
            "version: '+'",
            "version: '202108261754'"
          );
          fs.writeFileSync(notifeeBuildGradle, contents);
        }
      }

      // Configure build.gradle: exclude notifee from jitpack, add exclusiveContent for local repo
      const buildGradlePath = path.join(projectRoot, "android", "build.gradle");
      if (fs.existsSync(buildGradlePath)) {
        let buildGradle = fs.readFileSync(buildGradlePath, "utf8");
        if (!buildGradle.includes("exclusiveContent")) {
          buildGradle = buildGradle.replace(
            "maven { url 'https://www.jitpack.io' }",
            "maven {\n            url 'https://www.jitpack.io'\n            content {\n                excludeGroup 'app.notifee'\n            }\n        }\n        exclusiveContent {\n            forRepository {\n                maven {\n                    url \"${rootProject.projectDir}/../node_modules/@notifee/react-native/android/libs\"\n                }\n            }\n            filter {\n                includeGroup \"app.notifee\"\n            }\n        }"
          );
          fs.writeFileSync(buildGradlePath, buildGradle);
        }
      }

      return config;
    },
  ]);

  // Step 2: Register AudioRoutePackage in MainApplication
  config = withMainApplication(config, (config) => {
    let contents = config.modResults.contents;

    // Add AudioRoutePackage to getPackages() if not already present
    if (!contents.includes("AudioRoutePackage")) {
      contents = contents.replace(
        "val packages = PackageList(this).packages",
        "val packages = PackageList(this).packages.toMutableList()"
      );
      contents = contents.replace(
        /\/\/ Packages that cannot be autolinked.*\n.*\/\/ packages\.add.*\n/,
        "packages.add(AudioRoutePackage())\n"
      );
    }

    config.modResults.contents = contents;
    return config;
  });

  return config;
}

module.exports = withAudioRoute;
