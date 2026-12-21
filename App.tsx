import { useEffect, useRef, useState, type ReactNode } from 'react';
import { AppState, StatusBar, StyleSheet, Text, View, useWindowDimensions, type StyleProp, type ViewStyle } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { Image } from 'expo-image';
import { useFonts } from 'expo-font';
import { IBMPlexSans_500Medium } from '@expo-google-fonts/ibm-plex-sans/500Medium';
import { IBMPlexSans_600SemiBold } from '@expo-google-fonts/ibm-plex-sans/600SemiBold';
import { request, useDrive, useRobotStatus, type Direction } from './controller';

const color = {
  base: '#0c1016',
  panel: '#151c25',
  border: '#2c3846',
  white: '#f1f5f9',
  muted: '#a8b9c7',
  amber: '#f6ce8d',
  amberBackground: '#382b20',
};

const artwork = {
  rover: require('./assets/controller/race-start.png'),
  live: require('./assets/controller/live-dot.svg'),
  offline: require('./assets/controller/offline-dot.svg'),
  steering: require('./assets/controller/dpad-well.svg'),
  left: require('./assets/controller/steering-left.svg'),
  right: require('./assets/controller/steering-right.svg'),
  leftMarker: require('./assets/controller/left-marker.svg'),
  rightMarker: require('./assets/controller/right-marker.svg'),
  reverse: require('./assets/controller/reverse-symbol.svg'),
  forward: require('./assets/controller/forward-symbol.svg'),
};

type Input = {
  enabled: boolean;
  pressed: ReadonlySet<Direction>;
  setHeld: (direction: Direction, down: boolean) => void;
};

function Status({ live, camera = false }: { live: boolean; camera?: boolean }) {
  const label = camera ? (live ? 'Camera live' : 'Video offline') : (live ? 'Connected' : 'Disconnected');
  return (
    <View style={[styles.status, !live && styles.offline, camera && styles.cameraStatus]}>
      <Image source={live ? artwork.live : artwork.offline} style={styles.dot} />
      <Text accessibilityLiveRegion="polite" style={[styles.statusText, !live && styles.amber]}>{label}</Text>
    </View>
  );
}

function DriveButton({ direction, label, input, style, children }: {
  direction: Direction;
  label: string;
  input: Input;
  style: StyleProp<ViewStyle>;
  children: ReactNode;
}) {
  return (
    <View
      accessible
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !input.enabled, selected: input.pressed.has(direction) }}
      onTouchStart={() => input.setHeld(direction, true)}
      onTouchEnd={() => input.setHeld(direction, false)}
      onTouchCancel={() => input.setHeld(direction, false)}
      style={[style, input.pressed.has(direction) && styles.held]}
    >
      <View pointerEvents="none">{children}</View>
    </View>
  );
}

function Steering(input: Input) {
  return (
    <View style={[styles.steering, !input.enabled && styles.disabled]}>
      <View style={styles.plate} />
      <Image source={artwork.steering} style={styles.steeringArt} />
      <Image source={artwork.leftMarker} style={[styles.marker, styles.leftMarker]} />
      <Image source={artwork.rightMarker} style={[styles.marker, styles.rightMarker]} />
      {(['left', 'right'] as const).map((direction) => (
        <DriveButton
          key={direction}
          direction={direction}
          label={direction === 'left' ? 'Steer left' : 'Steer right'}
          input={input}
          style={[styles.steeringButton, direction === 'left' ? styles.left : styles.right]}
        >
          <Image source={artwork[direction]} style={styles.steeringCap} />
        </DriveButton>
      ))}
    </View>
  );
}

function Throttle(input: Input) {
  return (
    <View style={[styles.throttle, !input.enabled && styles.disabled]}>
      {(['reverse', 'forward'] as const).map((direction) => (
        <DriveButton
          key={direction}
          direction={direction}
          label={direction === 'reverse' ? 'Reverse' : 'Forward'}
          input={input}
          style={styles.throttleButton}
        >
          <Image source={artwork[direction]} style={styles.throttleSymbol} />
        </DriveButton>
      ))}
    </View>
  );
}

function readFrame(response: Response) {
  return response.blob().then((blob) => new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(reader.error);
    reader.onload = () => {
      if (typeof reader.result === 'string') resolve(reader.result);
      else reject(new Error('Unable to read camera frame'));
    };
    reader.readAsDataURL(blob);
  }));
}

