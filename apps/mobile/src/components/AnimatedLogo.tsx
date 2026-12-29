import { useEffect, useRef } from 'react';
import { Animated, Easing, StyleSheet, Text, View } from 'react-native';

export function AnimatedLogo({ subtitle = 'Your Path to Better Health' }: { subtitle?: string }) {
  const pulse = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, {
          toValue: 1,
          duration: 750,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(pulse, {
          toValue: 0,
          duration: 750,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [pulse]);

  const emblemScale = pulse.interpolate({
    inputRange: [0, 1],
    outputRange: [0.94, 1.08],
  });

  const emblemTranslateY = pulse.interpolate({
    inputRange: [0, 1],
    outputRange: [2, -3],
  });

  return (
    <View style={styles.wrap} accessibilityLabel="Afyattude loading">
      <View style={styles.wordmarkRow}>
        <Text style={styles.afy}>Afy</Text>
        <Animated.View
          style={[
            styles.emblem,
            {
              transform: [{ scale: emblemScale }, { translateY: emblemTranslateY }],
            },
          ]}
        >
          <View style={styles.headDot} />
          <View style={styles.strideArc} />
          <View style={styles.strideArm} />
          <View style={styles.strideLeg} />
        </Animated.View>
        <Text style={styles.ttude}>ttude!</Text>
      </View>
      <Text style={styles.tagline}>{subtitle}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  wordmarkRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
  },
  afy: {
    fontSize: 34,
    fontWeight: '900',
    fontStyle: 'italic',
    color: '#48A915',
    lineHeight: 38,
  },
  emblem: {
    width: 34,
    height: 36,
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
    width: 16,
    height: 28,
    borderTopWidth: 3,
    borderRightWidth: 3,
    borderColor: '#144D36',
    borderTopRightRadius: 14,
  },
  strideArm: {
    position: 'absolute',
    top: 16,
    left: 2,
    width: 20,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#144D36',
    transform: [{ rotate: '-18deg' }],
  },
  strideLeg: {
    position: 'absolute',
    bottom: 3,
    left: 12,
    width: 16,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#144D36',
    transform: [{ rotate: '42deg' }],
  },
  ttude: {
    fontSize: 34,
    fontWeight: '900',
    fontStyle: 'italic',
    color: '#C62828',
    lineHeight: 38,
  },
  tagline: {
    fontSize: 11,
    fontWeight: '600',
    letterSpacing: 0.4,
    color: '#47544D',
  },
});
