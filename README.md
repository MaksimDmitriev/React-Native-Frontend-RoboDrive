# RoboDrive frontend

Install dependencies with npm, then start the Expo development server:

```sh
npm ci
npm start
```

- **Web:** press `w` in the Expo terminal.
- **Android:** start an emulator in Android Studio and press `a` in the Expo terminal.
- **iOS:** install an iOS Simulator runtime in Xcode and press `i` in the Expo terminal.
- **Physical phone:** open the QR code with an Expo Go version compatible with this project's Expo SDK. Keep the phone and computer on the same Wi-Fi network.

Android and iOS use the landscape controller with left and right steering on the D-pad, triangle for reverse, and cross for forward. On desktop web, hold W to move forward, A to steer left, S to reverse, and D to steer right. Release the input to stop.

## Connect to the robot

Start the robot camera service and RoboDrive backend on the Raspberry Pi. On the device running Expo, set the Pi's address before starting or building the app:

```sh
EXPO_PUBLIC_ROBODRIVE_URL=http://192.168.1.50:8000 npm start
```

The default address is `http://127.0.0.1:8000` for local web development. On phones and emulators, use an address the device can reach. Use an HTTPS backend when deploying the web app over HTTPS. In a native build, the platform's network settings must permit the configured backend URL.

The controller reconnects automatically. Controls become available when the video is live and the configured backend accepts the drive key. To enable driving, set `EXPO_PUBLIC_ROBODRIVE_DRIVE_KEY` before starting Expo, using the same value as `ROBODRIVE_DRIVE_KEY` on the backend. Expo embeds public environment variables in its bundles. Keep builds containing a drive key within the trusted robot network and leave the key unset for camera-only builds.

The web controller uses the backend's MJPEG feed. Android and iOS request JPEG frames from the same camera through the backend.
