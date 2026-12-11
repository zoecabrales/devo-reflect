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
import { createElement, useEffect, useRef, useState } from "react";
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
import { PlantArtUnavailable } from "./plantArtData";
import { publicUrl, renderPlantImage } from "./plantImage";
import { canMakePlantVideo, renderPlantVideo } from "./plantVideo";
import {
  plantImageFileName,
  plantShareLines,
  plantShareMessage,
  plantSharePath,
  type SharedPlant,
} from "./plantShare";

/** What the sheet makes: the growing video, or a still picture in two sizes. */
type Kind = "video" | ImageFormat;
const KINDS: { kind: Kind; label: string; icon: keyof typeof Ionicons.glyphMap }[] = [
  { kind: "video", label: "Video", icon: "videocam-outline" },
  { kind: "story", label: "Story", icon: "phone-portrait-outline" },
  { kind: "square", label: "Post", icon: "square-outline" },
];

/**
 * Sheet to share the plant as it is now: a short video of it growing from a
 * seed, or a picture, both with the Devo Reflect watermark (web app), and a
 * link to a public page showing the same plant.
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
  // Null until the browser has said whether it can make videos
  const [videoOk, setVideoOk] = useState<boolean | null>(null);
  const [chosen, setChosen] = useState<Kind | null>(null);
  const [progress, setProgress] = useState({ key: "", done: 0 });
  const [preview, setPreview] = useState<{ url: string; blob: Blob; key: string } | null>(null);
  const [busy, setBusy] = useState(false);
  // What could not be made because the plant's artwork did not download
  const [noArtKey, setNoArtKey] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const { height: windowHeight } = useWindowDimensions();
  const renderId = useRef(0);
  const previewRef = useRef(preview);
  useEffect(() => {
    previewRef.current = preview;
  }, [preview]);

  // A plant that has died is not shown growing; it keeps the picture
  const canVideo = videoOk === true && plant?.health !== "dead";
  const kind: Kind | null = videoOk === null ? null : (chosen ?? (canVideo ? "video" : "square"));
  const isVideo = kind === "video";
  const key = plant && kind ? `${plantSharePath(plant)}|${kind}` : "";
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
    if (!CAN_MAKE_IMAGES) return;
    let wanted = true;
    canMakePlantVideo().then((ok) => wanted && setVideoOk(ok));
    return () => {
      wanted = false;
    };
  }, []);

  useEffect(() => {
    const id = ++renderId.current; // a drawing still in progress is no longer wanted
    if (!plant || !kind || !CAN_MAKE_IMAGES) return;
    const made =
      kind === "video"
        ? renderPlantVideo(
            plant,
            (done) => id === renderId.current && setProgress({ key, done }),
            () => id !== renderId.current,
          )
        : renderPlantImage(plant, kind);
    made
      .then((blob) => {
        if (!blob || id !== renderId.current) return;
        const objectUrl = URL.createObjectURL(blob);
        setPreview((prev) => {
          if (prev) URL.revokeObjectURL(prev.url);
          return { url: objectUrl, blob, key };
        });
      })
      .catch((error) => {
        if (id !== renderId.current) return;
        // A picture would need the same artwork, so do not fall back to it
        if (error instanceof PlantArtUnavailable) setNoArtKey(key);
        else if (kind === "video") {
          // Fall back to the picture rather than leave the sheet empty
          setVideoOk(false);
          setChosen(null);
        } else setMessage("Could not create the picture.");
      });
  }, [plant, kind, key]);

  function close() {
    renderId.current++;
    if (preview) URL.revokeObjectURL(preview.url);
    setPreview(null);
    setMessage(null);
    setNoArtKey("");
    setChosen(null);
    onClose();
  }

  async function handleSharePicture() {
    if (!plant || !preview || !previewReady) return;
    setBusy(true);
    setMessage(null);
    try {
      const result = await shareOrDownload(
        preview.blob,
        isVideo ? plantImageFileName(plant).replace(/png$/, "mp4") : plantImageFileName(plant),
        plantShareMessage(plant, url),
      );
      if (result === "downloaded")
        setMessage(`${isVideo ? "Video" : "Picture"} saved to your downloads.`);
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
  const size = IMAGE_SIZES[kind === "square" ? "square" : "story"];
  // Keep the preview within the sheet on short screens
  const previewH = Math.min(kind === "square" ? 280 : 360, windowHeight * 0.38);
  const what = isVideo ? "video" : "picture";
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
              {noArtKey === key && !previewReady ? (
                <Text style={[styles.message, { color: theme.textSecondary }]}>
                  The plant’s artwork could not be downloaded. Check your connection, then close
                  this and open it again.
                </Text>
              ) : !preview || (isVideo && !previewReady) ? (
                <>
                  <ActivityIndicator color={theme.textSecondary} />
                  {isVideo && (
                    <Text style={[styles.message, { color: theme.textSecondary }]}>
                      Making the video… {Math.round((progress.key === key ? progress.done : 0) * 100)}%
                    </Text>
                  )}
                </>
              ) : preview.blob.type.startsWith("video/") ? (
                createElement("video", {
                  src: preview.url,
                  autoPlay: true,
                  loop: true,
                  muted: true,
                  playsInline: true,
                  "aria-label": "Preview of the video to share",
                  style: {
                    width: previewW,
                    height: previewH,
                    borderRadius: 10,
                    border: `1px solid ${theme.border}`,
                  },
                })
              ) : (
                <Image
                  source={{ uri: preview.url }}
                  style={[
                    styles.preview,
                    { width: previewW, height: previewH, borderColor: theme.border },
                  ]}
                  accessibilityLabel="Preview of the picture to share"
                />
              )}
            </View>

            <View style={styles.row}>
              {KINDS.filter((k) => k.kind !== "video" || canVideo).map((k) => {
                const on = kind === k.kind;
                return (
                  <TouchableOpacity
                    key={k.kind}
                    onPress={() => setChosen(k.kind)}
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
                      name={k.icon}
                      size={15}
                      color={on ? theme.primaryText : theme.text}
                    />
                    <Text
                      style={[styles.choiceText, { color: on ? theme.primaryText : theme.text }]}
                    >
                      {k.label}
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
                    {shareSheet ? `Share ${what}` : `Download ${what}`}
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
  previewWrap: { alignItems: "center", justifyContent: "center", gap: 8 },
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
