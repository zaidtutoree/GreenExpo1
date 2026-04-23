package com.greencaller.app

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
