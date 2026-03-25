import React, { useRef, useState, useCallback } from 'react'
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Modal,
  Platform
} from 'react-native'
import Reanimated, { FadeIn, FadeOut } from 'react-native-reanimated'
import { CameraView, useCameraPermissions } from 'expo-camera'
import { C } from './Colors'
import { hapticLight, hapticSuccess, hapticWarning } from './Utils'
import { Camera, Zap, ZapOff, AlertCircle } from 'lucide-react-native'
import { validateTopicKey } from './validate-topic-key'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

/** How long the "invalid QR" banner stays visible (ms). */
const SCAN_ERROR_DISPLAY_MS = 2500

interface QRScannerProps {
  visible: boolean
  onScan: (data: string) => void
  onClose: () => void
}

const SCAN_SIZE = 300
const CORNER_SIZE = 36
const CORNER_WIDTH = 3

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: C.bg
  },
  permissionContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 40
  },
  permissionIconWrap: {
    marginBottom: 16
  },
  permissionTitle: {
    fontSize: 22,
    fontWeight: '700',
    color: C.textPrimary,
    marginBottom: 8
  },
  permissionText: {
    fontSize: 14,
    color: C.textSecondary,
    textAlign: 'center',
    lineHeight: 20,
    marginBottom: 28
  },
  permissionButton: {
    backgroundColor: C.accent,
    borderRadius: 14,
    paddingVertical: 14,
    paddingHorizontal: 32,
    marginBottom: 12
  },
  permissionButtonText: {
    fontSize: 15,
    fontWeight: '700',
    color: C.bg
  },
  cancelButton: {
    paddingVertical: 12,
    paddingHorizontal: 24
  },
  cancelButtonText: {
    fontSize: 14,
    color: C.textMuted
  },
  cameraContainer: {
    flex: 1
  },
  overlay: {
    ...StyleSheet.absoluteFillObject,
    justifyContent: 'center'
  },
  overlayFill: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    alignItems: 'center',
    justifyContent: 'center'
  },
  middleRow: {
    flexDirection: 'row',
    height: SCAN_SIZE
  },
  scanWindow: {
    width: SCAN_SIZE,
    height: SCAN_SIZE,
    backgroundColor: 'transparent'
  },
  corner: {
    position: 'absolute',
    width: CORNER_SIZE,
    height: CORNER_SIZE
  },
  cornerTL: {
    top: 0,
    left: 0,
    borderTopWidth: CORNER_WIDTH,
    borderLeftWidth: CORNER_WIDTH,
    borderColor: C.accent
  },
  cornerTR: {
    top: 0,
    right: 0,
    borderTopWidth: CORNER_WIDTH,
    borderRightWidth: CORNER_WIDTH,
    borderColor: C.accent
  },
  cornerBL: {
    bottom: 0,
    left: 0,
    borderBottomWidth: CORNER_WIDTH,
    borderLeftWidth: CORNER_WIDTH,
    borderColor: C.accent
  },
  cornerBR: {
    bottom: 0,
    right: 0,
    borderBottomWidth: CORNER_WIDTH,
    borderRightWidth: CORNER_WIDTH,
    borderColor: C.accent
  },
  scanHint: {
    fontSize: 14,
    color: C.textSecondary,
    marginTop: 24,
    letterSpacing: 0.3
  },
  scanErrorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 14,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 12,
    backgroundColor: C.errorDim,
    borderWidth: 1,
    borderColor: C.error + '44'
  },
  scanErrorText: {
    fontSize: 13,
    color: C.error,
    fontWeight: '500',
    letterSpacing: 0.2
  },
  bottomBar: {
    position: 'absolute',
    bottom: Platform.OS === 'ios' ? 50 : 30,
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16
  },
  torchBtn: {
    backgroundColor: 'rgba(0, 0, 0, 0.7)',
    borderRadius: 22,
    padding: 14,
    borderWidth: 1,
    borderColor: C.border
  },
  torchBtnActive: {
    backgroundColor: 'rgba(99, 102, 241, 0.3)',
    borderColor: C.accent
  },
  closeBtnWrap: {
    backgroundColor: 'rgba(0, 0, 0, 0.7)',
    borderRadius: 22,
    paddingVertical: 14,
    paddingHorizontal: 40,
    borderWidth: 1,
    borderColor: C.border
  },
  closeBtnText: {
    fontSize: 15,
    fontWeight: '600',
    color: C.textPrimary,
    letterSpacing: 0.3
  }
})

