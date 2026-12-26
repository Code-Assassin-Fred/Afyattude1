import { afyattudeColors } from '@afyattude/ui-tokens';
import type { ReactNode } from 'react';
import { useState } from 'react';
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
  const activeItem = navItems.find((item) => item.id === activeId) ?? navItems[0];

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel="Open navigation menu"
          onPress={() => setDrawerOpen(true)}
          style={styles.menuButton}
        >
          <Text style={styles.menuButtonText}>Menu</Text>
        </TouchableOpacity>
        <View style={styles.headerTitleWrap}>
          <Text style={styles.headerTitle} numberOfLines={1}>
            {activeItem?.label ?? portalTitle}
          </Text>
          <Text style={styles.headerSubtitle} numberOfLines={1}>
            {portalTitle}
            {userName ? ` · ${userName}` : ''}
          </Text>
        </View>
        {userRole ? (
          <View style={styles.rolePill}>
            <Text style={styles.roleText}>{userRole.toUpperCase()}</Text>
          </View>
        ) : null}
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel="Notifications"
          onPress={() =>
            Alert.alert(
              'Notifications',
              'No unread notifications. Clinician messages and released reports will appear here.',
            )
          }
          style={styles.notifButton}
        >
          <Text style={styles.notifButtonText}>Alerts</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.content}>{children}</View>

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
              <Text style={styles.brandSubtitle}>{portalTitle}</Text>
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
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: afyattudeColors.card,
    borderBottomWidth: 1,
    borderBottomColor: afyattudeColors.border,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  menuButton: {
    backgroundColor: afyattudeColors.primary,
    borderRadius: 3,
    paddingHorizontal: 12,
    paddingVertical: 8,
    minHeight: 40,
    justifyContent: 'center',
  },
  menuButtonText: {
    color: afyattudeColors.card,
    fontSize: 13,
    fontWeight: '700',
  },
  headerTitleWrap: {
    flex: 1,
  },
  headerTitle: {
    color: afyattudeColors.inkPrimary,
    fontSize: 16,
    fontWeight: '700',
  },
  headerSubtitle: {
    color: afyattudeColors.inkSecondary,
    fontSize: 12,
  },
  rolePill: {
    paddingHorizontal: 4,
    paddingVertical: 2,
  },
  roleText: {
    color: afyattudeColors.accent,
    fontSize: 10,
    fontWeight: '700',
  },
  notifButton: {
    backgroundColor: afyattudeColors.surface,
    borderWidth: 1,
    borderColor: afyattudeColors.border,
    borderRadius: 3,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  notifButtonText: {
    color: afyattudeColors.inkPrimary,
    fontSize: 12,
    fontWeight: '600',
  },
  content: {
    flex: 1,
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
