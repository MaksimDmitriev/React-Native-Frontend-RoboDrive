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

The frontend defaults to `http://127.0.0.1:8000` for local web development. The controller reconnects automatically and unlocks controls when the video is live and the backend accepts the drive key. Web uses the MJPEG stream, and Android and iOS request JPEG frames from the same camera.

## Deployment guide

The robot's Raspberry Pi uses the `pi` account at `192.168.149.1`. The backend lives in `/home/pi/Robot-Backend-RoboDrive`. Connect the Mac and phones to the robot's Wi-Fi before testing.

### 1. Deploy the backend on the Raspberry Pi

SSH into the Pi from your Mac.

```sh
ssh pi@192.168.149.1
```

On the Pi, clone the backend into its server directory if the checkout is missing. The Pi needs GitHub access to the private repository.

```sh
git clone --branch 1-add-robot-driving-api \
  https://github.com/MaksimDmitriev/Robot-Backend-RoboDrive.git \
  /home/pi/Robot-Backend-RoboDrive
```

If the checkout already exists, update the issue branch in place.

```sh
cd /home/pi/Robot-Backend-RoboDrive
git fetch origin
git switch 1-add-robot-driving-api
git pull --ff-only
```

Start the robot's MJPEG camera service. The backend expects `http://127.0.0.1:8080?action=stream` on the Pi by default. Set `ROBODRIVE_CAMERA_URL` before starting the backend if the camera uses a different URL.

Start the backend in camera-only mode on the Pi.

```sh
cd /home/pi/Robot-Backend-RoboDrive
ROBODRIVE_HOST=0.0.0.0 python3 server.py
```

In another terminal on your Mac, verify that the Pi is reachable and returns a camera frame.

```sh
curl -fsS http://192.168.149.1:8000/api/status
curl -fsS http://192.168.149.1:8000/api/camera.jpg -o robot-frame.jpg
```

Open `robot-frame.jpg` to check the image. A `driveReady` value of `false` is expected in camera-only mode. If the frame request returns HTTP 503, check that the camera service is running. HTTP 502 indicates an invalid or incomplete camera stream.

When the camera works, stop the backend with Ctrl+C. Lift the wheels for the first driving test, then restart the backend with the MasterPi SDK and a drive key. The following assumes the SDK is installed in `/home/pi/MasterPi`. After running `read`, type your chosen key and press Enter. The key is entered silently.

```sh
cd /home/pi/Robot-Backend-RoboDrive
read -rs ROBOT_DRIVE_KEY
PYTHONPATH="/home/pi/MasterPi:/home/pi/MasterPi/masterpi_sdk/common_sdk${PYTHONPATH:+:$PYTHONPATH}" \
ROBODRIVE_HOST=0.0.0.0 \
ROBODRIVE_DRIVE_KEY="$ROBOT_DRIVE_KEY" \
ROBODRIVE_WEB_ORIGINS="http://192.168.149.1:8082,http://localhost:8081,http://127.0.0.1:8081" \
python3 server.py
```

Keep this terminal open while testing. For unattended startup, run the backend as a `systemd` service under `pi` with the same working directory and environment.

### 2. Run or install the iOS and Android apps

For a first test, install an [SDK 58-compatible version of Expo Go](https://docs.expo.dev/troubleshooting/expo-go-version-mismatch/) on your phone. From the frontend checkout on your Mac, run:

```sh
git fetch origin
git switch 1-implement-controller-screens
git pull --ff-only
npm ci
```

Create `.env.local` in the frontend checkout.

```dotenv
EXPO_PUBLIC_ROBODRIVE_URL=http://192.168.149.1:8000
EXPO_PUBLIC_ROBODRIVE_DRIVE_KEY=your-matching-drive-key
```

Replace `your-matching-drive-key` with the value you entered on the Pi. Omit the drive key for a camera-only build. Expo embeds `EXPO_PUBLIC_` values in the app bundle, so keep drive-enabled builds on the trusted robot network. [Expo environment variables](https://docs.expo.dev/guides/environment-variables/)

```sh
npx expo start --lan
```

On iOS, scan the QR code with the Camera app and allow local network access if prompted. On Android, scan it from Expo Go. The Mac must keep running the Expo server while you use Expo Go.

For an app that runs without the Mac, use an [Expo EAS internal distribution build](https://docs.expo.dev/build/internal-distribution/). Configure a build profile with `"distribution": "internal"` and set the same app environment values for that build.

- **Android** — Build an APK with that profile and open the EAS install link on the phone.
- **iOS** — Use an Apple Developer Program account, register the iPhone with `eas device:create`, then build with the internal profile and open the EAS install link on the registered phone.

For a standalone app, use an HTTPS backend, or configure the app to reach the Pi over local HTTP and allow the required local network access. [Android build properties](https://docs.expo.dev/versions/latest/sdk/build-properties/) · [Apple local network access](https://developer.apple.com/documentation/technotes/tn3179-understanding-local-network-privacy) · [Apple transport security settings](https://developer.apple.com/documentation/bundleresources/information-property-list/nsapptransportsecurity/nsallowslocalnetworking)

### 3. Deploy the web frontend

From the frontend checkout on your Mac, keep `.env.local` configured as above. Export the web build and copy it to the Pi.

```sh
npx expo export --platform web
rsync -av dist/ pi@192.168.149.1:robodrive-web/
```

Open a second SSH terminal and serve the exported files on port `8082`. Keep the backend running on port `8000`.

```sh
ssh pi@192.168.149.1
python3 -m http.server 8082 --bind 192.168.149.1 --directory /home/pi/robodrive-web
```

Open [the RoboDrive web controller](http://192.168.149.1:8082) from a device on the robot's Wi-Fi. The backend startup command above allows this origin to send drive commands. For a permanent web server, serve `/home/pi/robodrive-web` with Nginx on port `8082`.

If you deploy the frontend to an HTTPS host, configure a reachable HTTPS backend in `EXPO_PUBLIC_ROBODRIVE_URL`, add the exact web origin to `ROBODRIVE_WEB_ORIGINS`, and rebuild before uploading `dist/`. Keep the robot listener and drive-enabled builds on the trusted network. [Expo web publishing](https://docs.expo.dev/guides/publishing-websites/)