export function QRScanner({
  visible,
  onScan,
  onClose
}: QRScannerProps): React.JSX.Element {
  const [permission, requestPermission] = useCameraPermissions()
  const [scanned, setScanned] = useState(false)
  const scannedRef = useRef(false)
  const [torch, setTorch] = useState(false)
  const [scanError, setScanError] = useState(false)
  const scanErrorTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const insets = useSafeAreaInsets()

  const showScanError = useCallback(() => {
    // Clear any existing timer so rapid scans restart the dismiss countdown
    if (scanErrorTimerRef.current) clearTimeout(scanErrorTimerRef.current)
    setScanError(true)
    scanErrorTimerRef.current = setTimeout(() => {
      setScanError(false)
      scanErrorTimerRef.current = null
    }, SCAN_ERROR_DISPLAY_MS)
  }, [])

  const handleBarCodeScanned = useCallback(
    ({ data }: { data: string }) => {
      if (scannedRef.current) return
      const result = validateTopicKey(data)
      if (result.valid && result.hex) {
        scannedRef.current = true
        setScanned(true)
        hapticSuccess()
        onScan(result.hex)
      } else {
        // Bad payload — buzz + show brief error so user knows why it didn't connect
        hapticWarning()
        showScanError()
      }
    },
    [onScan, showScanError]
  )

  const handleClose = () => {
    hapticLight()
    if (scanErrorTimerRef.current) clearTimeout(scanErrorTimerRef.current)
    scannedRef.current = false
    setScanned(false)
    setScanError(false)
    setTorch(false)
    onClose()
  }

  return (
    <Modal visible={visible} animationType='slide' onRequestClose={handleClose}>
      <View
        style={[
          styles.container,
          { paddingBottom: Math.max(insets.bottom, 16) }
        ]}
      >
        {!permission?.granted ? (
          <View style={styles.permissionContainer}>
            <View style={styles.permissionIconWrap}>
              <Camera size={48} color={C.textSecondary} strokeWidth={1.5} />
            </View>
            <Text style={styles.permissionTitle}>Camera Access</Text>
            <Text style={styles.permissionText}>
              Mia needs camera access to scan{'\n'}QR codes for P2P connection.
            </Text>
            <TouchableOpacity
              style={styles.permissionButton}
              onPress={() => {
                hapticLight()
                requestPermission()
              }}
              activeOpacity={0.7}
              accessible={true}
              accessibilityLabel='Grant camera permission'
              accessibilityHint='Allows Mia to scan QR codes for P2P connections'
              accessibilityRole='button'
            >
              <Text style={styles.permissionButtonText}>Grant Permission</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.cancelButton}
              onPress={handleClose}
              activeOpacity={0.7}
              accessible={true}
              accessibilityLabel='Cancel QR scanning'
              accessibilityRole='button'
            >
              <Text style={styles.cancelButtonText}>Cancel</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <View style={styles.cameraContainer}>
            <CameraView
              style={StyleSheet.absoluteFillObject}
              barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
              onBarcodeScanned={scanned ? undefined : handleBarCodeScanned}
              enableTorch={torch}
            />

            {/* Overlay */}
            <View style={styles.overlay}>
              {/* Top */}
              <View style={styles.overlayFill} />

              {/* Middle row with window */}
              <View style={styles.middleRow}>
                <View style={styles.overlayFill} />
                <View style={styles.scanWindow}>
                  {/* Corner markers */}
                  <View style={[styles.corner, styles.cornerTL]} />
                  <View style={[styles.corner, styles.cornerTR]} />
                  <View style={[styles.corner, styles.cornerBL]} />
                  <View style={[styles.corner, styles.cornerBR]} />
                </View>
                <View style={styles.overlayFill} />
              </View>

              {/* Bottom */}
              <View style={styles.overlayFill}>
                <Text style={styles.scanHint}>Point at a Mia P2P QR code</Text>
                {scanError && (
                  <Reanimated.View
                    entering={FadeIn.duration(200)}
                    exiting={FadeOut.duration(300)}
                    style={styles.scanErrorBanner}
                  >
                    <AlertCircle size={14} color={C.error} strokeWidth={2} />
                    <Text style={styles.scanErrorText}>
                      Not a valid Mia connection key
                    </Text>
                  </Reanimated.View>
                )}
              </View>
            </View>

            {/* Bottom controls */}
            <View style={styles.bottomBar}>
              <TouchableOpacity
                style={[styles.torchBtn, torch && styles.torchBtnActive]}
                onPress={() => {
                  hapticLight()
                  setTorch((t) => !t)
                }}
                activeOpacity={0.7}
                accessible={true}
                accessibilityLabel={
                  torch ? 'Turn off flashlight' : 'Turn on flashlight'
                }
                accessibilityHint='Helps scan QR codes in low light'
                accessibilityRole='button'
                accessibilityState={{ checked: torch }}
              >
                {torch ? (
                  <Zap size={20} color={C.accent} />
                ) : (
                  <ZapOff size={20} color={C.textSecondary} />
                )}
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.closeBtnWrap}
                onPress={handleClose}
                activeOpacity={0.7}
                accessible={true}
                accessibilityLabel='Close QR scanner'
                accessibilityRole='button'
              >
                <Text style={styles.closeBtnText}>Cancel</Text>
              </TouchableOpacity>
            </View>
          </View>
        )}
      </View>
    </Modal>
  )
}
