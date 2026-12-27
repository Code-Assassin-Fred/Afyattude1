import { afyattudeColors } from '@afyattude/ui-tokens';
import type { ReactNode } from 'react';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  Modal,
  SafeAreaView,
  ScrollView,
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

function navGlyph(id: string): string {
  switch (id) {
    case 'home':
      return '⌂';
    case 'journal':
      return '✎';
    case 'meals':
      return '🥗';
    case 'goals':
      return '🎯';
    case 'progress':
      return '📈';
    case 'reports':
      return '📄';
    case 'triage':
      return '🩺';
    case 'messages':
      return '💬';
    case 'settings':
      return '⚙';
    default:
      return '•';
  }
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
  const [drawerOpen, setDrawerOpen] = useState(false);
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
      {/* Top-right utility icons: Bell, Settings, User Initial Avatar */}
      <View style={styles.topUtilityBar}>
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel="Notifications"
          onPress={() =>
            Alert.alert(
              'Notifications',
              'No unread notifications. Clinician messages and released reports will appear here.',
            )
          }
          style={styles.iconCircle}
        >
          <Text style={styles.iconGlyph}>🔔</Text>
          <View style={styles.unreadDot} />
        </TouchableOpacity>

        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel="Settings"
          onPress={() => {
            if (hasSettings) {
              onSelect('settings');
            } else {
              setDrawerOpen(true);
            }
          }}
          style={styles.iconCircle}
        >
          <Text style={styles.iconGlyph}>⚙</Text>
        </TouchableOpacity>

        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel="Account menu"
          onPress={() => setDrawerOpen(true)}
          style={styles.avatarCircle}
        >
          <Text style={styles.avatarText}>{initial}</Text>
        </TouchableOpacity>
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

      {/* Continuously looping conveyor-belt bottom navigation bar */}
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
                style={[styles.conveyorItem, active && styles.conveyorItemActive]}
              >
                <Text style={[styles.conveyorGlyph, active && styles.conveyorTextActive]}>
                  {navGlyph(item.id)}
                </Text>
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

      <Modal
        visible={drawerOpen}
        animationType="slide"
        transparent={false}
        onRequestClose={() => setDrawerOpen(false)}
      >
        <SafeAreaView style={styles.drawerSafe}>
          <View style={styles.drawerHeader}>
            <View>
              <Text style={styles.brandTitle}>Afyattude</Text>
              <Text style={styles.brandSubtitle}>
                {portalTitle}
                {userRole ? ` · ${userRole.toUpperCase()}` : ''}
              </Text>
            </View>
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel="Close navigation menu"
              onPress={() => setDrawerOpen(false)}
              style={styles.closeButton}
            >
              <Text style={styles.closeButtonText}>Close</Text>
            </TouchableOpacity>
          </View>

          <ScrollView style={styles.navList} contentContainerStyle={styles.navListContent}>
            {navItems.map((item) => {
              const active = item.id === activeId;
              return (
                <TouchableOpacity
                  key={item.id}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                  onPress={() => {
                    onSelect(item.id);
                    setDrawerOpen(false);
                  }}
                  style={[styles.navItem, active ? styles.navItemActive : styles.navItemIdle]}
                >
                  <Text style={[styles.navItemText, active ? styles.navItemTextActive : styles.navItemTextIdle]}>
                    {item.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>

          <View style={styles.drawerFooter}>
            <TouchableOpacity
              accessibilityRole="button"
              onPress={() => {
                setDrawerOpen(false);
                onLogout();
              }}
              style={styles.logoutButton}
            >
              <Text style={styles.logoutText}>Sign out</Text>
            </TouchableOpacity>
          </View>
        </SafeAreaView>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: afyattudeColors.surface,
  },
  topUtilityBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 10,
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 6,
  },
  iconCircle: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: afyattudeColors.card,
    borderWidth: 1,
    borderColor: afyattudeColors.border,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  iconGlyph: {
    fontSize: 16,
    color: afyattudeColors.inkPrimary,
  },
  unreadDot: {
    position: 'absolute',
    top: 7,
    right: 8,
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: '#EF4444',
  },
  avatarCircle: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#7C3AED',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700',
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
    borderRadius: 999,
    paddingHorizontal: 14,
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
    borderRadius: 999,
    paddingHorizontal: 14,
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
    paddingVertical: 8,
  },
  conveyorContent: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 8,
  },
  conveyorItem: {
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 12,
    minWidth: 86,
    gap: 2,
  },
  conveyorItemActive: {
    backgroundColor: afyattudeColors.primarySoft,
  },
  conveyorGlyph: {
    fontSize: 16,
    color: afyattudeColors.inkSecondary,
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
  drawerSafe: {
    flex: 1,
    backgroundColor: afyattudeColors.primary,
  },
  drawerHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingVertical: 16,
    borderBottomWidth: 1,
    borderBottomColor: afyattudeColors.primaryHover,
  },
  brandTitle: {
    color: afyattudeColors.card,
    fontSize: 20,
    fontWeight: '700',
  },
  brandSubtitle: {
    color: afyattudeColors.primarySoft,
    fontSize: 12,
    marginTop: 2,
  },
  closeButton: {
    backgroundColor: afyattudeColors.primaryHover,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  closeButtonText: {
    color: afyattudeColors.card,
    fontSize: 13,
    fontWeight: '700',
  },
  navList: {
    flex: 1,
  },
  navListContent: {
    padding: 16,
    gap: 8,
  },
  navItem: {
    borderRadius: 10,
    paddingHorizontal: 16,
    paddingVertical: 14,
    minHeight: 48,
    justifyContent: 'center',
  },
  navItemActive: {
    backgroundColor: afyattudeColors.card,
  },
  navItemIdle: {
    backgroundColor: afyattudeColors.primaryHover,
  },
  navItemText: {
    fontSize: 15,
    fontWeight: '700',
  },
  navItemTextActive: {
    color: afyattudeColors.primary,
  },
  navItemTextIdle: {
    color: afyattudeColors.card,
  },
  drawerFooter: {
    padding: 16,
    borderTopWidth: 1,
    borderTopColor: afyattudeColors.primaryHover,
  },
  logoutButton: {
    backgroundColor: afyattudeColors.card,
    borderRadius: 10,
    paddingVertical: 12,
    alignItems: 'center',
  },
  logoutText: {
    color: afyattudeColors.primary,
    fontSize: 14,
    fontWeight: '700',
  },
});
