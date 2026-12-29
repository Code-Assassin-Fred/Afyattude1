import { useEffect, useRef } from 'react';
import { Animated, Easing, StyleSheet, Text, View } from 'react-native';

export function AnimatedLogo({ subtitle = 'Your Path to Better Health' }: { subtitle?: string }) {
  const enter = useRef(new Animated.Value(0)).current;
  const pulse = useRef(new Animated.Value(0)).current;
  const track = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.timing(enter, {
      toValue: 1,
      duration: 650,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();

    const pulseLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, {
          toValue: 1,
          duration: 650,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(pulse, {
          toValue: 0,
          duration: 650,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
      ]),
    );

    const trackLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(track, {
          toValue: 1,
          duration: 1100,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(track, {
          toValue: 0,
          duration: 1100,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
      ]),
    );

    pulseLoop.start();
    trackLoop.start();
    return () => {
      pulseLoop.stop();
      trackLoop.stop();
    };
  }, [enter, pulse, track]);

  const afyTranslateX = enter.interpolate({
    inputRange: [0, 1],
    outputRange: [-18, 0],
  });
  const ttudeTranslateX = enter.interpolate({
    inputRange: [0, 1],
    outputRange: [18, 0],
  });
  const taglineTranslateY = enter.interpolate({
    inputRange: [0, 1],
    outputRange: [10, 0],
  });

  const emblemScale = pulse.interpolate({
    inputRange: [0, 1],
    outputRange: [0.95, 1.12],
  });
  const emblemTranslateY = pulse.interpolate({
    inputRange: [0, 1],
    outputRange: [2, -5],
  });
  const emblemRotate = pulse.interpolate({
    inputRange: [0, 1],
    outputRange: ['-3deg', '5deg'],
  });
  const trackTranslateX = track.interpolate({
    inputRange: [0, 1],
    outputRange: [-54, 54],
  });

  return (
    <View style={styles.wrap} accessibilityLabel="Afyattude loading">
      <View style={styles.wordmarkRow}>
        <Animated.Text
          style={[
            styles.afy,
            {
              opacity: enter,
              transform: [{ translateX: afyTranslateX }],
            },
          ]}
        >
          Afy
        </Animated.Text>
        <Animated.View
          style={[
            styles.emblem,
            {
              opacity: enter,
              transform: [
                { scale: emblemScale },
                { translateY: emblemTranslateY },
                { rotate: emblemRotate },
              ],
            },
          ]}
        >
          <View style={styles.headDot} />
          <View style={styles.strideArc} />
          <View style={styles.strideArm} />
          <View style={styles.strideLeg} />
        </Animated.View>
        <Animated.Text
          style={[
            styles.ttude,
            {
              opacity: enter,
              transform: [{ translateX: ttudeTranslateX }],
            },
          ]}
        >
          ttude!
        </Animated.Text>
      </View>

      <Animated.Text
        style={[
          styles.tagline,
          {
            opacity: enter,
            transform: [{ translateY: taglineTranslateY }],
          },
        ]}
      >
        {subtitle}
      </Animated.Text>

      <View style={styles.progressTrack}>
        <Animated.View
          style={[
            styles.progressBar,
            {
              transform: [{ translateX: trackTranslateX }],
            },
          ]}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  wordmarkRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
  },
  afy: {
    fontSize: 38,
    fontWeight: '900',
    fontStyle: 'italic',
    color: '#48A915',
    lineHeight: 42,
  },
  emblem: {
    width: 36,
    height: 38,
    marginHorizontal: 2,
    position: 'relative',
  },
  headDot: {
    position: 'absolute',
    top: 4,
    left: 10,
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#144D36',
  },
  strideArc: {
    position: 'absolute',
    top: 1,
    right: 2,
    width: 17,
    height: 30,
    borderTopWidth: 3,
    borderRightWidth: 3,
    borderColor: '#144D36',
    borderTopRightRadius: 15,
  },
  strideArm: {
    position: 'absolute',
    top: 17,
    left: 2,
    width: 21,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#144D36',
    transform: [{ rotate: '-18deg' }],
  },
  strideLeg: {
    position: 'absolute',
    bottom: 3,
    left: 13,
    width: 17,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#144D36',
    transform: [{ rotate: '42deg' }],
  },
  ttude: {
    fontSize: 38,
    fontWeight: '900',
    fontStyle: 'italic',
    color: '#C62828',
    lineHeight: 42,
  },
  tagline: {
    fontSize: 12,
    fontWeight: '600',
    letterSpacing: 0.4,
    color: '#47544D',
  },
  progressTrack: {
    marginTop: 6,
    width: 150,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#DDE5DF',
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  progressBar: {
    width: 56,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#144D36',
  },
});
