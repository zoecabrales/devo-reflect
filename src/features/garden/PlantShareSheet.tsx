import { AppModal, SheetHandle } from "@/src/components";
import type { Theme } from "@/src/constants/theme";
import {
  CAN_MAKE_IMAGES,
  type ImageFormat,
  IMAGE_SIZES,
  prefersShareSheet,
  shareOrDownload,
} from "@/src/features/shareImage/verseImage";
import { Ionicons } from "@expo/vector-icons";
import { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Image,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from "react-native";
import { publicUrl, renderPlantImage } from "./plantImage";
import {
  plantImageFileName,
  plantShareLines,
  plantShareMessage,
  plantSharePath,
  type SharedPlant,
} from "./plantShare";

/**
 * Sheet to share the plant as it is now: a picture with the Devo Reflect
 * watermark (web app) and a link to a public page showing the same plant.
 */
export function PlantShareSheet({
  plant,
  theme,
  onClose,
}: {
  plant: SharedPlant | null;
  theme: Theme;
  onClose: () => void;
}) {
  const [format, setFormat] = useState<ImageFormat>("square");
  const [preview, setPreview] = useState<{ url: string; blob: Blob; key: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const { height: windowHeight } = useWindowDimensions();
  const renderId = useRef(0);
  const previewRef = useRef(preview);
  useEffect(() => {
    previewRef.current = preview;
  }, [preview]);

  const key = plant ? `${plantSharePath(plant)}|${format}` : "";
  const previewReady = preview !== null && preview.key === key;
  const url = plant ? publicUrl(plantSharePath(plant)) : null;

  // Release the last picture's memory when the sheet goes away
  useEffect(
    () => () => {
      renderId.current++;
      if (previewRef.current) URL.revokeObjectURL(previewRef.current.url);
    },
    [],
  );

  useEffect(() => {
    const id = ++renderId.current; // a drawing still in progress is no longer wanted
    if (!plant || !CAN_MAKE_IMAGES) return;
    renderPlantImage(plant, format)
      .then((blob) => {
        if (id !== renderId.current) return;
        const objectUrl = URL.createObjectURL(blob);
        setPreview((prev) => {
          if (prev) URL.revokeObjectURL(prev.url);
          return { url: objectUrl, blob, key };
        });
      })
      .catch(() => {
        if (id === renderId.current) setMessage("Could not create the picture.");
      });
  }, [plant, format, key]);

  function close() {
    renderId.current++;
    if (preview) URL.revokeObjectURL(preview.url);
    setPreview(null);
    setMessage(null);
    onClose();
  }

  async function handleSharePicture() {
    if (!plant || !preview || !previewReady) return;
    setBusy(true);
    setMessage(null);
    try {
      const result = await shareOrDownload(
        preview.blob,
        plantImageFileName(plant),
        plantShareMessage(plant, url),
      );
      if (result === "downloaded") setMessage("Picture saved to your downloads.");
      else if (result === "shared") close();
    } finally {
      setBusy(false);
    }
  }

  async function handleCopyLink() {
    if (!url) return;
    try {
      await navigator.clipboard.writeText(url);
      setMessage("Link copied.");
    } catch {
      setMessage("Could not copy the link in this browser.");
    }
  }

  async function handleShareMessage() {
    if (!plant) return;
    try {
      await Share.share({ message: plantShareMessage(plant, url) });
    } catch {
      // Closing the share dialog is not a problem
    }
  }

  const shareSheet = prefersShareSheet();
  const size = IMAGE_SIZES[format];
  // Keep the preview within the sheet on short screens
  const previewH = Math.min(format === "story" ? 360 : 280, windowHeight * 0.38);
  const previewW = (previewH * size.w) / size.h;
  const outline = [styles.btn, styles.btnOutline, { borderColor: theme.border }];

  return (
    <AppModal
      visible={plant !== null}
      onClose={close}
      animationType="slide"
      overlayStyle={styles.overlay}
      cardStyle={[styles.sheet, { backgroundColor: theme.surface, borderColor: theme.border }]}
    >
      <SheetHandle style={styles.handle} />
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.header}>
          <Text style={[styles.title, { color: theme.text }]}>
            Share your {plant ? plantShareLines(plant).title.toLowerCase() : "plant"}
          </Text>
          <TouchableOpacity
            onPress={close}
            hitSlop={10}
            accessibilityRole="button"
            accessibilityLabel="Close"
            activeOpacity={0.7}
          >
            <Ionicons name="close" size={22} color={theme.textSecondary} />
          </TouchableOpacity>
        </View>

        {CAN_MAKE_IMAGES ? (
          <>
            <View style={[styles.previewWrap, { height: previewH }]}>
              {preview ? (
                <Image
                  source={{ uri: preview.url }}
                  style={[
                    styles.preview,
                    { width: previewW, height: previewH, borderColor: theme.border },
                  ]}
                  accessibilityLabel="Preview of the picture to share"
                />
              ) : (
                <ActivityIndicator color={theme.textSecondary} />
              )}
            </View>

            <View style={styles.row}>
              {(["square", "story"] as ImageFormat[]).map((f) => {
                const on = format === f;
                return (
                  <TouchableOpacity
                    key={f}
                    onPress={() => setFormat(f)}
                    style={[
                      styles.choice,
                      {
                        borderColor: on ? theme.primary : theme.border,
                        backgroundColor: on ? theme.primary : "transparent",
                      },
                    ]}
                    accessibilityRole="button"
                    accessibilityState={{ selected: on }}
                    activeOpacity={0.8}
                  >
                    <Ionicons
                      name={f === "square" ? "square-outline" : "phone-portrait-outline"}
                      size={15}
                      color={on ? theme.primaryText : theme.text}
                    />
                    <Text
                      style={[styles.choiceText, { color: on ? theme.primaryText : theme.text }]}
                    >
                      {f === "square" ? "Post" : "Story"}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            {message && (
              <Text style={[styles.message, { color: theme.textSecondary }]}>{message}</Text>
            )}

            <TouchableOpacity
              onPress={handleSharePicture}
              disabled={!previewReady || busy}
              style={[
                styles.btn,
                { backgroundColor: theme.primary },
                (!previewReady || busy) && styles.disabled,
              ]}
              accessibilityRole="button"
              activeOpacity={0.85}
            >
              {busy ? (
                <ActivityIndicator color={theme.primaryText} />
              ) : (
                <>
                  <Ionicons
                    name={shareSheet ? "share-social-outline" : "download-outline"}
                    size={18}
                    color={theme.primaryText}
                  />
                  <Text style={[styles.btnText, { color: theme.primaryText }]}>
                    {shareSheet ? "Share picture" : "Download picture"}
                  </Text>
                </>
              )}
            </TouchableOpacity>
            <TouchableOpacity
              onPress={handleCopyLink}
              style={outline}
              accessibilityRole="button"
              activeOpacity={0.85}
            >
              <Ionicons name="link-outline" size={17} color={theme.text} />
              <Text style={[styles.btnText, { color: theme.text }]}>Copy link</Text>
            </TouchableOpacity>
            <Text style={[styles.hint, { color: theme.textSecondary }]}>
              The link opens a page showing your plant as it is today. It does not show your name.
            </Text>
          </>
        ) : (
          // Phone build: pictures need the web app; the message and link work everywhere
          <TouchableOpacity
            onPress={handleShareMessage}
            style={[styles.btn, { backgroundColor: theme.primary }]}
            accessibilityRole="button"
            activeOpacity={0.85}
          >
            <Ionicons name="share-outline" size={18} color={theme.primaryText} />
            <Text style={[styles.btnText, { color: theme.primaryText }]}>Share</Text>
          </TouchableOpacity>
        )}
      </ScrollView>
    </AppModal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, justifyContent: "flex-end", backgroundColor: "rgba(0,0,0,0.45)" },
  sheet: {
    maxHeight: "92%",
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    borderTopWidth: 1,
    borderLeftWidth: 1,
    borderRightWidth: 1,
    paddingTop: 12,
  },
  handle: {
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: "#888",
    alignSelf: "center",
    marginBottom: 8,
    opacity: 0.4,
  },
  scroll: { flexGrow: 0 },
  content: { paddingHorizontal: 22, paddingTop: 4, paddingBottom: 28, gap: 12 },
  header: { flexDirection: "row", alignItems: "center", gap: 12 },
  title: { flex: 1, fontSize: 16, fontWeight: "700" },
  previewWrap: { alignItems: "center", justifyContent: "center" },
  preview: { borderRadius: 10, borderWidth: 1 },
  row: { flexDirection: "row", gap: 8 },
  choice: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    borderWidth: 1,
    borderRadius: 10,
    paddingVertical: 9,
  },
  choiceText: { fontSize: 13, fontWeight: "600" },
  message: { fontSize: 12, lineHeight: 17 },
  btn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    borderRadius: 12,
    paddingVertical: 13,
  },
  btnOutline: { borderWidth: 1 },
  btnText: { fontSize: 14, fontWeight: "700" },
  disabled: { opacity: 0.5 },
  hint: { fontSize: 11, lineHeight: 16, textAlign: "center" },
});
