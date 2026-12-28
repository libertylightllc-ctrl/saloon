import { Platform, type TextStyle } from 'react-native';

/**
 * No second box inside a text field: the browser draws its own dark one there while someone types, also at width 0, so only
 * the style "none" takes it away. The field shows its own coloured ring instead. React Native's types have no "none".
 */
export const NO_OUTLINE = (Platform.OS === 'web' ? { outlineStyle: 'none' } : {}) as TextStyle;
