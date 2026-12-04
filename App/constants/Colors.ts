// ponytail: template default tint (#2f95dc) deleted — shared tokens are the only color source.
// Web is light-only; dark stays minimal until a dark spec exists.
import { colors } from "../../shared/design-tokens";

export default {
  light: {
    text: colors.text.primary,
    background: colors.bg.secondary,
    tint: colors.brand.solid,
    tabIconDefault: colors.text.muted,
    tabIconSelected: colors.brand.solid,
  },
  dark: {
    text: "#FFFFFF",
    background: "#000000",
    tint: colors.brand.solid,
    tabIconDefault: colors.text.muted,
    tabIconSelected: colors.brand.solid,
  },
};
