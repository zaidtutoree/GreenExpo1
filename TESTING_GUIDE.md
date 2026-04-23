# GreenCaller - Android Testing Guide

## ✅ Build Status: COMPLETED

Your development build has been successfully created! Follow the steps below to test your app on Android.

---

## 📱 Step 1: Download the Development APK

1. **Open your browser** and go to:
   ```
   https://expo.dev/accounts/zaidsafaa/projects/greencaller/builds
   ```

2. **Find the latest build** (should be at the top of the list)
   - Look for the build with profile: **"development"**
   - Platform: **Android**
   - Status: **Finished**

3. **Download the APK**:
   - Click on the build
   - Click the **"Download"** button or **"Install"** button
   - Save the APK file to your Android device

4. **Install the APK on your Android device**:
   - Open the downloaded APK file on your Android
   - You may need to enable "Install from unknown sources" in your Android settings
   - Follow the installation prompts

---

## 🚀 Step 2: Start the Development Server (ALREADY RUNNING)

The development server is **currently running** with tunnel mode enabled!

### What's Running:
- **Metro Bundler**: Active and ready
- **Tunnel**: Connected (allows connection from any network)
- **QR Code**: Displayed in the terminal

### To see the QR code and connection URL:
Look at the terminal window where the command is running. You should see:
- A QR code (ASCII art)
- Connection URL (starts with `exp://`)

---

## 📲 Step 3: Connect Your Android Device

### Option A: Scan QR Code (Recommended)
1. **Install the development APK** (from Step 1)
2. **Open the GreenCaller app** on your Android device
3. **Shake your device** or tap the app to open the developer menu
4. **Select "Scan QR Code"**
5. **Scan the QR code** displayed in your terminal

### Option B: Manual URL Entry
1. Open the GreenCaller development app
2. Open the developer menu (shake device)
3. Select "Enter URL manually"
4. Enter the URL shown in the terminal (starts with `exp://`)

---

## 🔄 Development Workflow

Once connected:

1. **Make code changes** in your project files
2. **Save the files** - the app will automatically reload
3. **Test the changes** on your Android device in real-time

### Useful Commands:

**To restart the development server:**
```bash
# Stop the current server (Ctrl+C in the terminal)
# Then run:
npx expo start --dev-client --tunnel
```

**To rebuild the APK** (if you add new native dependencies):
```bash
eas build --profile development --platform android
```

**To clear cache and restart:**
```bash
npx expo start --dev-client --tunnel --clear
```

---

## 🛠️ Troubleshooting

### Can't connect to development server?
- Make sure both your computer and Android device have internet access
- The tunnel mode should work across different networks
- Check if the development server is still running

### App crashes on startup?
- Make sure you downloaded the correct development build
- Try uninstalling and reinstalling the APK
- Check the terminal for error messages

### QR code not scanning?
- Make sure you're using the GreenCaller development app (not Expo Go)
- Try entering the URL manually instead
- Ensure good lighting when scanning

### Need to rebuild?
- If you add new native modules or change native configuration
- Run: `eas build --profile development --platform android`

---

## 📋 Quick Reference

**Project Name**: GreenCaller  
**Package**: com.greencaller.app  
**Build Profile**: development  
**Platform**: Android  

**Expo Dashboard**: https://expo.dev/accounts/zaidsafaa/projects/greencaller  
**Builds Page**: https://expo.dev/accounts/zaidsafaa/projects/greencaller/builds  

---

## 🎯 Next Steps

1. ✅ Download and install the development APK
2. ✅ Development server is running (check your terminal for QR code)
3. ✅ Open the app and scan the QR code
4. ✅ Start testing and developing!

**Happy Testing! 🚀**
