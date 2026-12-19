import React from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../theme';

export type ScreenProps = {
  children: React.ReactNode;
  scroll?: boolean;
  padded?: boolean;
};

const MAX_WIDTH = 560;

export function Screen({ children, scroll = false, padded = true }: ScreenProps) {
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
    </View>
  );
}

const styles = StyleSheet.create({
  // The ScrollView must stretch to the screen. Centring it on the parent let it size to its content,
  // which on phones was wider than the screen and cut off the right side.
  root: { flex: 1 },
  scroll: { alignSelf: 'stretch' },
  scrollContent: { flexGrow: 1 },
  column: { flex: 1, width: '100%', maxWidth: MAX_WIDTH, alignSelf: 'center' },
});
