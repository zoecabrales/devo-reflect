import { showAlert } from "@/src/components";
import { useAppTheme } from "@/src/contexts/ThemeContext";
import { auth } from "@/src/services/firebase";
import { waterFromActivity } from "@/src/services/garden";
import {
  addEntry,
  JournalEntry,
  JournalEntryDraft,
  loadEntry,
  newEntryId,
  ScriptureRef,
  updateEntry,
} from "@/src/services/journal";
import {
  clearJournalDraft,
  loadJournalDraft,
  saveJournalDraft,
} from "@/src/services/journalDraft";
import { formatDateKey } from "@/src/utils/dateKey";
import { hasDraftContent } from "@/src/utils/journalDraft";
import { raceTimeout } from "@/src/utils/withTimeout";
import { useIsTablet, useListPaddingH } from "@/src/utils/responsive";
import { Ionicons } from "@expo/vector-icons";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  ScrollView,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

// Offline, a save only finishes once the server confirms it. After this long
// we stop the spinner and say so; the entry stays on the device as a draft.
const SAVE_WAIT_MS = 8000;

type Params = {
  id?: string;
  ref?: string;
  text?: string;
  /** "YYYY-MM-DD" when started from a day in Growth's calendar */
  forDate?: string;
};

export default function JournalCompose() {
  const { theme } = useAppTheme();
  const padH = useListPaddingH();
  const isTablet = useIsTablet();
  const router = useRouter();
  const { id, ref, text, forDate } = useLocalSearchParams<Params>();

  const uid = auth.currentUser?.uid ?? "";

  const [draft, setDraft] = useState<JournalEntryDraft>({
    title: "",
    scripture: [],
    observation: "",
    application: "",
    prayer: "",
    tags: [],
    bookId: null,
    chapter: null,
    forDate: null,
  });
  const [loading, setLoading] = useState(!!id);
  const [saving, setSaving] = useState(false);
  // A new entry's id is chosen on the device, so saving it again can't make a copy
  const entryIdRef = useRef<string | null>(null);
  // Set once saved, so a draft write still waiting can't bring the entry back
  const savedRef = useRef(false);
  const [restored, setRestored] = useState(false);

  // When the screen's params change (new entry, another entry to edit, or a
  // calendar day), reset the draft right away so stale data from a previous
  // visit never bleeds into this one. Done while rendering, as React
  // recommends for state that follows props; the entry itself loads below.
  const paramsKey = `${id ?? ""}|${uid}|${forDate ?? ""}`;
  const [shownParams, setShownParams] = useState<string | null>(null);
  if (shownParams !== paramsKey) {
    setShownParams(paramsKey);
    const editing = !!id && !!uid;
    setDraft({
      title: "",
      scripture: [],
      observation: "",
      application: "",
      prayer: "",
      tags: [],
      bookId: null,
      chapter: null,
      // A new entry keeps the calendar day it was started from, if any
      forDate: editing ? null : (forDate ?? null),
    });
    setLoading(editing);
  }

  // Edit mode: load the entry. A load that finishes after you've moved on to
  // another entry is ignored.
  useEffect(() => {
    if (!id || !uid) return;
    let cancelled = false;
    loadEntry(uid, id)
      .then((entry) => {
        if (cancelled || !entry) return;
        setDraft({
          title: entry.title ?? "",
          scripture: entry.scripture,
          observation: entry.observation,
          application: entry.application,
          prayer: entry.prayer,
          tags: entry.tags,
          bookId: entry.bookId,
          chapter: entry.chapter,
          forDate: entry.forDate,
        });
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [id, uid, forDate]);

  // New entry: bring back an unsaved draft kept on this device (a save that
  // didn't go through, or a tab that was closed). Not when starting from a verse.
  useEffect(() => {
    if (id || !uid || ref) return;
    let cancelled = false;
    loadJournalDraft(uid).then((saved) => {
      if (cancelled || !saved) return;
      let used = false;
      setDraft((prev) => {
        if (hasDraftContent(prev)) return prev; // already typing: keep that
        used = true;
        return { ...saved.draft, forDate: forDate ?? saved.draft.forDate };
      });
      if (used) {
        entryIdRef.current = saved.entryId;
        setRestored(true);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [id, uid, ref, forDate]);

  // New entry: keep what is written on the device as it is typed
  useEffect(() => {
    if (id || !uid || !hasDraftContent(draft)) return;
    savedRef.current = false;
    const timer = setTimeout(() => {
      if (savedRef.current) return;
      entryIdRef.current ??= newEntryId(uid);
      saveJournalDraft(uid, { entryId: entryIdRef.current, draft });
    }, 500);
    return () => clearTimeout(timer);
  }, [draft, id, uid]);

  // Prefill scripture from a verse passed via route params (e.g. from
  // bible-browser), once per verse. Runs after the reset above.
  const prefillKey = ref && text ? `${ref}|${text}` : null;
  const [prefilled, setPrefilled] = useState<string | null>(null);
  if (prefillKey !== prefilled) {
    setPrefilled(prefillKey);
    if (ref && text) {
      const incoming: ScriptureRef = { ref: String(ref), text: String(text) };
      setDraft((prev) => {
        const alreadyAdded = prev.scripture.some((s) => s.ref === incoming.ref);
        if (alreadyAdded) return prev;
        return { ...prev, scripture: [...prev.scripture, incoming] };
      });
    }
  }

  function updateField<K extends keyof JournalEntryDraft>(
    key: K,
    value: JournalEntryDraft[K],
  ) {
    setDraft((prev) => ({ ...prev, [key]: value }));
  }

  async function handleSave() {
    if (!uid) return;
    if (!hasDraftContent(draft)) {
      showAlert(
        "Nothing to save",
        "Write at least one SOAP field before saving.",
      );
      return;
    }

    try {
      setSaving(true);
      if (id) {
        // Edit existing entry
        const changes: Partial<JournalEntry> = {
          title: draft.title ?? null,
          observation: draft.observation,
          application: draft.application,
          prayer: draft.prayer,
          tags: draft.tags,
          bookId: draft.bookId,
          chapter: draft.chapter,
          scripture: draft.scripture,
        };
        const result = await raceTimeout(updateEntry(uid, id, changes), SAVE_WAIT_MS);
        if (result.timedOut) {
          showAlert(
            "Not saved yet",
            "We can't reach the server. Your changes are still on this screen. Check your connection and tap Save again.",
          );
          return;
        }
      } else {
        entryIdRef.current ??= newEntryId(uid);
        // Keep a copy on the device first, so nothing is lost if this doesn't go through
        await saveJournalDraft(uid, { entryId: entryIdRef.current, draft });
        const write = addEntry(uid, draft, entryIdRef.current);
        // Even if it finishes later (back online), the copy is no longer needed,
        // and the entry counts for the plant only once it is really saved
        write
          .then(() => {
            waterFromActivity(uid);
            return clearJournalDraft(uid);
          })
          .catch(() => {});
        const result = await raceTimeout(write, SAVE_WAIT_MS);
        if (result.timedOut) {
          showAlert(
            "Not saved yet",
            "We can't reach the server, so it isn't saved yet. Your entry is kept on this device. Check your connection and tap Save again.",
          );
          return;
        }
        savedRef.current = true;
        entryIdRef.current = null;
      }
      router.replace("/(tabs)/journal");
    } catch (err) {
      console.error(err);
      showAlert("Unable to save", "Please try again in a moment.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <SafeAreaView
      edges={["top", "bottom"]}
      style={{ flex: 1, backgroundColor: theme.background }}
    >
      {/* Header */}
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
          paddingHorizontal: padH,
          paddingVertical: 12,
          borderBottomWidth: 1,
          borderBottomColor: theme.border,
          backgroundColor: theme.surface,
        }}
      >
        <TouchableOpacity
          onPress={() => router.replace("/(tabs)/journal")}
          activeOpacity={0.7}
          accessibilityRole="button"
          accessibilityLabel="Back to Journal"
          style={
            isTablet && {
              width: 44,
              height: 44,
              margin: -11,
              alignItems: "center",
              justifyContent: "center",
            }
          }
        >
          <Ionicons name="chevron-back" size={22} color={theme.textSecondary} />
        </TouchableOpacity>
        <Text
          style={{
            fontSize: 16,
            fontFamily: "Oswald_700Bold",
            letterSpacing: 0.5,
            color: theme.text,
          }}
        >
          {id ? "Edit SOAP Entry" : "New SOAP Entry"}
        </Text>
        <TouchableOpacity
          onPress={handleSave}
          disabled={saving}
          activeOpacity={0.8}
          style={{
            paddingHorizontal: 12,
            paddingVertical: 6,
            borderRadius: 999,
            backgroundColor: saving ? theme.border : theme.primary,
            // Tablets: a finger-sized button
            ...(isTablet && { minHeight: 44, minWidth: 80, justifyContent: "center", alignItems: "center" }),
          }}
        >
          {saving ? (
            <ActivityIndicator size="small" color={theme.primaryText} />
          ) : (
            <Text
              style={{
                color: theme.primaryText,
                fontSize: 12,
                fontWeight: "700",
                letterSpacing: 0.5,
              }}
            >
              Save
            </Text>
          )}
        </TouchableOpacity>
      </View>

      {/* Started from a calendar day: show which day this entry is for */}
      {!!draft.forDate && (
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            gap: 8,
            paddingHorizontal: padH,
            paddingVertical: 10,
            borderBottomWidth: 1,
            borderBottomColor: theme.border,
          }}
        >
          <Ionicons
            name="calendar-outline"
            size={14}
            color={theme.textSecondary}
          />
          <Text style={{ fontSize: 13, color: theme.textSecondary }}>
            For {formatDateKey(draft.forDate)}
          </Text>
        </View>
      )}

      {restored && (
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 8,
            paddingHorizontal: padH,
            paddingVertical: 10,
            borderBottomWidth: 1,
            borderBottomColor: theme.border,
          }}
        >
          <Text style={{ fontSize: 13, color: theme.textSecondary, flexShrink: 1 }}>
            Restored your unsaved entry.
          </Text>
          <TouchableOpacity
            accessibilityRole="button"
            onPress={() => {
              savedRef.current = true;
              entryIdRef.current = null;
              clearJournalDraft(uid);
              setRestored(false);
              setDraft({
                title: "",
                scripture: [],
                observation: "",
                application: "",
                prayer: "",
                tags: [],
                bookId: null,
                chapter: null,
                forDate: forDate ?? null,
              });
            }}
          >
            <Text style={{ fontSize: 13, fontWeight: "700", color: theme.text }}>
              Discard
            </Text>
          </TouchableOpacity>
        </View>
      )}

      {/* Loading spinner while prefilling edit mode */}
      {loading && (
        <View
          style={{ flex: 1, alignItems: "center", justifyContent: "center" }}
        >
          <ActivityIndicator size="large" color={theme.textSecondary} />
        </View>
      )}

      {/* Body */}
      {!loading && (
        <ScrollView
          contentContainerStyle={{
            paddingHorizontal: padH,
            paddingVertical: 16,
            gap: 16,
          }}
        >
          {/* S — Scripture */}
          <View style={{ gap: 6 }}>
            <Text
              style={{
                fontSize: 12,
                color: theme.textSecondary,
                letterSpacing: 0.6,
                textTransform: "uppercase",
              }}
            >
              S — Scripture
            </Text>

            {/* Render each attached verse */}
            {draft.scripture.map((s) => (
              <View
                key={s.ref}
                style={{
                  borderWidth: 1,
                  borderColor: theme.border,
                  backgroundColor: theme.surface,
                  borderRadius: 10,
                  paddingHorizontal: 12,
                  paddingVertical: 10,
                  gap: 4,
                  flexDirection: "row",
                  alignItems: "flex-start",
                }}
              >
                <View style={{ flex: 1, gap: 4 }}>
                  <Text
                    style={{
                      fontSize: 11,
                      fontWeight: "700",
                      letterSpacing: 1.2,
                      textTransform: "uppercase",
                      color: theme.textSecondary,
                    }}
                  >
                    {s.ref}
                  </Text>
                  <Text
                    style={{
                      fontSize: 14,
                      lineHeight: 20,
                      fontStyle: "italic",
                      color: theme.text,
                    }}
                  >
                    {s.text}
                  </Text>
                </View>
                {/* Remove verse */}
                <TouchableOpacity
                  accessibilityRole="button"
                  accessibilityLabel={`Remove ${s.ref}`}
                  onPress={() =>
                    setDraft((prev) => ({
                      ...prev,
                      scripture: prev.scripture.filter((v) => v.ref !== s.ref),
                    }))
                  }
                  activeOpacity={0.7}
                  style={{ padding: 4 }}
                >
                  <Ionicons
                    name="close-circle"
                    size={18}
                    color={theme.textSecondary}
                  />
                </TouchableOpacity>
              </View>
            ))}

            {/* Add verse button — always visible so more can be attached */}
            <TouchableOpacity
              activeOpacity={0.8}
              onPress={() => router.push("/(tabs)/bible-browser")}
              style={{
                borderWidth: 1,
                borderStyle: "dashed",
                borderColor: theme.border,
                borderRadius: 10,
                paddingHorizontal: 12,
                paddingVertical: 10,
                flexDirection: "row",
                alignItems: "center",
                gap: 8,
              }}
            >
              <Ionicons
                name="add-circle-outline"
                size={16}
                color={theme.textSecondary}
              />
              <Text style={{ fontSize: 13, color: theme.textSecondary }}>
                {draft.scripture.length > 0
                  ? "Attach another verse"
                  : "Attach a verse from the Bible"}
              </Text>
            </TouchableOpacity>
          </View>

          <View style={{ gap: 6 }}>
            <Text
              style={{
                fontSize: 12,
                color: theme.textSecondary,
                letterSpacing: 0.6,
                textTransform: "uppercase",
              }}
            >
              O — Observation
            </Text>
            <TextInput
              style={{
                borderWidth: 1,
                borderColor: theme.border,
                backgroundColor: theme.surface,
                borderRadius: 10,
                paddingHorizontal: 12,
                paddingVertical: 10,
                color: theme.text,
                fontSize: 14,
                minHeight: 80,
                textAlignVertical: "top",
              }}
              multiline
              placeholder="What does the text say?"
              placeholderTextColor={theme.textSecondary}
              value={draft.observation}
              onChangeText={(text) => updateField("observation", text)}
            />
          </View>

          <View style={{ gap: 6 }}>
            <Text
              style={{
                fontSize: 12,
                color: theme.textSecondary,
                letterSpacing: 0.6,
                textTransform: "uppercase",
              }}
            >
              A — Application
            </Text>
            <TextInput
              style={{
                borderWidth: 1,
                borderColor: theme.border,
                backgroundColor: theme.surface,
                borderRadius: 10,
                paddingHorizontal: 12,
                paddingVertical: 10,
                color: theme.text,
                fontSize: 14,
                minHeight: 80,
                textAlignVertical: "top",
              }}
              multiline
              placeholder="How does this apply to your life today?"
              placeholderTextColor={theme.textSecondary}
              value={draft.application}
              onChangeText={(text) => updateField("application", text)}
            />
          </View>

          <View style={{ gap: 6 }}>
            <Text
              style={{
                fontSize: 12,
                color: theme.textSecondary,
                letterSpacing: 0.6,
                textTransform: "uppercase",
              }}
            >
              P — Prayer
            </Text>
            <TextInput
              style={{
                borderWidth: 1,
                borderColor: theme.border,
                backgroundColor: theme.surface,
                borderRadius: 10,
                paddingHorizontal: 12,
                paddingVertical: 10,
                color: theme.text,
                fontSize: 14,
                minHeight: 80,
                textAlignVertical: "top",
              }}
              multiline
              placeholder="Write your response to God…"
              placeholderTextColor={theme.textSecondary}
              value={draft.prayer}
              onChangeText={(text) => updateField("prayer", text)}
            />
          </View>

          <View style={{ gap: 6 }}>
            <Text
              style={{
                fontSize: 12,
                color: theme.textSecondary,
                letterSpacing: 0.6,
                textTransform: "uppercase",
              }}
            >
              Title
            </Text>
            <TextInput
              style={{
                borderWidth: 1,
                borderColor: theme.border,
                backgroundColor: theme.surface,
                borderRadius: 10,
                paddingHorizontal: 12,
                paddingVertical: 8,
                color: theme.text,
                fontSize: 14,
              }}
              placeholder="Give this entry a short title…"
              placeholderTextColor={theme.textSecondary}
              value={draft.title ?? ""}
              onChangeText={(text) => updateField("title", text)}
            />
          </View>
        </ScrollView>
      )}
    </SafeAreaView>
  );
}
