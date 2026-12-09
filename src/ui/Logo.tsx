import { Canvas, Path } from '@shopify/react-native-skia';
import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { colors, fonts } from '../theme';
import { AppText } from './AppText';

type RNView = React.ComponentRef<typeof View>;

interface Props {
  size?: number;
  onPress?: () => void;
  /** The dot of the "j" is Makdi, the weaver spider. */
  onDotPress?: () => void;
  dotRef?: React.Ref<RNView>;
  onDotLayout?: () => void;
}

/**
 * The MindJaal wordmark: "Mind" in mist, then a hand-drawn gold "j" whose
 * dot is a separate, tappable element, then "aal".
 */
export function Logo({ size = 17, onPress, onDotPress, dotRef, onDotLayout }: Props) {
  const stemW = size * 0.42;
  const stemH = size * 1.2;
  const dot = size * 0.3;
  return (
    <View style={styles.row} accessible={false}>
      <Pressable onPress={onPress} accessibilityRole="header" accessibilityLabel="MindJaal" style={styles.row}>
        <AppText latin style={[styles.word, { fontSize: size, lineHeight: size * 1.3 }]}>
          Mind
        </AppText>
        <View style={{ width: stemW + size * 0.08, height: size * 1.3 }}>
          <Canvas style={{ position: 'absolute', left: 0, top: size * 0.38, width: stemW + 2, height: stemH }} pointerEvents="none">
            <Path
              path={`M ${stemW * 0.72} 1 L ${stemW * 0.72} ${stemH * 0.68} Q ${stemW * 0.72} ${stemH - 2} ${stemW * 0.05} ${stemH - 2.5}`}
              color={colors.gold}
              style="stroke"
              strokeWidth={size * 0.15}
              strokeCap="round"
            />
          </Canvas>
        </View>
        <AppText latin style={[styles.word, { fontSize: size, lineHeight: size * 1.3, color: colors.gold }]}>
          aal
        </AppText>
      </Pressable>
      <View
        style={{
          position: 'absolute',
          // centred over the stem: "Mind" width is unknown, so the dot is laid out
          // relative to the stem column via the measuring row below.
          left: 0,
          top: 0,
          width: '100%',
          height: '100%',
        }}
        pointerEvents="box-none"
      >
        <DotRow size={size} stemW={stemW} dot={dot} onDotPress={onDotPress} dotRef={dotRef} onDotLayout={onDotLayout} />
      </View>
    </View>
  );
}

/** Invisible copy of the word used only to place the dot exactly above the stem. */
function DotRow({
  size,
  stemW,
  dot,
  onDotPress,
  dotRef,
  onDotLayout,
}: {
  size: number;
  stemW: number;
  dot: number;
  onDotPress?: () => void;
  dotRef?: React.Ref<RNView>;
  onDotLayout?: () => void;
}) {
  return (
    <View style={styles.row} pointerEvents="box-none">
      <AppText latin style={[styles.word, { fontSize: size, lineHeight: size * 1.3, opacity: 0 }]} pointerEvents="none">
        Mind
      </AppText>
      <View style={{ width: stemW + size * 0.08, height: size * 1.3 }} pointerEvents="box-none">
        <Pressable
          ref={dotRef}
          onLayout={onDotLayout}
          onPress={onDotPress}
          hitSlop={12}
          accessibilityRole="button"
          accessibilityLabel="Dot of the j"
          style={{
            position: 'absolute',
            left: stemW * 0.72 - dot / 2,
            top: size * 0.08,
            width: dot,
            height: dot,
            borderRadius: dot,
            backgroundColor: colors.gold,
          }}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'flex-start' },
  word: { fontFamily: fonts.display, color: colors.mist, letterSpacing: 0.2 },
});
