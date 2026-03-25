import React, { Component } from 'react'
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native'
import { AlertTriangle } from 'lucide-react-native'
import {
  C,
  BorderRadius,
  Spacing,
  FontSize,
  FontWeight,
  MonoFont
} from './Colors'
import { hapticLight } from './Utils'

interface Props {
  /** Label shown in the fallback (e.g. "DiffBlock", "FileTreeView") */
  name: string
  children: React.ReactNode
}

interface State {
  hasError: boolean
  error: Error | null
}

/**
 * Catches render errors in tool-result components (DiffBlock, FileTreeView,
 * GrepResultView, etc.) so a single bad payload doesn't nuke the whole app.
 */
export class ToolErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false, error: null }

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error }
  }

  private handleRetry = () => {
    hapticLight()
    this.setState({ hasError: false, error: null })
  }

  render() {
    if (this.state.hasError) {
      return (
        <View style={styles.container}>
          <View style={styles.header}>
            <AlertTriangle size={14} color={C.warning} />
            <Text style={styles.title}>{this.props.name} failed to render</Text>
          </View>
          {this.state.error?.message ? (
            <Text style={styles.message} numberOfLines={3}>
              {this.state.error.message}
            </Text>
          ) : null}
          <TouchableOpacity
            style={styles.retryButton}
            onPress={this.handleRetry}
            activeOpacity={0.7}
            accessibilityLabel={`Retry rendering ${this.props.name}`}
            accessibilityRole='button'
          >
            <Text style={styles.retryText}>Retry</Text>
          </TouchableOpacity>
        </View>
      )
    }

    return this.props.children
  }
}

const styles = StyleSheet.create({
  container: {
    backgroundColor: C.errorDim,
    borderRadius: BorderRadius.sm,
    borderWidth: 1,
    borderColor: 'rgba(239, 68, 68, 0.25)',
    padding: Spacing.md,
    gap: Spacing.xs
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs
  },
  title: {
    color: C.warning,
    fontSize: FontSize.sm,
    fontWeight: FontWeight.medium,
    fontFamily: MonoFont
  },
  message: {
    color: C.textMuted,
    fontSize: FontSize.xs,
    fontFamily: MonoFont,
    marginTop: 2
  },
  retryButton: {
    alignSelf: 'flex-start',
    backgroundColor: 'rgba(239, 68, 68, 0.15)',
    borderRadius: BorderRadius.xs,
    paddingHorizontal: Spacing.sm,
    paddingVertical: Spacing.xs,
    marginTop: Spacing.xs
  },
  retryText: {
    color: C.textSecondary,
    fontSize: FontSize.xs,
    fontWeight: FontWeight.medium,
    fontFamily: MonoFont
  }
})
