import { BentoGrid, ChapterSkeleton } from "@/src/components";
import { useAppTheme } from "@/src/contexts/ThemeContext";
import {
    BIBLE_BOOKS,
    BIBLE_COLLECTIONS,
    BIBLE_VERSIONS,
    BibleBook,
    BibleVersion,
    ChapterVerse,
    downloadVersion,
    fetchChapter,
    getChosenVersion,
    OnlineChapterError,
    saveReadingPosition,
    setChosenVersion,
} from "@/src/services/bible";
import { useOnline } from "@/src/services/offline";
import {
    addBookmark,
    bookmarkId,
    formatVerseNumbers,
    loadBookmarks,
} from "@/src/services/bookmarks";
import {
    loadHighlights,
    loadUnderlines,
    onMarksSynced,
    setHighlights as saveHighlights,
    setUnderlines,
    syncVerseMarks,
} from "@/src/services/verseMarks";
import { auth } from "@/src/services/firebase";
import { useChapterWatering } from "@/src/features/garden/useChapterWatering";
import { withTimeout } from "@/src/utils/withTimeout";
import {
  ShareImageSheet,
  ShareImageTarget,
} from "@/src/features/shareImage/ShareImageSheet";
import { BookGuideSheet } from "@/src/features/bible/BookGuideSheet";
import { BOOK_GUIDES } from "@/src/constants/bibleGuide";
import {
  ShareTarget,
  ShareWithConnectionsModal,
} from "@/src/features/connections/ShareWithConnections";
import {
  chapterKey,
  formatReading,
  getPlan,
  loadPlanProgress,
  PlanChapter,
  planSchedule,
  recordChapterRead,
} from "@/src/services/readingPlans";
import { ChapterSwipe } from "@/src/features/bible/ChapterSwipe";
import {
  ChapterFooterNav,
  PlanDayEndCard,
} from "@/src/features/bible/ChapterNav";
import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import {
    AppState,
    BackHandler,
    Platform,
    ScrollView,
    SectionList,
    Text,
    TouchableOpacity,
    useWindowDimensions,
    View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import {
  BookContents,
  ChapterContents,
} from "@/src/features/bible/BookContents";
import {
  BOOK_MAX_WIDTH,
  BOOK_SIDE_PADDING,
  BookSpread,
} from "@/src/features/bible/BookSpread";
import { HighlightedVerseText } from "@/src/features/bible/HighlightedVerseText";
import {
  CalendarDayBanner,
  ChapterSearchBar,
  ContextBanner,
} from "@/src/features/bible/ReaderBanners";
import { ReaderHeader } from "@/src/features/bible/ReaderHeader";
import { HIGHLIGHT_COLORS } from "@/src/features/bible/readerConstants";
import { SelectionBar } from "@/src/features/bible/SelectionBar";
import { VersionNotice } from "@/src/features/bible/VersionNotice";
import { VersionPicker } from "@/src/features/bible/VersionPicker";
import { ReaderTextSheet } from "@/src/features/bible/ReaderTextSheet";
import { useReaderText } from "@/src/features/bible/useReaderText";
import { readerTextStyle } from "@/src/utils/readerText";
import { BookmarkConfirm, VerseDrawer } from "@/src/features/bible/VerseDrawer";
import { styles } from "@/src/styles/bible-browser.styles";
import { isDarkColor } from "@/src/utils/highlightStyle";
import { dateKeyOf } from "@/src/utils/dateKey";
import {
    SIDEBAR_WIDTH,
    useIsDesktop,
    useIsTablet,
    useListPaddingH,
} from "@/src/utils/responsive";

type Screen = "books" | "chapters" | "verses";

/** Verses shaded around a "Read in context" verse (3 either side). */
const CONTEXT_SPAN = 3;

/** Two taps on a verse within this many ms open the verse panel. */
const DOUBLE_TAP_MS = 260;

/** How long opening a chapter waits for the Firestore bookmark list. */
const BOOKMARKS_WAIT_MS = 2500;
/** From this width the reader's header has room for the text button. */
const TEXT_BUTTON_MIN_WIDTH = 600;

/** The plan day a chapter was opened from, if the params name a valid one. */
function planFromParams(
  at: string | undefined,
  planId: string | undefined,
  day: string | undefined,
): { at: string | undefined; planId: string | null; day: number } {
  const d = day ? parseInt(day, 10) : NaN;
  const plan = planId ? getPlan(planId) : undefined;
  return plan && !isNaN(d) && d >= 0 && d < plan.days
    ? { at, planId: plan.id, day: d }
    : { at, planId: null, day: 0 };
}

export default function BibleBrowser() {
  const router = useRouter();
  const online = useOnline();
  const {
    collectionId,
    bookId,
    chapter: chapterParam,
    verse: verseParam,
    verses: versesParam,
    context: contextParam,
    highlight: highlightParam,
    underline: underlineParam,
    pickMode,
    pickTarget,
    forDate: forDateParam,
    forDateId,
    returnTo,
    plan: planParam,
    day: dayParam,
    at: openedAt,
  } = useLocalSearchParams<{
    collectionId?: string;
    bookId?: string;
    chapter?: string;
    verse?: string;
    verses?: string; // "16,17,18" when opening a multi-verse bookmark
    context?: string; // "1" = show the verse(s) in context (see contextHref)
    highlight?: string;
    underline?: string;
    pickMode?: string; // "verse" when opened from CalendarWidget
    pickTarget?: string; // "day" | "series"
    forDate?: string; // "YYYY-MM-DD" when opened from a Growth calendar day
    forDateId?: string; // changes per calendar tap
    returnTo?: string; // screen to go back to, e.g. a reading plan
    plan?: string; // reading plan id, when opened from a plan's day
    day?: string; // that plan day (0-based)
    at?: string; // changes per tap, so re-opening the same chapter re-fires
  }>();

  // Reading plan day being read: swipes follow its chapters, then show the
  // day's end. Re-read from the params on every tap from the plan; "Continue
  // to Day N" moves it on. State derived from params, updated during render.
  const [planRead, setPlanRead] = useState(() =>
    planFromParams(openedAt, planParam, dayParam),
  );
  if (planRead.at !== openedAt) {
    setPlanRead(planFromParams(openedAt, planParam, dayParam));
  }
  // Past the day's last chapter: the day-end card shows instead of verses
  const [planEnd, setPlanEnd] = useState(false);
  // Chapters of the day not opened yet (day-end card); null while loading
  const [planMissing, setPlanMissing] = useState<PlanChapter[] | null>(null);

  // Calendar day the next bookmark is for (set from Growth's calendar).
  // Re-armed whenever a new forDateId arrives; cleared after one bookmark or
  // when dismissed. State derived from params, updated during render.
  const [planFor, setPlanFor] = useState({
    id: forDateId,
    date: forDateId ? (forDateParam ?? null) : null,
  });
  if (planFor.id !== forDateId) {
    setPlanFor({
      id: forDateId,
      date: forDateId ? (forDateParam ?? null) : null,
    });
  }
  const pendingForDate = planFor.date;
  // Today's date, to label a calendar-day banner "Planning" (a future day)
  // or "Bookmarking". Read once rather than on every render.
  const [todayKey] = useState(() => dateKeyOf(Date.now()));
  const clearPendingForDate = () => setPlanFor((p) => ({ ...p, date: null }));

  const isPickMode = pickMode === "verse";
  const { theme } = useAppTheme();
  const uid = auth.currentUser?.uid ?? "";

  const activeCollection = collectionId
    ? (BIBLE_COLLECTIONS.find((c) => c.id === collectionId) ?? null)
    : null;
  const visibleBooks = activeCollection
    ? BIBLE_BOOKS.filter((b) => activeCollection.bookIds.includes(b.id))
    : BIBLE_BOOKS;

  const [screen, setScreen] = useState<Screen>("books");
  const [book, setBook] = useState<BibleBook | null>(null);
  const [chapter, setChapter] = useState<number | null>(null);
  // Staying on a chapter for 30 seconds waters the devo plant
  useChapterWatering(
    uid,
    book?.id ?? null,
    // Only while the chapter text is open, not the chapter list
    screen === "verses" ? chapter : null,
  );
  const [verses, setVerses] = useState<ChapterVerse[]>([]);
  const [loading, setLoading] = useState(false);
  // false, or why the chapter didn't load ("offline" only for online versions)
  const [error, setError] = useState<false | "offline" | "unavailable">(false);
  const [version, setVersion] = useState<BibleVersion>(BIBLE_VERSIONS[0]);
  // Start in the version last used on this device
  useEffect(() => {
    getChosenVersion().then(setVersion);
  }, []);
  const [pickerVisible, setPickerVisible] = useState(false);
  // Text size and line spacing, chosen in the reader
  const [readerText, setReaderText] = useReaderText();
  const [textSheetVisible, setTextSheetVisible] = useState(false);
  // Phones have no room for a text button beside the title, so the option
  // sits in the version sheet there
  const textInHeader = useWindowDimensions().width >= TEXT_BUTTON_MIN_WIDTH;
  const openText =
    screen === "verses" ? () => setTextSheetVisible(true) : null;
  const [highlights, setHighlights] = useState<Map<string, string>>(new Map());
  const [bookmarked, setBookmarked] = useState<Set<string>>(new Set());
  const [journaled, setJournaled] = useState<Set<string>>(new Set());
  // Temporary underline (arriving from Concordance); cleared on navigation
  const [underlined, setUnderlined] = useState<Set<string>>(new Set());
  // "Read in context": verse(s) to mark, with the verses around them shaded.
  // Only shown on screen; nothing is saved.
  const [contextVerses, setContextVerses] = useState<number[] | null>(null);
  const [bookGuideOpen, setBookGuideOpen] = useState(false);
  // Underlines the user saved from the drawer; kept until they remove them
  const [savedUnderlines, setSavedUnderlines] = useState<Set<string>>(
    new Set(),
  );
  const savedUnderlinesRef = useRef(savedUnderlines);
  const latestChapter = useRef(0);
  const [bookmarkConfirm, setBookmarkConfirm] = useState<string | null>(null);
  const [drawerVerse, setDrawerVerse] = useState<ChapterVerse | null>(null);
  // Select mode: verse numbers picked to bookmark / highlight / journal as one.
  // null = not selecting.
  const [selection, setSelection] = useState<number[] | null>(null);
  // Verse(s) being shared with Brethren
  const [shareTarget, setShareTarget] = useState<ShareTarget | null>(null);
  // Verse(s) being shared as an image (or text) to social media
  const [imageShare, setImageShare] = useState<ShareImageTarget | null>(null);
  const [searchVisible, setSearchVisible] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const confirmTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  // A first tap waiting to see if a second one follows (double tap)
  const pendingTap = useRef<{
    verse: number;
    timer: ReturnType<typeof setTimeout>;
    run: () => void;
  } | null>(null);
  const scrollViewRef = useRef<ScrollView>(null);
  const verseOffsets = useRef<Map<number, number>>(new Map());
  // Desktop book view: verse to open the spread at ("end" = last spread)
  const [focusVerse, setFocusVerse] = useState<number | "end" | null>(null);
  const isDesktop = useIsDesktop();
  const isTablet = useIsTablet();
  const padH = useListPaddingH();
  const { width: windowWidth } = useWindowDimensions();
  // Desktop chapter view: left/right inset of the book, so the header and
  // search bar line up with its edges
  const bookInset =
    Math.max(0, windowWidth - SIDEBAR_WIDTH - BOOK_MAX_WIDTH) / 2 +
    BOOK_SIDE_PADDING;
  // Desktop: book list, chapter picker and reader all use the book frame
  const bookAligned = isDesktop;

  function handleSearchChange(text: string) {
    setSearchQuery(text);
    // Book view: open the spread holding the first match
    const q = text.trim().toLowerCase();
    if (!q) return;
    // Searching clears the underlines (e.g. from Concordance)
    setUnderlined(new Set());
    const hit = verses.find((v) => v.text.toLowerCase().includes(q));
    if (hit) setFocusVerse(hit.verse);
  }

  function goBack() {
    setUnderlined(new Set()); // Clear temporary underlines when navigating
    setSelection(null);
    setContextVerses(null);
    if (returnTo) {
      // Opened from another screen (e.g. a reading plan): go straight back
      // there, not up through the chapter list or to the first tab
      router.navigate(returnTo as never);
    } else if (screen === "verses") {
      setScreen("chapters");
      setVerses([]);
      setSearchVisible(false);
      setSearchQuery("");
    } else if (screen === "chapters") {
      setScreen("books");
      setBook(null);
    } else router.back();
  }

  // Android back button follows the same rule when there's a screen to return to
  useFocusEffect(
    useCallback(() => {
      if (!returnTo) return;
      const sub = BackHandler.addEventListener("hardwareBackPress", () => {
        router.navigate(returnTo as never);
        return true;
      });
      return () => sub.remove();
    }, [returnTo, router]),
  );

  // Show marks as they arrive from the server, and look for newer ones when
  // the app comes back to the front (say, after reading on another device)
  useEffect(() => {
    const unsubscribe = onMarksSynced(async () => {
      const [saved, underlines] = await Promise.all([
        loadHighlights(),
        loadUnderlines(),
      ]);
      savedUnderlinesRef.current = underlines;
      setSavedUnderlines(underlines);
      setHighlights(saved);
    });
    const appState = AppState.addEventListener("change", (state) => {
      if (state === "active") syncVerseMarks(book?.id);
    });
    return () => {
      unsubscribe();
      appState.remove();
    };
  }, [book?.id]);

  /** Stable key identifying a verse independent of translation. */
  function verseKey(bookId: string, ch: number, verseNum: number) {
    return `${bookId}-${ch}-${verseNum}`;
  }

  async function openChapter(
    b: BibleBook,
    ch: number,
    ver?: BibleVersion,
    /** Verses to highlight (or underline) on open, e.g. from a bookmark. */
    autoHighlightVerses?: number[],
    autoUnderlineVerse: boolean = false,
    /** Desktop book view: verse to open at, or "end" for the last spread. */
    focus: number | "end" | null = null,
    /** Read in context: verse(s) to mark, with their passage shaded. */
    context: number[] | null = null,
  ) {
    // Books can take a moment to download: only the latest request is shown
    const request = ++latestChapter.current;
    setBook(b);
    setChapter(ch);
    setScreen("verses");
    setPlanEnd(false);
    setLoading(true);
    setError(false);
    setVerses([]);
    setFocusVerse(focus);
    setSearchVisible(false);
    setSearchQuery("");
    setSelection(null);
    setContextVerses(context);
    try {
      const [data, savedHighlights, savedBookmarks, underlines] =
        await Promise.all([
          // The version just picked, else the one remembered on this device
          (ver ? Promise.resolve(ver) : getChosenVersion()).then((v) =>
            fetchChapter(b.id, ch, v.id),
          ),
          loadHighlights(),
          // Bookmarks come from Firestore. The chapter text is on the device,
          // so offline (or on a slow connection) don't wait for them: show
          // the chapter without bookmark marks after 2.5 s.
          withTimeout(loadBookmarks(uid), BOOKMARKS_WAIT_MS, []),
          loadUnderlines(),
        ]);
      if (request !== latestChapter.current) return;
      savedUnderlinesRef.current = underlines;
      setSavedUnderlines(underlines);
      setVerses(data);

      // Auto-highlight the target verses that have no existing highlight
      let finalHighlights = savedHighlights;
      if (autoHighlightVerses && !autoUnderlineVerse) {
        for (const n of autoHighlightVerses) {
          const key = verseKey(b.id, ch, n);
          if (finalHighlights.has(key)) continue;
          await saveHighlights([key], HIGHLIGHT_COLORS[0]);
          finalHighlights = new Map(finalHighlights);
          finalHighlights.set(key, HIGHLIGHT_COLORS[0]);
        }
      }

      setHighlights(finalHighlights);
      // Mark every verse a bookmark covers (several for a multi-verse one)
      setBookmarked(
        new Set(
          savedBookmarks.flatMap((bm) =>
            (bm.verses && bm.verses.length > 0 ? bm.verses : [bm.verse]).map(
              (n) => verseKey(bm.bookId, bm.chapter, n),
            ),
          ),
        ),
      );

      // Set temporary underline for Concordance navigation
      if (autoUnderlineVerse && autoHighlightVerses?.length) {
        setUnderlined(
          new Set(autoHighlightVerses.map((n) => verseKey(b.id, ch, n))),
        );
      } else {
        setUnderlined(new Set());
      }
      // Tick the chapter off in any reading plan (runs in the background)
      recordChapterRead(uid, b.id, ch);
      // Fetch marks made on other devices; they appear when they arrive
      syncVerseMarks(b.id);
      // Persist reading position so Home can show "Resume Reading"
      await saveReadingPosition({
        bookId: b.id,
        bookLabel: b.label,
        chapter: ch,
      });
      // Then the rest of this version, for reading without a connection
      (ver ? Promise.resolve(ver) : getChosenVersion()).then((v) =>
        downloadVersion(v.id),
      );
    } catch (e) {
      if (request !== latestChapter.current) return;
      setError(e instanceof OnlineChapterError ? e.reason : "unavailable");
    } finally {
      if (request === latestChapter.current) setLoading(false);
    }
  }

  // Deep-link: auto-open a saved chapter when bookId+chapter params are present.
  // Depends on the params so it re-fires whenever the user navigates here from
  // Bookmarks (or any other screen) with a new set of params.
  useEffect(() => {
    if (bookId && chapterParam) {
      const found = BIBLE_BOOKS.find((b) => b.id === bookId);
      const ch = parseInt(chapterParam, 10);
      if (found && !isNaN(ch)) {
        const v = verseParam ? parseInt(verseParam, 10) : NaN;
        // A multi-verse bookmark highlights every verse it covers
        const range = (versesParam ?? "")
          .split(",")
          .map((n) => parseInt(n, 10))
          .filter((n) => !isNaN(n));
        const targets =
          (highlightParam === "true" || underlineParam === "true") && !isNaN(v)
            ? range.length > 0
              ? range
              : [v]
            : undefined;
        // Read in context: mark the verse(s) and shade the passage around
        const context =
          contextParam === "1" && !isNaN(v)
            ? range.length > 0
              ? range
              : [v]
            : null;
        // Following a link (Bookmarks, Concordance, Home…) opens the chapter:
        // the params come from navigation, and opening loads data, so this
        // has to happen in an effect.
        // eslint-disable-next-line react-hooks/set-state-in-effect
        openChapter(
          found,
          ch,
          undefined,
          targets,
          underlineParam === "true",
          // Desktop book view opens at the page holding the verse (a passage
          // can cross a page break; the verse itself must be on screen)
          isNaN(v) ? null : v,
          context,
        );
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    bookId,
    chapterParam,
    verseParam,
    versesParam,
    contextParam,
    highlightParam,
    underlineParam,
    openedAt,
  ]);

  /** Runs a waiting single tap now (e.g. another verse was tapped). */
  function flushPendingTap() {
    const p = pendingTap.current;
    if (!p) return;
    clearTimeout(p.timer);
    pendingTap.current = null;
    p.run();
  }

  /** Forgets a waiting single tap without running it. */
  function cancelPendingTap() {
    if (pendingTap.current) clearTimeout(pendingTap.current.timer);
    pendingTap.current = null;
  }

  // Don't fire a waiting tap after leaving the chapter or the screen
  useEffect(() => () => cancelPendingTap(), [book, chapter]);

  /**
   * Tap on a verse:
   * - one tap underlines it (or removes the underline)
   * - two taps open the panel to colour, bookmark or journal it
   * - in select mode, a tap adds / removes it from the selection
   * - when picking or bookmarking a verse for a Growth calendar day, one tap
   *   opens the panel straight away (that flow is about choosing a verse)
   */
  function handleVerseTap(v: ChapterVerse) {
    if (selection) {
      const next = selection.includes(v.verse)
        ? selection.filter((n) => n !== v.verse)
        : [...selection, v.verse].sort((a, b) => a - b);
      setSelection(next.length > 0 ? next : null);
      return;
    }
    if (isPickMode || pendingForDate) {
      setDrawerVerse(v);
      return;
    }

    const p = pendingTap.current;
    if (p && p.verse === v.verse) {
      // Second tap on the same verse: open the panel instead of underlining
      cancelPendingTap();
      // A double-click on web also selects a word; clear that
      if (Platform.OS === "web") window.getSelection?.()?.removeAllRanges();
      setDrawerVerse(v);
      return;
    }
    // A different verse: finish the earlier tap first
    flushPendingTap();
    const run = () => toggleUnderline([v.verse]);
    pendingTap.current = {
      verse: v.verse,
      run,
      timer: setTimeout(() => {
        pendingTap.current = null;
        run();
      }, DOUBLE_TAP_MS),
    };
  }

  /** Drawer → "Select Verses": start select mode with the tapped verse. */
  function startSelection() {
    if (!drawerVerse) return;
    setSelection([drawerVerse.verse]);
    setDrawerVerse(null);
  }

  /** The selected verses, in order, with their text. */
  function selectedVerses(): ChapterVerse[] {
    if (!selection) return [];
    return verses.filter((v) => selection.includes(v.verse));
  }

  function showBookmarkConfirm(label: string) {
    if (confirmTimerRef.current) clearTimeout(confirmTimerRef.current);
    setBookmarkConfirm(label);
    confirmTimerRef.current = setTimeout(() => setBookmarkConfirm(null), 2000);
  }

  /** Select mode: highlight every selected verse in one colour. Tapping the
   *  colour they all already have removes it from all of them. */
  async function handleSelectionHighlight(color: string) {
    if (!selection || !book) return;
    const keys = selection.map((n) => verseKey(book.id, chapter!, n));
    const allHaveIt = keys.every((k) => highlights.get(k) === color);
    await saveHighlights(keys, allHaveIt ? null : color);
    setHighlights((prev) => {
      const next = new Map(prev);
      for (const k of keys) {
        if (allHaveIt) next.delete(k);
        else next.set(k, color);
      }
      return next;
    });
  }

  /** Select mode: save the selected verses as one bookmark. */
  async function handleSelectionBookmark() {
    const picked = selectedVerses();
    if (picked.length === 0 || !book) return;
    const nums = picked.map((v) => v.verse);
    await addBookmark(uid, {
      id: bookmarkId(book.id, chapter!, nums),
      bookId: book.id,
      bookLabel: book.label,
      chapter: chapter!,
      verse: nums[0],
      verses: nums.length > 1 ? nums : null,
      text: picked.map((v) => v.text).join(" "),
      version: version.label,
      forDate: pendingForDate,
      createdAt: Date.now(),
    });
    clearPendingForDate();
    setBookmarked(
      (prev) =>
        new Set([...prev, ...nums.map((n) => verseKey(book.id, chapter!, n))]),
    );
    setSelection(null);
    showBookmarkConfirm(
      `${book.label} ${chapter}:${formatVerseNumbers(nums)}`,
    );
  }

  /** Select mode: start a journal entry with the selected verses. */
  function handleSelectionJournal() {
    const picked = selectedVerses();
    if (picked.length === 0 || !book) return;
    const nums = picked.map((v) => v.verse);
    setJournaled(
      (prev) =>
        new Set([...prev, ...nums.map((n) => verseKey(book.id, chapter!, n))]),
    );
    setSelection(null);
    router.push({
      pathname: "/(tabs)/journal-compose",
      params: {
        ref: `${book.label} ${chapter}:${formatVerseNumbers(nums)}`,
        text: picked.map((v) => v.text).join(" "),
      },
    });
  }

  /** Opens the Brethren share sheet for the given verses. */
  function openShareWithConnections(picked: ChapterVerse[]) {
    if (!book || picked.length === 0) return;
    const nums = picked.map((v) => v.verse);
    setShareTarget({
      bookId: book.id,
      bookLabel: book.label,
      chapter: chapter!,
      verses: nums,
      ref: `${book.label} ${chapter}:${formatVerseNumbers(nums)}`,
      text: picked.map((v) => v.text).join(" "),
      version: version.label,
    });
  }

  /** Select mode: return the selected verses to Growth (CalendarWidget). */
  function handleSelectionPick() {
    const picked = selectedVerses();
    if (picked.length === 0 || !book) return;
    const nums = picked.map((v) => v.verse);
    setSelection(null);
    router.navigate({
      pathname: "/(tabs)/growth",
      params: {
        pickedVerseText: picked.map((v) => v.text).join(" "),
        pickedVerseRef: `${book.label} ${chapter}:${formatVerseNumbers(nums)}`,
        pickTarget: pickTarget ?? "day",
        pickSessionId: Date.now().toString(),
      },
    });
  }

  /** Opens the share-as-image sheet for the given verses. */
  function openImageShare(picked: ChapterVerse[]) {
    if (!book || picked.length === 0) return;
    setImageShare({
      text: picked.map((v) => v.text).join(" "),
      verses: picked.map((v) => ({ verse: v.verse, text: v.text })),
      reference: `${book.label} ${chapter}:${formatVerseNumbers(
        picked.map((v) => v.verse),
      )}`,
      version: version.label,
    });
  }

  /**
   * The verse plus its neighbours highlighted in the same colour, so a
   * passage highlighted together is shared together. Just [v] if the verse
   * isn't highlighted.
   */
  function highlightedRun(v: ChapterVerse): ChapterVerse[] {
    if (!book) return [v];
    const colorOf = (n: number) => highlights.get(verseKey(book.id, chapter!, n));
    const color = colorOf(v.verse);
    if (!color) return [v];
    const i = verses.findIndex((x) => x.verse === v.verse);
    if (i < 0) return [v];
    let start = i;
    let end = i;
    while (start > 0 && colorOf(verses[start - 1].verse) === color) start--;
    while (end < verses.length - 1 && colorOf(verses[end + 1].verse) === color) end++;
    return verses.slice(start, end + 1);
  }

  // Verses the panel's "Share as Image" will include
  const drawerRun = drawerVerse ? highlightedRun(drawerVerse) : [];

  /** Long press → share the verse, or its highlighted passage */
  function handleVerseLongPress(v: ChapterVerse) {
    openImageShare(highlightedRun(v));
  }

  async function handleHighlight(color: string) {
    if (!drawerVerse || !book) return;
    const key = verseKey(book.id, chapter!, drawerVerse.verse);
    if (highlights.get(key) === color) {
      // Tapping the active color again removes the highlight
      await saveHighlights([key], null);
      setHighlights((prev) => {
        const next = new Map(prev);
        next.delete(key);
        return next;
      });
    } else {
      await saveHighlights([key], color);
      setHighlights((prev) => new Map([...prev, [key, color]]));
    }
  }

  /** Saves or clears the underline on the given verses. They are all
   *  underlined unless every one already is, in which case all are cleared. */
  async function toggleUnderline(nums: number[]) {
    if (!book || nums.length === 0) return;
    const keys = nums.map((n) => verseKey(book.id, chapter!, n));
    // Read the latest set (a delayed tap may run from an older render) and
    // show the change straight away, then save it
    const current = savedUnderlinesRef.current;
    const on = !keys.every((k) => current.has(k));
    const next = new Set(current);
    for (const k of keys) {
      if (on) next.add(k);
      else next.delete(k);
    }
    savedUnderlinesRef.current = next;
    setSavedUnderlines(next);
    await setUnderlines(keys, on);
  }

  async function handleDrawerBookmark() {
    if (!drawerVerse || !book) return;
    const now = Date.now();
    const key = verseKey(book.id, chapter!, drawerVerse.verse);
    await addBookmark(uid, {
      id: key,
      bookId: book.id,
      bookLabel: book.label,
      chapter: chapter!,
      verse: drawerVerse.verse,
      text: drawerVerse.text,
      version: version.label,
      forDate: pendingForDate,
      createdAt: now,
    });
    clearPendingForDate();
    setBookmarked((prev) => new Set([...prev, key]));
    setDrawerVerse(null);
    showBookmarkConfirm(`${book.label} ${chapter}:${drawerVerse.verse}`);
  }

  function handleDrawerJournal() {
    if (!drawerVerse || !book) return;
    const key = verseKey(book.id, chapter!, drawerVerse.verse);
    setJournaled((prev) => new Set([...prev, key]));
    const ref = `${book.label} ${chapter}:${drawerVerse.verse}`;
    setDrawerVerse(null);
    router.push({
      pathname: "/(tabs)/journal-compose",
      params: {
        ref,
        text: drawerVerse.text,
      },
    });
  }

  /** Returns the selected verse back to the Growth tab (CalendarWidget pick mode) */
  function handlePickVerse() {
    if (!drawerVerse || !book) return;
    const ref = `${book.label} ${chapter}:${drawerVerse.verse}`;
    setDrawerVerse(null);
    router.navigate({
      pathname: "/(tabs)/growth",
      params: {
        pickedVerseText: drawerVerse.text,
        pickedVerseRef: ref,
        pickTarget: pickTarget ?? "day",
        pickSessionId: Date.now().toString(),
      },
    });
  }

  /** Previous / next chapter across book boundaries (null at either end). */
  function neighbourChapter(dir: -1 | 1): { b: BibleBook; ch: number } | null {
    if (!book || !chapter) return null;
    const ch = chapter + dir;
    if (ch >= 1 && ch <= book.chapters) return { b: book, ch };
    const i = BIBLE_BOOKS.findIndex((x) => x.id === book.id) + dir;
    const nb = BIBLE_BOOKS[i];
    if (!nb) return null;
    return { b: nb, ch: dir === 1 ? 1 : nb.chapters };
  }
  const prevChapter = neighbourChapter(-1);
  const nextChapter = neighbourChapter(1);

  // ── Phones / tablets: turning chapters (swipe or the footer buttons) ──
  // Opened from a reading plan, steps follow that day's chapters (Psalms &
  // Proverbs jumps between books), then the day-end card. Otherwise they
  // follow the Bible's order.
  const readingPlan = planRead.planId ? getPlan(planRead.planId) : undefined;
  const planDay = readingPlan
    ? planSchedule(readingPlan.id)[planRead.day]
    : null;
  const planIndex =
    planDay && book && chapter
      ? planDay.findIndex((c) => c.bookId === book.id && c.chapter === chapter)
      : -1;
  const inPlan = planDay !== null && planIndex >= 0;

  function openPlanChapter(c: PlanChapter) {
    const b = BIBLE_BOOKS.find((x) => x.id === c.bookId);
    if (b) openChapter(b, c.chapter);
  }

  function showPlanEnd() {
    if (!readingPlan || !planDay) return;
    setPlanEnd(true);
    setPlanMissing(null);
    const day = planRead.day;
    // Waits for the chapter just opened to be recorded
    loadPlanProgress(uid)
      .then((all) => {
        const p = all[readingPlan.id];
        setPlanMissing(
          p?.completed[day]
            ? []
            : planDay.filter(
                (c) => !p?.chaptersRead[chapterKey(c.bookId, c.chapter)],
              ),
        );
      })
      .catch(() => setPlanMissing([]));
  }

  function continueToNextDay() {
    if (!readingPlan) return;
    const day = planRead.day + 1;
    const chapters = planSchedule(readingPlan.id)[day];
    if (!chapters?.length) return;
    setPlanRead((p) => ({ ...p, day }));
    openPlanChapter(chapters[0]);
  }

  // Where each direction leads, and its label for the footer buttons
  const label = (c: { b: BibleBook; ch: number }) => `${c.b.label} ${c.ch}`;
  const planLabel = (c: PlanChapter) => `${c.bookLabel} ${c.chapter}`;
  const nextLabel: string | null = inPlan
    ? planIndex < planDay!.length - 1
      ? planLabel(planDay![planIndex + 1])
      : `Finish Day ${planRead.day + 1}`
    : nextChapter
      ? label(nextChapter)
      : null;
  const prevLabel: string | null = planEnd
    ? ""
    : inPlan
      ? planIndex > 0
        ? planLabel(planDay![planIndex - 1])
        : null
      : prevChapter
        ? label(prevChapter)
        : null;
  const canNext = nextLabel !== null && !planEnd;
  const canPrev = prevLabel !== null;

  /** Turns to the next (1) or previous (-1) chapter, as labelled above. */
  function turn(dir: 1 | -1) {
    if (dir === -1 && planEnd) {
      // Back from the day-end card to the last chapter (still loaded)
      setPlanEnd(false);
    } else if (inPlan) {
      const i = planIndex + dir;
      if (i >= 0 && i < planDay!.length) openPlanChapter(planDay![i]);
      else if (i === planDay!.length) showPlanEnd();
    } else {
      const to = dir === 1 ? nextChapter : prevChapter;
      if (to) openChapter(to.b, to.ch);
    }
  }

  const contextFrom = contextVerses
    ? Math.max(1, Math.min(...contextVerses) - CONTEXT_SPAN)
    : null;
  const contextTo = contextVerses
    ? Math.max(...contextVerses) + CONTEXT_SPAN
    : null;
  // Verse to scroll to on open: the start of the passage in context mode
  const scrollTarget =
    contextFrom ?? (verseParam ? parseInt(verseParam, 10) : null);

  /** Opens a key passage from the book guide, in context. */
  function openPassageInContext(ch: number, verseNum?: number) {
    if (!book) return;
    setBookGuideOpen(false);
    openChapter(
      book,
      ch,
      undefined,
      undefined,
      false,
      verseNum ?? null,
      verseNum ? [verseNum] : null,
    );
  }

  /** One verse row; `bookMode` = desktop two-page book (serif, no scroll sync). */
  function renderVerse(v: ChapterVerse, bookMode = false) {
    const key = verseKey(book!.id, chapter!, v.verse);
    const highlightColor = highlights.get(key);
    const isBookmarked = bookmarked.has(key);
    const isJournaled = journaled.has(key);
    const isUnderlined = underlined.has(key) || savedUnderlines.has(key);
    const isSelected = selection?.includes(v.verse) ?? false;
    const isContextTarget = contextVerses?.includes(v.verse) ?? false;
    const isInContext =
      contextFrom !== null &&
      contextTo !== null &&
      v.verse >= contextFrom &&
      v.verse <= contextTo;
    return (
      <TouchableOpacity
        key={v.verse}
        style={[
          styles.verseRow,
          (selection || isInContext) && styles.verseRowSelectable,
          // Read in context: the verse stands out, its passage is shaded
          !selection &&
            isInContext && {
              backgroundColor: theme.primary + (isContextTarget ? "26" : "0A"),
              borderColor: isContextTarget ? theme.primary + "80" : "transparent",
            },
          isSelected && {
            backgroundColor: theme.primary + "14",
            borderColor: theme.primary + "55",
          },
        ]}
        onPress={() => handleVerseTap(v)}
        // Screen readers: activating underlines; the "Verse options" action
        // opens the panel (a double tap is the screen reader's activate)
        accessibilityRole="button"
        accessibilityLabel={`Verse ${v.verse}`}
        accessibilityHint="Underlines the verse. Tap twice for options."
        accessibilityActions={[
          { name: "activate" },
          { name: "options", label: "Verse options" },
          { name: "longpress", label: "Share as image" },
        ]}
        onAccessibilityAction={(e) => {
          if (e.nativeEvent.actionName === "options") {
            cancelPendingTap();
            setDrawerVerse(v);
          } else if (e.nativeEvent.actionName === "longpress") {
            handleVerseLongPress(v);
          } else {
            handleVerseTap(v);
          }
        }}
        onLongPress={selection ? undefined : () => handleVerseLongPress(v)}
        delayLongPress={400}
        activeOpacity={0.75}
        onLayout={
          bookMode
            ? undefined
            : (e) => {
                const y = e.nativeEvent.layout.y;
                verseOffsets.current.set(v.verse, y);
                // If this is the deep-linked target verse (or, in context
                // mode, the start of its passage), scroll to it now that we
                // have its exact position (onLayout fires after paint)
                if (scrollTarget !== null && v.verse === scrollTarget) {
                  scrollViewRef.current?.scrollTo({
                    y: Math.max(0, y - 8),
                    animated: false,
                  });
                }
              }
        }
      >
        <View style={[styles.verseNumCol, bookMode && styles.verseNumColBook]}>
          <Text
            style={[
              styles.verseNum,
              bookMode && styles.verseNumBook,
              { color: theme.text },
            ]}
          >
            {v.verse}
          </Text>
          {selection && (
            <Ionicons
              name={isSelected ? "checkmark-circle" : "ellipse-outline"}
              size={14}
              color={isSelected ? theme.primary : theme.textSecondary}
            />
          )}
          {isBookmarked && (
            <Ionicons
              name="bookmark"
              size={9}
              color={theme.primary}
              style={styles.verseBookmarkIcon}
            />
          )}
          {isJournaled && (
            <Ionicons
              name="book"
              size={9}
              color={theme.textSecondary}
              style={styles.verseBookmarkIcon}
            />
          )}
        </View>
        <HighlightedVerseText
          text={v.text}
          query={searchQuery}
          bookmarkColor={highlightColor}
          darkPage={isDarkColor(theme.background)}
          underline={isUnderlined}
          textStyle={[
            styles.verseText,
            bookMode && styles.verseTextBook,
            readerTextStyle(
              readerText,
              bookMode ? styles.verseTextBook : styles.verseText,
            ),
            { color: theme.text },
          ]}
        />
      </TouchableOpacity>
    );
  }

  const headerTitle =
    screen === "books"
      ? (activeCollection?.label ?? "Bible")
      : screen === "chapters"
        ? book!.label
        : planEnd
          ? `Day ${planRead.day + 1}`
          : `${book!.label} ${chapter}`;

  const headerSubtitle =
    screen === "books"
      ? activeCollection
        ? activeCollection.subtitle
        : `${version.label} · 66 Books`
      : screen === "verses" && readingPlan && (inPlan || planEnd)
        ? planEnd
          ? readingPlan.title
          : `Day ${planRead.day + 1} · ${planIndex + 1} of ${planDay!.length}`
        : null;

  const sections = [
    {
      title: "Old Testament",
      data: visibleBooks.filter((b) => b.testament === "OT"),
    },
    {
      title: "New Testament",
      data: visibleBooks.filter((b) => b.testament === "NT"),
    },
  ].filter((s) => s.data.length > 0);

  return (
    <SafeAreaView
      edges={["top"]}
      style={[styles.container, { backgroundColor: theme.background }]}
    >
      <ReaderHeader
        theme={theme}
        inset={bookAligned ? bookInset : padH}
        title={headerTitle}
        subtitle={headerSubtitle}
        onBack={goBack}
        aboutLabel={
          screen !== "books" && book && BOOK_GUIDES[book.id] ? book.label : null
        }
        onAbout={() => setBookGuideOpen(true)}
        searchOpen={screen === "verses" ? searchVisible : null}
        onToggleSearch={() => setSearchVisible((v) => !v)}
        versionLabel={version.label}
        onOpenVersions={() => setPickerVisible(true)}
        onOpenText={textInHeader ? openText : null}
      />

      <ReaderTextSheet
        visible={textSheetVisible}
        value={readerText}
        theme={theme}
        onChange={setReaderText}
        onClose={() => setTextSheetVisible(false)}
      />

      {/* Read in context: what this passage is and where it sits */}
      {screen === "verses" && contextVerses && book && chapter && (
        <ContextBanner
          theme={theme}
          inset={bookAligned ? bookInset : padH}
          book={book}
          chapter={chapter}
          verses={contextVerses}
          onAbout={() => setBookGuideOpen(true)}
          onClose={() => setContextVerses(null)}
        />
      )}

      <BookGuideSheet
        book={book}
        visible={bookGuideOpen}
        theme={theme}
        onClose={() => setBookGuideOpen(false)}
        onOpenPassage={openPassageInContext}
      />

      {/* Bookmarking / planning for a calendar day (from Growth) */}
      {pendingForDate && (
        <CalendarDayBanner
          theme={theme}
          inset={bookAligned ? bookInset : padH}
          date={pendingForDate}
          todayKey={todayKey}
          onCancel={clearPendingForDate}
        />
      )}

      {screen === "verses" && searchVisible && (
        <ChapterSearchBar
          theme={theme}
          inset={bookAligned ? bookInset : padH}
          query={searchQuery}
          onChange={handleSearchChange}
          onClear={() => setSearchQuery("")}
        />
      )}

      <VersionPicker
        visible={pickerVisible}
        current={version}
        theme={theme}
        onClose={() => setPickerVisible(false)}
        onOpenText={
          !textInHeader && openText
            ? () => {
                setPickerVisible(false);
                openText();
              }
            : null
        }
        onPick={(v) => {
          setPickerVisible(false);
          setVersion(v);
          setChosenVersion(v);
          // Re-fetch current chapter in the new version
          if (screen === "verses" && book && chapter) {
            openChapter(book, chapter, v);
          }
        }}
      />

      <ShareImageSheet
        target={imageShare}
        theme={theme}
        onClose={() => setImageShare(null)}
      />

      {/* Panel for one verse (two taps on it) */}
      <VerseDrawer
        visible={drawerVerse !== null}
        theme={theme}
        title={
          drawerVerse
            ? `${book?.label ?? ""} ${chapter}:${drawerVerse.verse}`
            : ""
        }
        activeColor={
          drawerVerse && book && chapter
            ? highlights.get(verseKey(book.id, chapter, drawerVerse.verse))
            : undefined
        }
        underlined={
          drawerVerse && book && chapter
            ? savedUnderlines.has(verseKey(book.id, chapter, drawerVerse.verse))
            : null
        }
        shareImageLabel={
          drawerRun.length > 1
            ? `Share ${chapter}:${formatVerseNumbers(drawerRun.map((x) => x.verse))} as Image`
            : "Share as Image"
        }
        onClose={() => setDrawerVerse(null)}
        onHighlight={handleHighlight}
        onToggleUnderline={() => {
          if (drawerVerse) toggleUnderline([drawerVerse.verse]);
        }}
        onBookmark={handleDrawerBookmark}
        onSelectMore={startSelection}
        onJournal={handleDrawerJournal}
        onShareImage={() => {
          if (!drawerVerse) return;
          const run = highlightedRun(drawerVerse);
          setDrawerVerse(null);
          openImageShare(run);
        }}
        onShareBrethren={() => {
          if (!drawerVerse) return;
          const v = drawerVerse;
          setDrawerVerse(null);
          openShareWithConnections([v]);
        }}
        onUseVerse={isPickMode ? handlePickVerse : undefined}
      />

      <ShareWithConnectionsModal
        target={shareTarget}
        theme={theme}
        onClose={() => setShareTarget(null)}
      />

      <BookmarkConfirm
        label={bookmarkConfirm}
        theme={theme}
        onClose={() => setBookmarkConfirm(null)}
      />

      {/* Books — desktop: two-column table of contents */}
      {screen === "books" && isDesktop && (
        <BookContents
          sections={sections}
          theme={theme}
          onSelect={(b) => {
            setBook(b);
            setScreen("chapters");
          }}
        />
      )}
      {/* Books — tablets: a grid, so every book is a short scroll away */}
      {screen === "books" && isTablet && (
        <ScrollView
          contentContainerStyle={[styles.bookGrid, { paddingHorizontal: padH }]}
        >
          {sections.map((section) => (
            <View key={section.title}>
              <View style={styles.sectionHeader}>
                <Text style={[styles.sectionHeaderText, { color: theme.text }]}>
                  {section.title}
                </Text>
              </View>
              <BentoGrid
                data={section.data}
                keyExtractor={(item) => item.id}
                gap={8}
                minColumnWidth={150}
                maxColumns={4}
                fillRows={false}
                spanFor={() => 1}
                renderItem={(item) => (
                  <TouchableOpacity
                    style={[
                      styles.bookTile,
                      {
                        borderColor: theme.border,
                        backgroundColor: theme.surface,
                      },
                    ]}
                    onPress={() => {
                      setBook(item);
                      setScreen("chapters");
                    }}
                    accessibilityRole="button"
                    activeOpacity={0.7}
                  >
                    <Text style={[styles.bookLabel, { color: theme.text }]}>
                      {item.label}
                    </Text>
                  </TouchableOpacity>
                )}
              />
            </View>
          ))}
        </ScrollView>
      )}
      {screen === "books" && !isDesktop && !isTablet && (
        <SectionList
          sections={sections}
          keyExtractor={(item) => item.id}
          renderSectionHeader={({ section }) => (
            <View
              style={[
                styles.sectionHeader,
                { paddingHorizontal: padH },
                { backgroundColor: theme.background },
              ]}
            >
              <Text style={[styles.sectionHeaderText, { color: theme.text }]}>
                {section.title}
              </Text>
            </View>
          )}
          renderItem={({ item }) => (
            <TouchableOpacity
              style={[
                styles.bookItem,
                { paddingHorizontal: padH },
                { borderColor: theme.border },
              ]}
              onPress={() => {
                setBook(item);
                setScreen("chapters");
              }}
              activeOpacity={0.7}
            >
              <Text style={[styles.bookLabel, { color: theme.text }]}>
                {item.label}
              </Text>
              <Ionicons
                name="chevron-forward"
                size={16}
                color={theme.textSecondary}
              />
            </TouchableOpacity>
          )}
        />
      )}

      {/* Chapters — desktop: compact picker on the book frame */}
      {screen === "chapters" && book && isDesktop && (
        <ChapterContents
          book={book}
          theme={theme}
          onSelect={(ch) => openChapter(book, ch)}
        />
      )}
      {screen === "chapters" && book && !isDesktop && (
        <ScrollView contentContainerStyle={styles.chapterGrid}>
          {Array.from({ length: book.chapters }, (_, i) => i + 1).map((ch) => (
            <TouchableOpacity
              key={ch}
              style={[
                styles.chapterBtn,
                { borderColor: theme.border, backgroundColor: theme.surface },
              ]}
              onPress={() => openChapter(book, ch)}
              activeOpacity={0.7}
            >
              <Text style={[styles.chapterBtnText, { color: theme.text }]}>
                {ch}
              </Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
      )}

      {/* Verses */}
      {screen === "verses" &&
        (loading ? (
          <ChapterSkeleton />
        ) : error ? (
          <View style={styles.centered}>
            <Text style={[styles.emptyText, { color: theme.text }]}>
              {!version.online
                ? !online
                  ? `You're offline, and the ${version.label} isn't saved on this device yet.\nConnect once and it downloads for offline reading.`
                  : "Could not load this chapter.\nCheck your connection and try again. If it keeps happening, reload the app."
                : error === "offline"
                  ? `The ${version.label} needs an internet connection.\nCheck your connection and try again.`
                  : `The ${version.label} isn't available right now.\nPlease try again later.`}
            </Text>
            <TouchableOpacity
              style={[styles.retryBtn, { backgroundColor: theme.primary }]}
              onPress={() => openChapter(book!, chapter!)}
              activeOpacity={0.8}
            >
              <Text style={[styles.retryText, { color: theme.primaryText }]}>
                Try Again
              </Text>
            </TouchableOpacity>
          </View>
        ) : isDesktop ? (
          <View style={{ flex: 1 }}>
          <BookSpread
            items={verses}
            keyOf={(v) => v.verse}
            renderItem={(v) => renderVerse(v, true)}
            theme={theme}
            focus={
              focusVerse === "end"
                ? "end"
                : focusVerse === null
                  ? null
                  : Math.max(
                      0,
                      verses.findIndex((v) => v.verse === focusVerse),
                    )
            }
            onPrevChapter={
              prevChapter
                ? () =>
                    // Turning back opens the previous chapter at its end
                    openChapter(
                      prevChapter.b,
                      prevChapter.ch,
                      undefined,
                      undefined,
                      false,
                      "end",
                    )
                : undefined
            }
            onNextChapter={
              nextChapter
                ? () => openChapter(nextChapter.b, nextChapter.ch)
                : undefined
            }
          />
          <VersionNotice
            version={version}
            theme={theme}
            marginHorizontal={bookInset}
          />
          </View>
        ) : (
          // Phones and tablets: swipe left / right to turn chapters
          <ChapterSwipe
            enabled={!selection}
            onNext={canNext ? () => turn(1) : undefined}
            onPrev={canPrev ? () => turn(-1) : undefined}
          >
            {planEnd && readingPlan ? (
              <PlanDayEndCard
                theme={theme}
                planTitle={readingPlan.title}
                day={planRead.day}
                missing={planMissing}
                nextReading={(() => {
                  const next = planSchedule(readingPlan.id)[planRead.day + 1];
                  return next?.length ? formatReading(next) : null;
                })()}
                onOpenChapter={openPlanChapter}
                onBack={goBack}
                onContinue={continueToNextDay}
                padH={padH}
              />
            ) : (
              <ScrollView
                ref={scrollViewRef}
                contentContainerStyle={[styles.versesList, { paddingHorizontal: padH }]}
              >
                {verses.map((v) => renderVerse(v))}
                <VersionNotice version={version} theme={theme} />
                {!searchVisible && (
                  <ChapterFooterNav
                    theme={theme}
                    prevLabel={canPrev ? prevLabel : null}
                    nextLabel={canNext ? nextLabel : null}
                    onPrev={() => turn(-1)}
                    onNext={() => turn(1)}
                  />
                )}
              </ScrollView>
            )}
          </ChapterSwipe>
        ))}

      {/* Select mode: actions for the selected verses */}
      {screen === "verses" && selection && book && chapter && (
        <SelectionBar
          theme={theme}
          desktopInset={isDesktop ? bookInset : null}
          title={`${book.label} ${chapter}:${formatVerseNumbers(selection)}`}
          count={selection.length}
          isColorActive={(c) =>
            selection.every(
              (n) => highlights.get(verseKey(book.id, chapter, n)) === c,
            )
          }
          underlined={selection.every((n) =>
            savedUnderlines.has(verseKey(book.id, chapter, n)),
          )}
          onCancel={() => setSelection(null)}
          onHighlight={handleSelectionHighlight}
          onToggleUnderline={() => toggleUnderline(selection)}
          onBookmark={handleSelectionBookmark}
          onJournal={handleSelectionJournal}
          onShareImage={() => {
            const picked = selectedVerses();
            setSelection(null);
            openImageShare(picked);
          }}
          onShareBrethren={() => {
            const picked = selectedVerses();
            setSelection(null);
            openShareWithConnections(picked);
          }}
          onUse={isPickMode ? handleSelectionPick : undefined}
        />
      )}
    </SafeAreaView>
  );
}
