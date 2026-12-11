import { LoadError } from "@/src/components/LoadError";
import { showAlert } from "@/src/components/AppAlert";
import { AppModal, BentoGrid, PageHeader } from "@/src/components";
import { useAppTheme } from "@/src/contexts/ThemeContext";
import {
    BookmarkedVerse,
    bookmarkRef,
    loadBookmarks,
    removeBookmark,
} from "@/src/services/bookmarks";
import { auth } from "@/src/services/firebase";
import { contextHref } from "@/src/utils/readerLink";
import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useState } from "react";
import {
    ActivityIndicator,
    FlatList,
    ScrollView,
    Text,
    TouchableOpacity,
    View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { styles } from "@/src/styles/bookmarks.styles";
import { desktopPage } from "@/src/styles/desktopPage.styles";
import {
  pageScrollMarker,
  useIsDesktop,
  useIsTablet,
  useListPaddingH,
  usePageScroll,
} from "@/src/utils/responsive";

const JOSHUA_1_8 = {
  ref: "Joshua 1:8",
  text: "This book of the law shall not depart out of thy mouth, but thou shalt meditate thereon day and night, that thou mayest observe to do according to all that is written therein: for then thou shalt make thy way prosperous, and then thou shalt have good success.",
};

export default function Bookmarks() {
  const { theme } = useAppTheme();
  const padH = useListPaddingH();
  const router = useRouter();
  const [bookmarks, setBookmarks] = useState<BookmarkedVerse[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [deleteTargetId, setDeleteTargetId] = useState<string | null>(null);
  const isDesktop = useIsDesktop();
  const isTablet = useIsTablet();
  // Phone / tablet web: the page scrolls, not an inner box (responsive.ts)
  const pageScroll = usePageScroll();

  const uid = auth.currentUser?.uid ?? "";

  // Reload every time the tab comes into focus
  useFocusEffect(
    useCallback(() => {
      if (!uid) return;
      void attempt; // "Try again" changes it, which runs this again
      setLoadFailed(false);
      loadBookmarks(uid)
        .then(setBookmarks)
        .catch((err) => {
          console.warn("Failed to load bookmarks:", err);
          setLoadFailed(true);
        })
        .finally(() => setLoading(false));
    }, [uid, attempt]),
  );

  async function confirmDelete() {
    if (!deleteTargetId) return;
    // Close and remove at once: offline, the delete only finishes later
    const previous = bookmarks;
    setBookmarks((prev) => prev.filter((b) => b.id !== deleteTargetId));
    setDeleteTargetId(null);
    try {
      await removeBookmark(uid, deleteTargetId);
    } catch {
      setBookmarks(previous);
      showAlert("Couldn't Remove", "Please check your connection and try again.");
    }
  }

  /** One bookmark card; `tile` = inside the desktop bento grid. */
  function renderBookmark(
    item: BookmarkedVerse,
    { tile = false, featured = false } = {},
  ) {
    return (
      <TouchableOpacity
        style={[
          styles.row,
          {
            backgroundColor: theme.surface,
            borderColor: theme.border,
          },
          tile && desktopPage.tileFill,
        ]}
        onPress={() =>
          router.push(
            contextHref({
              bookId: item.bookId,
              chapter: item.chapter,
              verse: item.verse,
              verses: item.verses,
              extra: "&highlight=true",
            }),
          )
        }
        activeOpacity={0.75}
      >
        <View style={styles.rowBody}>
          <Text style={[styles.rowRef, { color: theme.primary }]}>
            {bookmarkRef(item)}
          </Text>
          <Text
            style={[
              styles.rowText,
              featured && styles.rowTextFeatured,
              { color: theme.text },
            ]}
          >
            {item.text}
          </Text>
          <Text
            style={[
              styles.rowVersion,
              isTablet && styles.rowVersionTablet,
              { color: theme.textSecondary },
            ]}
          >
            {item.version} · Saved{" "}
            {new Date(item.createdAt).toLocaleDateString("en-US", {
              month: "short",
              day: "numeric",
            })}
          </Text>
        </View>
        <TouchableOpacity
          style={[styles.deleteBtn, isTablet && styles.deleteBtnTablet]}
          accessibilityRole="button"
          accessibilityLabel="Delete bookmark"
          onPress={() => setDeleteTargetId(item.id)}
          activeOpacity={0.7}
        >
          <Ionicons
            name="trash-outline"
            size={18}
            color={theme.textSecondary}
          />
        </TouchableOpacity>
      </TouchableOpacity>
    );
  }

  return (
    <SafeAreaView
      {...pageScrollMarker(pageScroll)}
      edges={["top"]}
      style={[styles.container, { backgroundColor: theme.background }]}
    >
      <PageHeader
        title="Bookmarks"
        subtitle={
          bookmarks.length > 0
            ? `${bookmarks.length} saved verse${bookmarks.length === 1 ? "" : "s"}`
            : "Highlight any verse to bookmark it"
        }
      />

      {loading && bookmarks.length === 0 ? (
        <ActivityIndicator color={theme.textSecondary} style={{ marginTop: 48 }} />
      ) : loadFailed && bookmarks.length === 0 ? (
        <LoadError
          what="bookmarks"
          onRetry={() => {
            setLoading(true);
            setAttempt((n) => n + 1);
          }}
        />
      ) : bookmarks.length === 0 ? (
        <View style={[styles.empty, { paddingHorizontal: padH }]}>
          <Text style={[styles.emptyPrompt, { color: theme.textSecondary }]}>
            No bookmarks yet. Meditate on His Word:
          </Text>
          <View
            style={[
              styles.verseCard,
              { backgroundColor: theme.surface, borderColor: theme.border },
            ]}
          >
            <Text style={[styles.verseRef, { color: theme.textSecondary }]}>
              {JOSHUA_1_8.ref}
            </Text>
            <Text style={[styles.verseText, { color: theme.text }]}>
              {JOSHUA_1_8.text}
            </Text>
          </View>
        </View>
      ) : isDesktop ? (
        /* Desktop: bento grid — newest and long verses get wide tiles */
        <ScrollView contentContainerStyle={desktopPage.content}>
          <BentoGrid
            data={bookmarks}
            keyExtractor={(item) => item.id}
            spanFor={(item, index) =>
              index === 0 || item.text.length > 140 ? 2 : 1
            }
            renderItem={(item, { index }) =>
              renderBookmark(item, { tile: true, featured: index === 0 })
            }
          />
        </ScrollView>
      ) : isTablet ? (
        /* Tablets: two columns of cards */
        <ScrollView
          {...pageScrollMarker(pageScroll, "pageScrollList")}
          contentContainerStyle={[styles.list, { paddingHorizontal: padH }]}
        >
          <BentoGrid
            data={bookmarks}
            keyExtractor={(item) => item.id}
            gap={12}
            minColumnWidth={300}
            maxColumns={2}
            fillRows={false}
            spanFor={() => 1}
            renderItem={(item) => renderBookmark(item, { tile: true })}
          />
        </ScrollView>
      ) : (
        <FlatList
          {...pageScrollMarker(pageScroll, "pageScrollList")}
          data={bookmarks}
          keyExtractor={(item) => item.id}
          contentContainerStyle={[styles.list, { paddingHorizontal: padH }]}
          renderItem={({ item }) => renderBookmark(item)}
        />
      )}

      {/* ── Delete Confirmation Modal ── */}
      <AppModal
        visible={deleteTargetId !== null}
        onClose={() => setDeleteTargetId(null)}
        overlayStyle={styles.deleteModalOverlay}
        cardStyle={[
          styles.deleteModalCard,
          { backgroundColor: theme.surface, borderColor: theme.border },
        ]}
      >
        <Text style={[styles.deleteModalTitle, { color: theme.text }]}>
          Delete Bookmark
        </Text>
        <Text
          style={[
            styles.deleteModalBody,
            { color: theme.textSecondary },
          ]}
        >
          This bookmark will be permanently removed. This cannot be
          undone.
        </Text>
        <View style={styles.deleteModalActions}>
          <TouchableOpacity
            style={[
              styles.deleteModalCancel,
              { borderColor: theme.border },
            ]}
            onPress={() => setDeleteTargetId(null)}
            activeOpacity={0.7}
          >
            <Text
              style={[
                styles.deleteModalCancelText,
                { color: theme.textSecondary },
              ]}
            >
              Cancel
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[
              styles.deleteModalConfirm,
              { backgroundColor: "#e53e3e" },
            ]}
            onPress={confirmDelete}
            activeOpacity={0.85}
          >
            <Text
              style={[styles.deleteModalConfirmText, { color: "#fff" }]}
            >
              Delete
            </Text>
          </TouchableOpacity>
        </View>
      </AppModal>
    </SafeAreaView>
  );
}
