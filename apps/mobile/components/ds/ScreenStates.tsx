import { colors } from "@sportsapp/ui-tokens";
import React from "react";
import { Modal, Pressable, StyleSheet, Text, View } from "react-native";

import { shadows } from "./shadows";

export function OfflineBanner({ isOffline }: { isOffline: boolean }) {
  if (!isOffline) return null;
  return (
    <View style={styles.offlineBanner}>
      <Text style={styles.offlineText}>No internet connection. Changes will sync when online.</Text>
    </View>
  );
}

export function MaintenanceScreen({ isMaintenance }: { isMaintenance: boolean }) {
  if (!isMaintenance) return null;
  return (
    <View style={styles.fullscreenCenter}>
      <Text style={styles.title}>System Maintenance</Text>
      <Text style={styles.subtitle}>
        Rally is currently undergoing scheduled maintenance. Please check back shortly.
      </Text>
    </View>
  );
}

export function ForcedUpdateModal({
  visible,
  onUpdatePress,
}: {
  visible: boolean;
  onUpdatePress: () => void;
}) {
  return (
    <Modal visible={visible} transparent animationType="fade">
      <View style={styles.modalOverlay}>
        <View style={styles.modalCard}>
          <Text style={styles.title}>Update Required</Text>
          <Text style={styles.subtitle}>
            A newer version of Rally is required to continue playing. Please update the app.
          </Text>
          <Pressable style={styles.updateButton} onPress={onUpdatePress}>
            <Text style={styles.updateButtonText}>Update Now</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  offlineBanner: {
    backgroundColor: colors.feedback.danger[500],
    paddingVertical: 8,
    paddingHorizontal: 16,
    alignItems: "center",
  },
  offlineText: {
    color: "#FFFFFF",
    fontSize: 13,
    fontFamily: "Manrope_600SemiBold",
  },
  fullscreenCenter: {
    flex: 1,
    backgroundColor: colors.surface.page,
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
  },
  title: {
    fontSize: 22,
    fontFamily: "Manrope_700Bold",
    color: colors.ink.primary,
    marginBottom: 8,
    textAlign: "center",
  },
  subtitle: {
    fontSize: 15,
    color: colors.ink.secondary,
    textAlign: "center",
    lineHeight: 22,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(17,17,19,0.48)",
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
  },
  modalCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 24,
    borderCurve: "continuous",
    padding: 24,
    width: "100%",
    maxWidth: 360,
    alignItems: "center",
    boxShadow: shadows.raised,
  },
  updateButton: {
    backgroundColor: colors.brand.obsidian[800],
    borderRadius: 9999,
    paddingVertical: 14,
    paddingHorizontal: 24,
    marginTop: 20,
    width: "100%",
    alignItems: "center",
    boxShadow: shadows.obsidian,
  },
  updateButtonText: {
    color: "#FFFFFF",
    fontSize: 16,
    fontFamily: "Manrope_700Bold",
  },
});