function useCamera(active: boolean) {
  const [frame, setFrame] = useState<string>();
  const hadVideo = useRef(false);

  useEffect(() => {
    if (!active) {
      setFrame(undefined);
      return;
    }
    const lifetime = new AbortController();
    let timer: ReturnType<typeof setTimeout>;

    async function poll() {
      let delay = 100;
      try {
        const image = await request('/api/camera.jpg', 1800, readFrame, {}, lifetime.signal);
        if (!lifetime.signal.aborted) {
          hadVideo.current = true;
          setFrame(image);
        }
      } catch {
        delay = 700;
        if (!lifetime.signal.aborted) setFrame(undefined);
      }
      if (!lifetime.signal.aborted) timer = setTimeout(poll, delay);
    }

    void poll();
    return () => {
      lifetime.abort();
      clearTimeout(timer);
    };
  }, [active]);

  return { frame: active ? frame : undefined, hadVideo: hadVideo.current };
}

function Camera({ frame, reachable, hadVideo, height }: {
  frame?: string;
  reachable: boolean;
  hadVideo: boolean;
  height: number;
}) {
  const launch = !frame && !reachable && !hadVideo;
  const startingLine = !frame && !reachable && hadVideo;
  const [width, setWidth] = useState(0);

  return (
    <View
      style={[styles.camera, { height }]}
      onLayout={({ nativeEvent }) => setWidth(nativeEvent.layout.width)}
    >
      {frame && (
        <Image
          accessibilityLabel="Live view from the robot camera"
          source={{ uri: frame }}
          contentFit="cover"
          cachePolicy="none"
          style={StyleSheet.absoluteFill}
        />
      )}
      {launch && (
        <>
          <Image source={artwork.rover} style={StyleSheet.absoluteFill} contentFit="cover" />
          <View style={styles.launchOverlay} />
        </>
      )}
      {startingLine && (
        <View style={styles.roverCrop}>
          <Image source={artwork.rover} contentFit="cover" style={[styles.roverArt, { width }]} />
          <View style={styles.roverTint} />
        </View>
      )}
      {!launch && <Status live={!!frame} camera />}
      {!frame && (
        <View style={[styles.message, launch && styles.launchMessage, startingLine && styles.startingMessage]}>
          <Text style={[
            styles.messageTitle, (launch || startingLine) && styles.leftAlignedTitle,
            startingLine && styles.startingTitle, width < 455 && styles.compactTitle,
          ]}>
            {launch ? 'Start the robot\nto begin a race' : startingLine ? 'See you at the\nstarting line' : 'Ready to race?'}
          </Text>
          <Text style={[styles.messageBody, width < 455 && styles.compactBody]}>
            {launch ? 'Waiting for your robot to connect.' : startingLine
              ? 'Turn on your robot to open\nthe camera feed.'
              : 'Power on your robot to get started.'}
          </Text>
        </View>
      )}
    </View>
  );
}

