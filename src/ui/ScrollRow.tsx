import { Children, useEffect, useImperativeHandle, useRef, useState, type ReactNode, type Ref } from 'react';
import { useTranslation } from 'react-i18next';
import { Animated, Platform, Pressable, ScrollView, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { tapTarget, useIsRTL, useTheme } from '@/theme';

import { Icon } from './Icon';
import { useOnBand } from './layoutContext';
import { useWide } from './layoutSize';
import { ARROW, EDGE, FADE, more, reveal, revealWhole, settle, step, stepWhole, type RowSize } from './scrollMath';

/** For something dragged over the row (a booking on the calendar): held at an edge, the row moves on. */
export interface RowMover {
  /** How far the row has moved from its start. */
  at: () => number;
  /** The edge this place on the screen is at, if there is more on that side. */
  edge: (x: number) => 1 | -1 | 0;
  /** On by one whole column, at once. */
  by: (way: 1 | -1) => void;
}

export interface ScrollRowProps {
  children: ReactNode;
  /** The number of the chosen item (from 0): it is always brought fully into view. */
  chosen?: number;
  contentContainerStyle?: StyleProp<ViewStyle>;
  style?: StyleProp<ViewStyle>;
  /** Tall content (a table, the calendar): the arrows start beside its first line, this high, and stay in view below it. */
  headHeight?: number;
  /** The first part this wide stays in place (the calendar's times): the content moves it along with `moved`. */
  pinned?: { width: number; moved: Animated.Value };
  /** A table's column width: it stops at whole columns only, and its arrows stand in its head (`headHeight`, `pinned`). */
  whole?: number;
  mover?: Ref<RowMover>;
  /** Where it opens, once: this part of the row (after the part that stays in place) is in full view. */
  opensAt?: { start: number; width: number };
  /** Takes all the height there is (the calendar). */
  fills?: boolean;
  /** Tabs and names: on a tablet or computer they go onto a second line instead of scrolling. */
  wraps?: boolean;
  /** A row of days (owner, 28 Dec 2026): the arrows have their own space beside the row, so not even a wrong one covers a day. */
  beside?: boolean;
  accessibilityRole?: 'tablist';
  testID?: string;
}

const WEB = Platform.OS === 'web';
/** The arrow at the end of a table's head stands this far from its edge. */
const INSET = 6;
/** When the row reads its real place, in milliseconds after a change. */
const CHECKS = [250, 1000];
/** And as long as it is on the page, this often. */
const EVERY = 1000;
/** A tapped arrow that has not moved the row by now moves it at once, without the smooth slide. */
const SLIDE = 500;
/** So long after the last movement a table has come to rest. */
const REST = 180;
/** This near an edge something dragged moves the row on. */
const HOLD = 44;

/**
 * Everything that scrolls sideways (owner's layout brief, 28 Dec 2026): a round arrow on each side that has more, with a
 * soft fade. The row fades out before the arrow, so the arrow never covers a word or a button. A tap moves the row.
 */
export function ScrollRow({ children, chosen, contentContainerStyle, style, headHeight, pinned, whole, mover, opensAt, fills, wraps, beside, accessibilityRole, testID }: ScrollRowProps) {
  const rtl = useIsRTL();
  const wide = useWide();
  const scroller = useRef<ScrollView>(null);
  const [size, setSize] = useState<RowSize>({ at: 0, view: 0, whole: 0 });
  const [boxes, setBoxes] = useState<Record<number, { x: number; width: number }>>({});
  const [presses, setPresses] = useState(0);
  // The whole place of the row, arrows included: whether they need a space must not depend on the space they take.
  const [place, setPlace] = useState(0);
  const spaces = beside === true && place > 0 && size.whole - place > 2;
  const shown = useRef<number>(undefined);
  const sides = more(size);
  const page = { ...size, view: size.view - (pinned?.width ?? 0), whole: size.whole - (pinned?.width ?? 0) };

  // Right to left, a browser counts from 0 down; a phone counts from the left edge.
  const fromStart = (x: number, s: RowSize) => (WEB ? Math.abs(x) : rtl ? Math.max(0, s.whole - s.view - x) : x);
  // A new size (a turned phone, a resized window) can put the row back at its start without telling: read where it is.
  const whereNow = (s: RowSize) => {
    const node = WEB ? (scroller.current?.getScrollableNode() as { scrollLeft?: number } | null | undefined) : null;
    return typeof node?.scrollLeft === 'number' ? Math.abs(node.scrollLeft) : s.at;
  };
  const go = (at: number, animated = true) =>
    scroller.current?.scrollTo({ x: rtl ? (WEB ? -at : size.whole - size.view - at) : at, animated });

  const press = (way: 1 | -1) => {
    const at = whereNow(size);
    setSize((s) => ({ ...s, at }));
    setPresses((n) => n + 1);
    const to = whole ? stepWhole({ ...page, at }, whole, way) : step({ ...page, at }, way);
    go(to);
    clearTimeout(slide.current);
    if (WEB && to !== at) slide.current = setTimeout(() => Math.abs(whereNow(size) - at) < 1 && go(to, false), SLIDE);
  };
  const slide = useRef<ReturnType<typeof setTimeout>>(undefined);
  // A table moved by hand comes to rest at a whole column.
  const rest = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(
    () => () => {
      clearTimeout(slide.current);
      clearTimeout(rest.current);
    },
    [],
  );
  const comeToRest = () => {
    if (!whole) return;
    clearTimeout(rest.current);
    rest.current = setTimeout(() => {
      const at = whereNow(size);
      const to = settle({ ...page, at }, whole);
      if (Math.abs(to - at) > 1) go(to);
    }, REST);
  };
  // Another width (a resized window) keeps whole columns too.
  useEffect(() => {
    if (!whole || size.view === 0 || size.whole === 0) return;
    const at = whereNow(size);
    const to = settle({ ...page, at }, whole);
    if (Math.abs(to - at) > 1) go(to, false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [whole, size.view, size.whole]);

  useImperativeHandle(mover, () => ({
    at: () => whereNow(size),
    edge: (x) => {
      const node = WEB ? (scroller.current?.getScrollableNode() as HTMLElement | null | undefined) : null;
      if (!node) return 0;
      const place = node.getBoundingClientRect();
      const [fromLeft, fromRight] = [x - place.left, place.right - x];
      const more_ = more({ ...size, at: whereNow(size) });
      if (more_.before && (rtl ? fromRight : fromLeft) < (pinned?.width ?? 0) + HOLD) return -1;
      return more_.after && (rtl ? fromLeft : fromRight) < HOLD ? 1 : 0;
    },
    by: (way) => {
      if (!whole) return;
      const at = settle({ ...page, at: whereNow(size) }, whole);
      go(settle({ ...page, at: at + way * whole }, whole), false);
    },
  }));

  const box = chosen === undefined ? undefined : boxes[chosen];
  const start = box ? (rtl ? size.whole - box.x - box.width : box.x) : undefined;
  useEffect(() => {
    if (start === undefined || !box || size.view === 0 || size.whole === 0) return;
    const to = reveal(size, start, box.width);
    // It slides only to another choice; when it opens or is laid out anew it is there at once.
    if (to !== size.at) go(to, shown.current !== undefined && shown.current !== chosen);
    shown.current = chosen;
    // Only when another item is chosen or the row is laid out anew, never while someone scrolls it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chosen, start, box?.width, size.view, size.whole]);

  const opened = useRef(false);
  useEffect(() => {
    if (!opensAt || opened.current || size.view === 0 || size.whole === 0) return;
    opened.current = true;
    const to = whole ? revealWhole(page, whole, opensAt.start, opensAt.width) : reveal(page, opensAt.start, opensAt.width);
    if (to !== size.at) go(to, false);
    // Only when it opens: after that the row stays where someone put it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [size.view, size.whole]);

  // A safeguard (28 Dec 2026): on a test computer, three times in some thousand, the arrows did not match the row, and the
  // cause was not found. So the arrows do not only trust what the browser tells: the row reads where it really is soon after
  // loading, a new size, another choice or a tap on an arrow, and then every second.
  const overflows = size.view > 0 && size.whole - size.view > 2;
  useEffect(() => {
    if (!WEB || !overflows) return;
    const check = () => {
      if (document.hidden) return;
      const at = whereNow(size);
      pinned?.moved.setValue(at * (rtl ? -1 : 1));
      setSize((s) => (Math.abs(s.at - at) < 1 ? s : { ...s, at }));
    };
    const timers = CHECKS.map((ms) => setTimeout(check, ms));
    const always = setInterval(check, EVERY);
    return () => {
      timers.forEach(clearTimeout);
      clearInterval(always);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chosen, start, overflows, size.view, size.whole, presses, rtl]);

  // The keyboard moves on to something in the row: the browser is content when it shows under an arrow, so the row moves on
  // by itself. Not for a finger or a mouse: the row must stay still under a tap.
  const keyboardOn = (target: unknown) => {
    const row = scroller.current?.getScrollableNode() as HTMLElement | null | undefined;
    const item = target as HTMLElement;
    if (!row || item === row || !row.contains(item) || !item.matches(':focus-visible')) return;
    const [seen, own] = [row.getBoundingClientRect(), item.getBoundingClientRect()];
    const at = Math.abs(row.scrollLeft);
    const itemStart = at + (rtl ? seen.right - own.right : own.left - seen.left) - (pinned?.width ?? 0);
    const to = whole ? revealWhole({ ...page, at }, whole, itemStart, own.width) : reveal({ ...page, at }, itemStart, own.width);
    if (to !== at) go(to, false);
  };

  if (wraps && wide) {
    return (
      <View style={[styles.wrap, contentContainerStyle, style]} accessibilityRole={accessibilityRole} testID={testID}>
        {children}
      </View>
    );
  }

  const before = sides.before ? <Arrow side="before" headHeight={headHeight} from={whole && pinned ? (pinned.width - ARROW) / 2 : pinned?.width} onPress={() => press(-1)} /> : null;
  const after = sides.after ? <Arrow side="after" headHeight={headHeight} from={whole ? INSET : 0} onPress={() => press(1)} /> : null;
  return (
    <View
      style={[styles.root, beside && styles.beside, style]}
      onLayout={beside ? (e) => setPlace(e.nativeEvent.layout.width) : undefined}
      {...(WEB ? { onFocus: (e: { target: unknown }) => keyboardOn(e.target) } : null)}
    >
      {spaces ? <View style={styles.space}>{before}</View> : null}
      <ScrollView
        ref={scroller}
        horizontal
        showsHorizontalScrollIndicator={false}
        style={[fills || beside ? styles.fills : styles.scroller, WEB && !whole && (sides.before || sides.after) ? fade(sides, rtl, pinned?.width ?? 0, beside ? 0 : EDGE) : null, WEB ? clear(rtl, pinned?.width ?? 0, whole ? 0 : EDGE + FADE) : null]}
        contentContainerStyle={contentContainerStyle}
        onLayout={(e) => {
          const view = e.nativeEvent.layout.width;
          setSize((s) => ({ ...s, at: whereNow(s), view }));
        }}
        onContentSizeChange={(whole) => setSize((s) => ({ ...s, at: whereNow(s), whole }))}
        onScroll={(e) => {
          const x = e.nativeEvent.contentOffset.x;
          pinned?.moved.setValue(fromStart(x, size) * (rtl ? -1 : 1));
          setSize((s) => ({ ...s, at: fromStart(x, s) }));
          comeToRest();
        }}
        scrollEventThrottle={pinned ? 1 : 32}
        accessibilityRole={accessibilityRole}
        testID={testID}
      >
        {chosen === undefined
          ? children
          : Children.toArray(children).map((child, i) => (
              <View
                key={i}
                onLayout={(e) => {
                  const { x, width } = e.nativeEvent.layout;
                  setBoxes((b) => (b[i]?.x === x && b[i]?.width === width ? b : { ...b, [i]: { x, width } }));
                }}
              >
                {child}
              </View>
            ))}
      </ScrollView>
      {spaces ? <View style={styles.space}>{after}</View> : null}
      {beside ? null : before}
      {beside ? null : after}
    </View>
  );
}

/** The salon look's main colour with a white arrow; the icon turns round by itself right to left. */
function Arrow({ side, headHeight, from = 0, onPress }: { side: 'before' | 'after'; headHeight?: number; from?: number; onPress: () => void }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const onBand = useOnBand();
  return (
    <View
      pointerEvents="box-none"
      style={[styles.edge, side === 'before' ? { start: from } : { end: from }, headHeight ? { justifyContent: 'flex-start', paddingTop: (headHeight - ARROW) / 2 } : null]}
    >
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={t(side === 'before' ? 'common.scrollBack' : 'common.scrollMore')}
        hitSlop={(tapTarget - ARROW) / 2}
        style={({ pressed }) => [
          styles.arrow,
          { backgroundColor: colors.primary500 },
          headHeight && WEB ? (styles.follows as ViewStyle) : null,
          onBand && { borderWidth: 1.5, borderColor: colors.onHeader },
          pressed && styles.pressed,
        ]}
        testID={`scroll-${side}`}
      >
        <Icon name={side === 'before' ? 'chevronLeft' : 'chevronRight'} size={18} color={colors.onAccent} />
      </Pressable>
    </View>
  );
}

/** The row itself fades out towards the arrow, on any background; the part that stays in place does not. */
function fade(sides: { before: boolean; after: boolean }, rtl: boolean, pinned: number, edge: number): ViewStyle {
  const before = sides.before ? `#000 ${pinned}px, transparent ${pinned}px, transparent ${pinned + edge}px, #000 ${pinned + edge + FADE}px` : '#000 0px';
  const after = sides.after ? `#000 calc(100% - ${edge + FADE}px), transparent calc(100% - ${edge}px)` : '#000 100%';
  const mask = `linear-gradient(to ${rtl ? 'left' : 'right'}, ${before}, ${after})`;
  return { maskImage: mask, WebkitMaskImage: mask } as ViewStyle;
}

/** What the browser brings into view by itself (a search in the page) stops beside the arrow, never under it. */
function clear(rtl: boolean, pinned: number, end: number): ViewStyle {
  const start = pinned + end;
  return { scrollPaddingLeft: rtl ? end : start, scrollPaddingRight: rtl ? start : end } as ViewStyle;
}

const styles = StyleSheet.create({
  root: { position: 'relative' },
  beside: { flexDirection: 'row' },
  space: { width: EDGE },
  scroller: { flexGrow: 0 },
  fills: { flex: 1 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap' },
  edge: { position: 'absolute', top: 0, bottom: 0, width: ARROW, justifyContent: 'center' },
  follows: { position: 'sticky', top: 12 } as unknown as ViewStyle,
  arrow: { width: ARROW, height: ARROW, borderRadius: ARROW / 2, alignItems: 'center', justifyContent: 'center' },
  pressed: { opacity: 0.7 },
});
