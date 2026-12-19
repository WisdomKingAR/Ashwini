import React from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../theme';

export type ScreenProps = {
  children: React.ReactNode;
  scroll?: boolean;
  padded?: boolean;
  /** Fixed above the scroll area, for a back bar. */
  header?: React.ReactNode;
  /** Fixed below the scroll area, for the main action. */
  footer?: React.ReactNode;
};

const MAX_WIDTH = 560;

export function Screen({ children, scroll = false, padded = true, header, footer }: ScreenProps) {
  const { colors, space } = useTheme();
  const insets = useSafeAreaInsets();
  const padding = padded ? space['4'] : 0;
  const frame = {
    paddingTop: insets.top,
    paddingBottom: insets.bottom,
    paddingLeft: insets.left,
    paddingRight: insets.right,
  };

  const inner = (
    <View style={[styles.column, { paddingHorizontal: padding, paddingVertical: padding }]}>{children}</View>
  );

  return (
    <View style={[styles.root, frame, { backgroundColor: colors.background }]}>
      {header ? (
        <View style={[styles.bar, { paddingHorizontal: space['4'], paddingVertical: space['2'], borderBottomWidth: 1, borderColor: colors.line, backgroundColor: colors.surface }]}>
          {header}
        </View>
      ) : null}
      {scroll ? (
        <ScrollView
          style={styles.scroll}
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          {inner}
        </ScrollView>
      ) : (
        inner
      )}
      {footer ? (
        <View style={[styles.bar, { padding: space['3'], borderTopWidth: 1, borderColor: colors.line, backgroundColor: colors.surface }]}>
          {footer}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  // The ScrollView must stretch to the screen. Centring it on the parent let it size to its content,
  // which on phones was wider than the screen and cut off the right side.
  root: { flex: 1 },
  scroll: { alignSelf: 'stretch' },
  scrollContent: { flexGrow: 1 },
  bar: { width: '100%', maxWidth: MAX_WIDTH, alignSelf: 'center' },
  column: { flex: 1, width: '100%', maxWidth: MAX_WIDTH, alignSelf: 'center' },
});