function Controller() {
  useFonts({ IBMPlexSans_500Medium, IBMPlexSans_600SemiBold });
  const { width } = useWindowDimensions();
  const [active, setActive] = useState(AppState.currentState === 'active');
  const [area, setArea] = useState({ width: 856, height: 320 });
  const compact = width < 760;
  const columnGap = compact ? 8 : 16;
  const cameraWidth = Math.max(0, area.width - 2 * (128 + columnGap));
  const cameraHeight = Math.min(320, area.height, cameraWidth * 320 / 568);
  const status = useRobotStatus(active);
  const reachable = active && status.reachable;
  const { frame, hadVideo } = useCamera(reachable);
  const connected = !!frame;
  const enabled = connected && status.driveReady;
  const { pressed, setHeld, releaseAll } = useDrive(enabled);
  const input = { enabled, pressed, setHeld };

  useEffect(() => {
    const app = AppState.addEventListener('change', (state) => {
      if (state !== 'active') releaseAll();
      setActive(state === 'active');
    });
    const blur = AppState.addEventListener('blur', releaseAll);
    return () => {
      app.remove();
      blur.remove();
    };
  }, [releaseAll]);

  return (
    <SafeAreaView
      edges={{ left: 'maximum', right: 'maximum', top: 'maximum', bottom: 'maximum' }}
      style={[styles.safeArea, compact && styles.compactSafeArea]}
    >
      <StatusBar hidden />
      <View style={styles.controller}>
        <View style={styles.header}>
          <Text accessibilityRole="header" style={styles.title}>RoboDrive</Text>
          <Status live={connected} />
        </View>
        <View
          style={styles.availableArea}
          onLayout={({ nativeEvent }) => {
            const { width: layoutWidth, height } = nativeEvent.layout;
            setArea({ width: layoutWidth, height });
          }}
        >
          <View style={[styles.drivingArea, { gap: columnGap, height: cameraHeight }]}>
            <View style={styles.controlSlot}>
              <Steering {...input} />
            </View>
            <Camera frame={frame} reachable={reachable} hadVideo={hadVideo} height={cameraHeight} />
            <View style={styles.controlSlot}>
              <Throttle {...input} />
            </View>
          </View>
        </View>
      </View>
    </SafeAreaView>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <Controller />
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: color.base, paddingHorizontal: 32, paddingVertical: 18 },
  compactSafeArea: { paddingHorizontal: 12, paddingVertical: 10 },
  controller: { flex: 1, width: '100%', maxWidth: 856, alignSelf: 'center' },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', height: 26, marginBottom: 12 },
  title: { color: color.white, fontFamily: 'IBMPlexSans_600SemiBold', fontSize: 20, lineHeight: 26 },
  availableArea: { flex: 1 },
  drivingArea: { flexDirection: 'row', alignItems: 'center' },
  controlSlot: { width: 128, alignItems: 'center' },
  camera: { flex: 1, overflow: 'hidden', borderRadius: 14, borderWidth: 1, borderColor: color.border, backgroundColor: color.panel },
  status: {
    flexDirection: 'row', alignItems: 'center', gap: 7, borderRadius: 20,
    paddingVertical: 5, paddingHorizontal: 10, backgroundColor: color.panel,
  },
  statusText: { color: color.white, fontFamily: 'IBMPlexSans_500Medium', fontSize: 12, lineHeight: 16 },
  dot: { width: 7, height: 7 },
  offline: { backgroundColor: color.amberBackground },
  amber: { color: color.amber },
  cameraStatus: {
    position: 'absolute', top: 13, left: 13, paddingVertical: 6, backgroundColor: '#080c11e8',
  },
  message: { flex: 1, justifyContent: 'center', alignItems: 'center', gap: 10, padding: 12, paddingBottom: 28 },
  messageTitle: {
    alignSelf: 'stretch', textAlign: 'center', color: color.white,
    fontFamily: 'IBMPlexSans_600SemiBold', fontSize: 34, lineHeight: 44,
  },
  leftAlignedTitle: { textAlign: 'left' },
  messageBody: { color: color.muted, fontFamily: 'IBMPlexSans_500Medium', fontSize: 15, lineHeight: 20 },
  launchMessage: { alignItems: 'flex-start', paddingLeft: 29, paddingTop: 22, paddingBottom: 12 },
  startingMessage: { alignItems: 'flex-start', paddingLeft: 29, width: '53%', paddingBottom: 2, paddingTop: 12 },
  startingTitle: { fontSize: 29, lineHeight: 38 },
  compactTitle: { fontSize: 22, lineHeight: 27 },
  compactBody: { fontSize: 12, lineHeight: 16 },
  launchOverlay: {
    ...StyleSheet.absoluteFill,
    experimental_backgroundImage: 'linear-gradient(90deg, rgba(7, 10, 15, .97) 0%, rgba(7, 10, 15, .84) 47%, rgba(7, 10, 15, .07) 90%, rgba(7, 10, 15, .06) 100%)',
  },
  roverCrop: { position: 'absolute', left: '53%', right: 0, top: 0, bottom: 0, overflow: 'hidden', borderLeftColor: color.border, borderLeftWidth: 1 },
  roverArt: { position: 'absolute', right: 0, top: 0, height: '100%' },
  roverTint: { ...StyleSheet.absoluteFill, backgroundColor: '#080d1414' },
  steering: { width: 128, height: 116 },
  plate: {
    position: 'absolute', left: 0, top: 34, width: 128, height: 48, borderRadius: 12,
    backgroundColor: '#121a24', borderColor: '#293847', borderWidth: 1,
  },
  steeringArt: { position: 'absolute', top: 0, left: 6, width: 116, height: 116 },
  marker: { position: 'absolute', top: 51, width: 12, height: 14 },
  leftMarker: { left: 3 },
  rightMarker: { left: 113 },
  steeringButton: { position: 'absolute', top: 36, borderRadius: 7 },
  left: { left: 17 },
  right: { left: 69 },
  steeringCap: { width: 42, height: 44 },
  throttle: { gap: 33, paddingTop: 10 },
  throttleButton: {
    width: 56, height: 56, borderRadius: 28, borderWidth: 1.5, borderColor: color.border,
    backgroundColor: color.panel, alignItems: 'center', justifyContent: 'center',
  },
  throttleSymbol: { width: 56, height: 56 },
  disabled: { opacity: 0.48 },
  held: { backgroundColor: '#34475b', borderColor: '#9ceaca', opacity: 0.86 },
});
