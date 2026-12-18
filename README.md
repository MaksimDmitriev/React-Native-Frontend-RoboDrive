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

Android and iOS render `App.tsx` and are configured for landscape.

## Watch the robot camera on web

Start the MJPEG camera service on the Pi. From the `Robot-Backend-RoboDrive` checkout on the Pi, start the backend with `ROBODRIVE_HOST=0.0.0.0 python3 server.py`. Connect your computer to the robot's network, then use the Pi's IP address to start Expo:

```sh
EXPO_PUBLIC_ROBODRIVE_URL=http://192.168.1.50:8000 npm run web
```

Replace `192.168.1.50` with the Pi's address. The camera view reads `/api/stream.mjpg` from that backend. It defaults to `http://127.0.0.1:8000` for local development. Set the URL before starting Expo or building the web bundle. If the web page is hosted over HTTPS, use an HTTPS backend URL as well so the browser can load the stream.

If the camera service goes offline, restart it and use **Reconnect** in the camera view.
