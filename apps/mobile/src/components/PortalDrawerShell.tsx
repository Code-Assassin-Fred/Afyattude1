import { afyattudeColors } from '@afyattude/ui-tokens';
import type { ReactNode } from 'react';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Platform,
  SafeAreaView,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';

export interface MobileNavItem {
  id: string;
  label: string;
}

interface PortalDrawerShellProps {
  portalTitle: string;
  userName?: string;
  userRole?: string;
  navItems: MobileNavItem[];
  activeId: string;
  onSelect: (id: string) => void;
  onLogout: () => void;
  children: ReactNode;
}

function formatHeaderDate(): { weekday: string; rest: string } {
  const now = new Date();
  const weekday = now.toLocaleDateString('en-US', { weekday: 'short' });
  const rest = now.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
  return { weekday, rest };
}

function MonochromeBellIcon({ color }: { color: string }) {
  return (
    <View style={iconStyles.box}>
      <View
        style={{
          width: 12,
          height: 11,
          borderTopLeftRadius: 6,
          borderTopRightRadius: 6,
          borderWidth: 1.6,
          borderBottomWidth: 0,
          borderColor: color,
        }}
      />
      <View
        style={{
          width: 16,
          height: 2,
          backgroundColor: color,
          borderRadius: 1,
        }}
      />
      <View
        style={{
          width: 4,
          height: 2,
          backgroundColor: color,
          borderBottomLeftRadius: 2,
          borderBottomRightRadius: 2,
          marginTop: 1,
        }}
      />
    </View>
  );
}

function MonochromeGearIcon({ color }: { color: string }) {
  return (
    <View style={iconStyles.box}>
      <View
        style={{
          width: 14,
          height: 14,
          borderRadius: 7,
          borderWidth: 2,
          borderStyle: 'dashed',
          borderColor: color,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <View
          style={{
            width: 5,
            height: 5,
            borderRadius: 2.5,
            borderWidth: 1.5,
            borderColor: color,
          }}
        />
      </View>
    </View>
  );
}

function MonochromeNavIcon({ id, active }: { id: string; active: boolean }) {
  const color = active ? afyattudeColors.primary : afyattudeColors.inkSecondary;

  if (id === 'home') {
    return (
      <View style={iconStyles.box}>
        <View
          style={{
            width: 13,
            height: 10,
            borderWidth: 1.6,
            borderColor: color,
            borderRadius: 2,
          }}
        />
        <View style={{ width: 5, height: 4, backgroundColor: color, marginTop: -5 }} />
      </View>
    );
  }

  if (id === 'journal' || id === 'reports' || id === 'audit') {
    return (
      <View style={iconStyles.box}>
        <View
          style={{
            width: 12,
            height: 14,
            borderWidth: 1.6,
            borderColor: color,
            borderRadius: 2,
            justifyContent: 'space-evenly',
            paddingHorizontal: 2,
          }}
        >
          <View style={{ height: 1.5, backgroundColor: color }} />
          <View style={{ height: 1.5, backgroundColor: color }} />
        </View>
      </View>
    );
  }

  if (id === 'meals') {
    return (
      <View style={iconStyles.box}>
        <View
          style={{
            width: 13,
            height: 13,
            borderRadius: 6.5,
            borderWidth: 1.6,
            borderColor: color,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <View style={{ width: 5, height: 5, borderRadius: 2.5, backgroundColor: color }} />
        </View>
      </View>
    );
  }

  if (id === 'goals' || id === 'approvals') {
    return (
      <View style={iconStyles.box}>
        <View
          style={{
            width: 13,
            height: 13,
            borderRadius: 6.5,
            borderWidth: 1.6,
            borderColor: color,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <View style={{ width: 4, height: 4, borderRadius: 2, backgroundColor: color }} />
        </View>
      </View>
    );
  }

  if (id === 'progress' || id === 'labs') {
    return (
      <View style={[iconStyles.box, { flexDirection: 'row', alignItems: 'flex-end', gap: 2 }]}>
        <View style={{ width: 3, height: 6, backgroundColor: color }} />
        <View style={{ width: 3, height: 11, backgroundColor: color }} />
        <View style={{ width: 3, height: 8, backgroundColor: color }} />
      </View>
    );
  }

  if (id === 'triage' || id === 'messages') {
    return (
      <View style={iconStyles.box}>
        <View
          style={{
            width: 14,
            height: 11,
            borderWidth: 1.6,
            borderColor: color,
            borderRadius: 2,
          }}
        />
      </View>
    );
  }

  if (id === 'settings') {
    return <MonochromeGearIcon color={color} />;
  }

  return (
    <View style={iconStyles.box}>
      <View
        style={{
          width: 12,
          height: 12,
          borderWidth: 1.6,
          borderColor: color,
          borderRadius: 2,
        }}
      />
    </View>
  );
}

const iconStyles = StyleSheet.create({
  box: {
    width: 18,
    height: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
});

export function PortalDrawerShell({
  portalTitle,
  userName,
  userRole,
  navItems,
  activeId,
  onSelect,
  onLogout,
  children,
}: PortalDrawerShellProps) {
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const scrollRef = useRef<ScrollView>(null);
  const scrollOffsetRef = useRef(0);
  const singleSetWidthRef = useRef(0);
  const pausedUntilRef = useRef(0);

  const displayName = useMemo(() => {
    const trimmed = userName?.trim();
    if (!trimmed) return portalTitle;
    return trimmed.split(/\s+/)[0] ?? trimmed;
  }, [userName, portalTitle]);

  const initial = useMemo(
    () => (displayName.charAt(0) || 'A').toUpperCase(),
    [displayName],
  );

  const { weekday, rest: dateRest } = useMemo(() => formatHeaderDate(), []);
  const hasSettings = navItems.some((item) => item.id === 'settings');
  const loopedItems = useMemo(
    () => [...navItems, ...navItems, ...navItems],
    [navItems],
  );

  useEffect(() => {
    let rafId = 0;
    let lastTime = Date.now();

    const tick = () => {
      const now = Date.now();
      const dt = Math.min(now - lastTime, 64);
      lastTime = now;

      const setWidth = singleSetWidthRef.current;
      if (setWidth > 0 && now >= pausedUntilRef.current) {
        let next = scrollOffsetRef.current + dt * 0.032;
        if (next >= setWidth * 2) {
          next -= setWidth;
        }
        scrollOffsetRef.current = next;
        scrollRef.current?.scrollTo({ x: next, animated: false });
      }
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [navItems.length]);

  const pauseConveyor = (ms = 2000) => {
    pausedUntilRef.current = Date.now() + ms;
  };

  return (
    <SafeAreaView style={styles.container}>
      {/* Top-right utility icons: Bell (icon-only), Settings (icon-only), User Initial Avatar */}
      <View style={styles.topHeaderWrap}>
        <View style={styles.topUtilityBar}>
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel="Notifications"
            onPress={() => {
              setNotificationsOpen((prev) => !prev);
              setAccountMenuOpen(false);
            }}
            style={styles.iconButton}
          >
            <MonochromeBellIcon color={afyattudeColors.inkPrimary} />
            <View style={styles.unreadDot} />
          </TouchableOpacity>

          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel="Settings"
            onPress={() => {
              setNotificationsOpen(false);
              setAccountMenuOpen(false);
              if (hasSettings) {
                onSelect('settings');
              }
            }}
            style={styles.iconButton}
          >
            <MonochromeGearIcon color={afyattudeColors.inkPrimary} />
          </TouchableOpacity>

          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel="Account menu"
            onPress={() => {
              setAccountMenuOpen((prev) => !prev);
              setNotificationsOpen(false);
            }}
            style={styles.avatarSquare}
          >
            <Text style={styles.avatarText}>{initial}</Text>
          </TouchableOpacity>
        </View>

        {notificationsOpen ? (
          <View style={styles.popoverCard}>
            <Text style={styles.popoverTitle}>Notifications</Text>
            <Text style={styles.popoverBody}>
              No unread notifications. Specialist messages and released reports will appear here.
            </Text>
          </View>
        ) : null}

        {accountMenuOpen ? (
          <View style={styles.popoverCard}>
            <Text style={styles.popoverTitle} numberOfLines={1}>
              {userName ?? displayName}
            </Text>
            {userRole ? (
              <Text style={styles.popoverRole}>{userRole.toUpperCase()}</Text>
            ) : null}
            {hasSettings ? (
              <TouchableOpacity
                accessibilityRole="button"
                onPress={() => {
                  setAccountMenuOpen(false);
                  onSelect('settings');
                }}
                style={styles.popoverActionBtn}
              >
                <Text style={styles.popoverActionText}>Profile &amp; Settings</Text>
              </TouchableOpacity>
            ) : null}
            <TouchableOpacity
              accessibilityRole="button"
              onPress={() => {
                setAccountMenuOpen(false);
                onLogout();
              }}
              style={styles.popoverSignOutBtn}
            >
              <Text style={styles.popoverSignOutText}>Sign out</Text>
            </TouchableOpacity>
          </View>
        ) : null}
      </View>

      {/* Separated Display Name (left) & Date (right) pills */}
      <View style={styles.pillRow}>
        <View style={styles.namePill}>
          <Text style={styles.namePillText} numberOfLines={1}>
            {displayName}
          </Text>
        </View>
        <View style={styles.datePill}>
          <Text style={styles.dateWeekday}>{weekday}</Text>
          <Text style={styles.dateRest}>{dateRest}</Text>
        </View>
      </View>

      <View style={styles.content}>{children}</View>

      {/* Continuously looping conveyor-belt bottom navigation bar with monochrome icons */}
      <View style={styles.conveyorBar}>
        <ScrollView
          ref={scrollRef}
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.conveyorContent}
          scrollEventThrottle={16}
          onContentSizeChange={(width) => {
            if (width > 0) {
              const single = width / 3;
              singleSetWidthRef.current = single;
              if (scrollOffsetRef.current === 0) {
                scrollOffsetRef.current = single;
                scrollRef.current?.scrollTo({ x: single, animated: false });
              }
            }
          }}
          onScrollBeginDrag={() => pauseConveyor(3500)}
          onScrollEndDrag={() => pauseConveyor(1800)}
          onMomentumScrollEnd={() => pauseConveyor(1800)}
          onScroll={(e) => {
            const x = e.nativeEvent.contentOffset.x;
            const setWidth = singleSetWidthRef.current;
            if (setWidth > 0) {
              if (x < setWidth * 0.25) {
                const wrapped = x + setWidth;
                scrollOffsetRef.current = wrapped;
                scrollRef.current?.scrollTo({ x: wrapped, animated: false });
                return;
              }
              if (x > setWidth * 2.25) {
                const wrapped = x - setWidth;
                scrollOffsetRef.current = wrapped;
                scrollRef.current?.scrollTo({ x: wrapped, animated: false });
                return;
              }
            }
            scrollOffsetRef.current = x;
          }}
        >
          {loopedItems.map((item, idx) => {
            const active = item.id === activeId;
            return (
              <TouchableOpacity
                key={`${item.id}-${idx}`}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
                onPress={() => {
                  pauseConveyor(2500);
                  onSelect(item.id);
                }}
                style={styles.conveyorItem}
              >
                <MonochromeNavIcon id={item.id} active={active} />
                <Text
                  style={[styles.conveyorLabel, active && styles.conveyorTextActive]}
                  numberOfLines={1}
                >
                  {item.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: afyattudeColors.surface,
    paddingTop: Platform.OS === 'android' ? (StatusBar.currentHeight ?? 28) + 8 : 0,
  },
  topHeaderWrap: {
    position: 'relative',
    zIndex: 40,
  },
  topUtilityBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 12,
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 6,
  },
  iconButton: {
    width: 32,
    height: 32,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  unreadDot: {
    position: 'absolute',
    top: 5,
    right: 6,
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#B3261E',
  },
  avatarSquare: {
    width: 34,
    height: 34,
    borderRadius: 4,
    backgroundColor: afyattudeColors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },
  popoverCard: {
    position: 'absolute',
    top: 48,
    right: 16,
    width: 220,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#D2D6D4',
    borderRadius: 4,
    padding: 12,
    gap: 8,
    zIndex: 50,
  },
  popoverTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: afyattudeColors.inkPrimary,
  },
  popoverRole: {
    fontSize: 11,
    fontWeight: '700',
    color: afyattudeColors.accent,
  },
  popoverBody: {
    fontSize: 12,
    color: afyattudeColors.inkSecondary,
    lineHeight: 17,
  },
  popoverActionBtn: {
    backgroundColor: '#E3EFEA',
    borderRadius: 4,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  popoverActionText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#0E3928',
  },
  popoverSignOutBtn: {
    backgroundColor: '#F4F5F4',
    borderWidth: 1,
    borderColor: '#D2D6D4',
    borderRadius: 4,
    paddingHorizontal: 10,
    paddingVertical: 8,
    alignItems: 'center',
  },
  popoverSignOutText: {
    fontSize: 12,
    fontWeight: '600',
    color: afyattudeColors.inkPrimary,
  },
  pillRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 8,
    gap: 10,
  },
  namePill: {
    backgroundColor: afyattudeColors.card,
    borderWidth: 1,
    borderColor: afyattudeColors.border,
    borderRadius: 4,
    paddingHorizontal: 12,
    paddingVertical: 6,
    maxWidth: '52%',
  },
  namePillText: {
    color: afyattudeColors.inkPrimary,
    fontSize: 13,
    fontWeight: '700',
  },
  datePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: afyattudeColors.card,
    borderWidth: 1,
    borderColor: afyattudeColors.border,
    borderRadius: 4,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  dateWeekday: {
    color: afyattudeColors.inkPrimary,
    fontSize: 12,
    fontWeight: '700',
  },
  dateRest: {
    color: afyattudeColors.inkSecondary,
    fontSize: 12,
    fontWeight: '500',
  },
  content: {
    flex: 1,
  },
  conveyorBar: {
    backgroundColor: afyattudeColors.card,
    borderTopWidth: 1,
    borderTopColor: afyattudeColors.border,
    paddingTop: 8,
    paddingBottom: Platform.OS === 'android' ? 14 : 10,
  },
  conveyorContent: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
  },
  conveyorItem: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingHorizontal: 12,
    paddingVertical: 6,
    minWidth: 84,
  },
  conveyorLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: afyattudeColors.inkSecondary,
  },
  conveyorTextActive: {
    color: afyattudeColors.primary,
    fontWeight: '700',
  },
});
