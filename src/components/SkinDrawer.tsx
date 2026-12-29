import React, { useRef, useState } from "react";
import {
  Check,
  ChevronDown,
  ChevronRight,
  Download,
  Image as ImageIcon,
  Palette,
  Pencil,
  Plus,
  Shuffle,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import {
  createDraftSkinFrom,
  exportSkinFile,
  generateRandomSkinDraft,
  mixHex,
  optimizeSkinImageFile,
  parseImportedSkin,
  relativeLuminance,
} from "../skins";
import type {
  SkinBevelStyle,
  SkinColors,
  SkinCornerStyle,
  SkinDefinition,
  SkinFaderCapStyle,
  SkinFontStyle,
  SkinImageFit,
  SkinTexture,
} from "../types";

type ImageSlotKey =
  | "background_image"
  | "titlebar_image"
  | "fader_cap_image"
  | "keycap_image"
  | "ticker_image";

const IMAGE_SLOT_CONFIG: Record<
  ImageSlotKey,
  {
    label: string;
    hint: string;
    maxWidth: number;
    maxHeight: number;
    preserveAlpha?: boolean;
  }
> = {
  background_image: {
    label: "Deck Faceplate",
    hint: "Full chassis & rack artwork",
    maxWidth: 1440,
    maxHeight: 900,
  },
  titlebar_image: {
    label: "Title Bar Banner",
    hint: "Top Windowshade strip",
    maxWidth: 1200,
    maxHeight: 160,
  },
  fader_cap_image: {
    label: "Fader Knob Sprite",
    hint: "Transparent PNG slider thumb",
    maxWidth: 128,
    maxHeight: 128,
    preserveAlpha: true,
  },
  keycap_image: {
    label: "Macro Key Texture",
    hint: "Custom button face artwork",
    maxWidth: 256,
    maxHeight: 256,
    preserveAlpha: true,
  },
  ticker_image: {
    label: "Bottom Ticker Strip",
    hint: "Now Playing & Discord bar",
    maxWidth: 1200,
    maxHeight: 160,
  },
};

const FIT_OPTIONS: Array<{ id: SkinImageFit; label: string }> = [
  { id: "cover", label: "Fill" },
  { id: "contain", label: "Fit" },
  { id: "tile", label: "Tile" },
  { id: "stretch", label: "Stretch" },
];

interface Props {
  skins: SkinDefinition[];
  activeSkinId: string;
  onSelectSkin: (skinId: string) => void;
  onPreviewSkin: (skin: SkinDefinition | null) => void;
  onSaveSkin: (skin: SkinDefinition) => Promise<SkinDefinition>;
  onDeleteSkin: (skinId: string) => Promise<void>;
  onClose: () => void;
}

const TEXTURE_OPTIONS: Array<{ id: SkinTexture; label: string }> = [
  { id: "brushed", label: "Brushed" },
  { id: "matte", label: "Matte" },
  { id: "scanlines", label: "CRT" },
  { id: "carbon", label: "Carbon" },
  { id: "grid", label: "Grid" },
  { id: "woodgrain", label: "Walnut" },
  { id: "noise", label: "Bead" },
];

const CAP_OPTIONS: Array<{ id: SkinFaderCapStyle; label: string }> = [
  { id: "metallic", label: "Metallic" },
  { id: "studio", label: "Studio" },
  { id: "neon", label: "Neon" },
  { id: "retro", label: "Retro" },
];

const BEVEL_OPTIONS: Array<{ id: SkinBevelStyle; label: string }> = [
  { id: "winamp", label: "Winamp" },
  { id: "flat", label: "Flat" },
  { id: "heavy", label: "Heavy" },
];

const CORNER_OPTIONS: Array<{ id: SkinCornerStyle; label: string }> = [
  { id: "classic", label: "Classic" },
  { id: "rack", label: "Rack" },
  { id: "rounded", label: "Rounded" },
];

const FONT_OPTIONS: Array<{ id: SkinFontStyle; label: string }> = [
  { id: "mono", label: "Mono" },
  { id: "clean", label: "Clean" },
  { id: "retro", label: "Retro" },
];

export const SkinDrawer: React.FC<Props> = ({
  skins,
  activeSkinId,
  onSelectSkin,
  onPreviewSkin,
  onSaveSkin,
  onDeleteSkin,
  onClose,
}) => {
  const [draft, setDraft] = useState<SkinDefinition | null>(null);
  const [showAdvancedColors, setShowAdvancedColors] = useState(false);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{
    kind: "error" | "ok";
    text: string;
  } | null>(null);

  const importInputRef = useRef<HTMLInputElement | null>(null);
  const imageInputRef = useRef<HTMLInputElement | null>(null);
  const activeImageSlotRef = useRef<ImageSlotKey>("background_image");

  const activeSkin = skins.find((s) => s.id === activeSkinId) ?? skins[0];

  const openEditor = (base: SkinDefinition) => {
    setFeedback(null);
    setShowAdvancedColors(false);
    const nextDraft = createDraftSkinFrom(base);
    setDraft(nextDraft);
    onPreviewSkin(nextDraft);
  };

  const updateDraft = (updater: (prev: SkinDefinition) => SkinDefinition) => {
    setDraft((prev) => {
      if (!prev) return prev;
      const next = updater(prev);
      onPreviewSkin(next);
      return next;
    });
  };

  const handleRemixDraft = () => {
    setFeedback(null);
    updateDraft((prev) => generateRandomSkinDraft(prev));
  };

  const handleApplyStarter = (starterId: string) => {
    const found = skins.find((s) => s.id === starterId);
    if (!found || !draft) return;
    updateDraft((prev) => ({
      ...structuredClone(found),
      id: prev.id,
      name: prev.name,
      author: prev.author,
      builtin: false,
      fader_cap_style: found.fader_cap_style ?? "metallic",
      bevel_style: found.bevel_style ?? "winamp",
      font_style: found.font_style ?? "mono",
      lcd_glow: Boolean(found.lcd_glow),
      background_fit: found.background_fit ?? "cover",
      panel_opacity: found.panel_opacity ?? 0.52,
    }));
  };

  const handleCancelEdit = () => {
    setDraft(null);
    setFeedback(null);
    onPreviewSkin(null);
  };

  const handleCloseDrawer = () => {
    setDraft(null);
    onPreviewSkin(null);
    onClose();
  };

  const handleSaveDraft = async () => {
    if (!draft) return;
    if (!draft.name.trim()) {
      setFeedback({
        kind: "error",
        text: "Please enter a name for your skin.",
      });
      return;
    }
    setSaving(true);
    setFeedback(null);
    try {
      const saved = await onSaveSkin(draft);
      setDraft(null);
      onPreviewSkin(null);
      setFeedback({ kind: "ok", text: `Saved "${saved.name}"` });
    } catch (err) {
      setFeedback({
        kind: "error",
        text: err instanceof Error ? err.message : String(err),
      });
    } finally {
      setSaving(false);
    }
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    setFeedback(null);
    try {
      const text = await file.text();
      const imported = parseImportedSkin(text);
      const saved = await onSaveSkin(imported);
      setFeedback({ kind: "ok", text: `Loaded skin "${saved.name}"` });
    } catch (err) {
      setFeedback({
        kind: "error",
        text: err instanceof Error ? err.message : "Could not load skin file.",
      });
    }
  };

  const openImagePicker = (slot: ImageSlotKey) => {
    activeImageSlotRef.current = slot;
    imageInputRef.current?.click();
  };

  const handleImageSlotUpload = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file || !draft) return;

    const slot = activeImageSlotRef.current;
    const cfg = IMAGE_SLOT_CONFIG[slot];
    setFeedback(null);

    try {
      const dataUrl = await optimizeSkinImageFile(file, {
        maxWidth: cfg.maxWidth,
        maxHeight: cfg.maxHeight,
        preserveAlpha: cfg.preserveAlpha,
      });
      updateDraft((prev) => {
        const next: SkinDefinition = { ...prev, [slot]: dataUrl };
        if (slot === "background_image" && !prev.background_image) {
          next.background_opacity = 0.85;
          next.panel_opacity = 0.42;
        }
        return next;
      });
    } catch (err) {
      setFeedback({
        kind: "error",
        text: err instanceof Error ? err.message : "Could not load image file.",
      });
    }
  };

  const handleDelete = async (e: React.MouseEvent, skin: SkinDefinition) => {
    e.stopPropagation();
    setFeedback(null);
    try {
      await onDeleteSkin(skin.id);
      setFeedback({ kind: "ok", text: `Deleted "${skin.name}"` });
    } catch (err) {
      setFeedback({
        kind: "error",
        text: err instanceof Error ? err.message : String(err),
      });
    }
  };

  const handlePrimaryColorPick = (
    field:
      | "bg_frame"
      | "bg_surface"
      | "bg_elevated"
      | "bg_lcd"
      | "accent"
      | "brand_lcd"
      | "text_primary"
      | "danger",
    hex: string
  ) => {
    updateDraft((prev) => {
      const colors = { ...prev.colors, [field]: hex };
      if (field === "bg_frame") {
        const isLight = relativeLuminance(hex) > 0.52;
        colors.bg_canvas = mixHex(hex, "#000000", isLight ? 0.91 : 0.65);
        colors.bg_recessed = mixHex(hex, "#000000", isLight ? 0.92 : 0.55);
      } else if (field === "text_primary") {
        colors.text_secondary = mixHex(hex, colors.bg_frame, 0.68);
        colors.text_muted = mixHex(hex, colors.bg_frame, 0.44);
      }
      return { ...prev, colors };
    });
  };

  const handleDirectColorPick = (field: keyof SkinColors, hex: string) => {
    updateDraft((prev) => ({
      ...prev,
      colors: { ...prev.colors, [field]: hex },
    }));
  };

  const customSkins = skins.filter((s) => !s.builtin);
  const builtinSkins = skins.filter((s) => s.builtin);

  return (
    <aside className="inspector-pane">
      <div className="inspector-header">
        <h2 className="inspector-title">
          {draft ? "SKIN STUDIO" : "WINAMP SKINS"}
        </h2>
        <div className="inspector-header-actions">
          {draft && (
            <button
              type="button"
              className="btn btn-sm"
              onClick={handleRemixDraft}
              title="Generate random palette & hardware finish"
            >
              <Shuffle size={11} />
              Remix
            </button>
          )}
          <button
            type="button"
            className="drawer-close-btn"
            onClick={handleCloseDrawer}
            title="Close drawer"
            aria-label="Close drawer"
          >
            <X size={14} />
          </button>
        </div>
      </div>

      <input
        ref={importInputRef}
        type="file"
        accept=".json,.ctrldeck-skin.json,application/json"
        style={{ display: "none" }}
        onChange={(e) => void handleImportFile(e)}
      />

      <input
        ref={imageInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/gif"
        style={{ display: "none" }}
        onChange={(e) => void handleImageSlotUpload(e)}
      />

      <div className="inspector-scroll">
        {feedback && (
          <div className={`skin-feedback ${feedback.kind}`}>
            <span>{feedback.text}</span>
            <button
              type="button"
              className="skin-feedback-dismiss"
              onClick={() => setFeedback(null)}
              aria-label="Dismiss message"
            >
              <X size={11} />
            </button>
          </div>
        )}

        {!draft ? (
          <>
            <div className="skin-top-actions">
              <button
                type="button"
                className="btn btn-accent-outline"
                onClick={() => openEditor(activeSkin)}
              >
                <Plus size={13} />
                Design Skin
              </button>
              <button
                type="button"
                className="btn"
                onClick={() => importInputRef.current?.click()}
              >
                <Upload size={13} />
                Load Skin
              </button>
            </div>

            {customSkins.length > 0 && (
              <div className="panel-section">
                <div className="section-label">
                  <span>Your Skins</span>
                  <span>{customSkins.length}</span>
                </div>
                <div className="skin-list">
                  {customSkins.map((skin) => (
                    <SkinCard
                      key={skin.id}
                      skin={skin}
                      active={skin.id === activeSkinId}
                      onSelect={() => onSelectSkin(skin.id)}
                      onEdit={(e) => {
                        e.stopPropagation();
                        openEditor(skin);
                      }}
                      onExport={(e) => {
                        e.stopPropagation();
                        exportSkinFile(skin);
                      }}
                      onDelete={(e) => void handleDelete(e, skin)}
                    />
                  ))}
                </div>
              </div>
            )}

            <div className="panel-section">
              <div className="section-label">
                <span>Built-in Library</span>
                <span>{builtinSkins.length}</span>
              </div>
              <div className="skin-list">
                {builtinSkins.map((skin) => (
                  <SkinCard
                    key={skin.id}
                    skin={skin}
                    active={skin.id === activeSkinId}
                    onSelect={() => onSelectSkin(skin.id)}
                    onEdit={(e) => {
                      e.stopPropagation();
                      openEditor(skin);
                    }}
                    onExport={(e) => {
                      e.stopPropagation();
                      exportSkinFile(skin);
                    }}
                  />
                ))}
              </div>
            </div>
          </>
        ) : (
          <>
            <div className="panel-section">
              <div className="section-label">
                <span>Skin Details</span>
                <span className="skin-live-tag">LIVE PREVIEW</span>
              </div>
              <div className="field-row">
                <div className="field-col">
                  <label className="field-caption">Skin Name</label>
                  <input
                    className="input"
                    value={draft.name}
                    maxLength={40}
                    onChange={(e) =>
                      updateDraft((p) => ({ ...p, name: e.target.value }))
                    }
                    placeholder="My Custom Deck"
                  />
                </div>
              </div>
              <div className="field-row">
                <div className="field-col">
                  <label className="field-caption">Author</label>
                  <input
                    className="input"
                    value={draft.author}
                    maxLength={32}
                    onChange={(e) =>
                      updateDraft((p) => ({ ...p, author: e.target.value }))
                    }
                    placeholder="Your name"
                  />
                </div>
                <div className="field-col">
                  <label className="field-caption">Load Base Style</label>
                  <select
                    className="select"
                    value=""
                    onChange={(e) => {
                      if (e.target.value) handleApplyStarter(e.target.value);
                    }}
                  >
                    <option value="">Copy from...</option>
                    {skins.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>

            <div className="panel-section">
              <div className="section-label">
                <span>Color Palette</span>
              </div>
              <div className="skin-color-grid">
                <ColorPickerCell
                  label="Chassis"
                  value={draft.colors.bg_frame}
                  onChange={(hex) => handlePrimaryColorPick("bg_frame", hex)}
                />
                <ColorPickerCell
                  label="Surface"
                  value={draft.colors.bg_surface}
                  onChange={(hex) => handlePrimaryColorPick("bg_surface", hex)}
                />
                <ColorPickerCell
                  label="Keys & Trim"
                  value={draft.colors.bg_elevated}
                  onChange={(hex) => handlePrimaryColorPick("bg_elevated", hex)}
                />
                <ColorPickerCell
                  label="LCD Screen"
                  value={draft.colors.bg_lcd}
                  onChange={(hex) => handlePrimaryColorPick("bg_lcd", hex)}
                />
                <ColorPickerCell
                  label="Accent / VU"
                  value={draft.colors.accent}
                  onChange={(hex) => handlePrimaryColorPick("accent", hex)}
                />
                <ColorPickerCell
                  label="Ticker LCD"
                  value={draft.colors.brand_lcd}
                  onChange={(hex) => handlePrimaryColorPick("brand_lcd", hex)}
                />
                <ColorPickerCell
                  label="Text"
                  value={draft.colors.text_primary}
                  onChange={(hex) =>
                    handlePrimaryColorPick("text_primary", hex)
                  }
                />
                <ColorPickerCell
                  label="Alert / Mute"
                  value={draft.colors.danger}
                  onChange={(hex) => handlePrimaryColorPick("danger", hex)}
                />
              </div>

              <button
                type="button"
                className="btn-ghost skin-advanced-toggle"
                onClick={() => setShowAdvancedColors((v) => !v)}
              >
                {showAdvancedColors ? (
                  <ChevronDown size={12} />
                ) : (
                  <ChevronRight size={12} />
                )}
                <span>Fine-tune recessed, LED & muted tones</span>
              </button>

              {showAdvancedColors && (
                <div className="skin-color-grid">
                  <ColorPickerCell
                    label="Backdrop"
                    value={draft.colors.bg_canvas}
                    onChange={(hex) => handleDirectColorPick("bg_canvas", hex)}
                  />
                  <ColorPickerCell
                    label="Recessed Bay"
                    value={draft.colors.bg_recessed}
                    onChange={(hex) =>
                      handleDirectColorPick("bg_recessed", hex)
                    }
                  />
                  <ColorPickerCell
                    label="LED Active"
                    value={draft.colors.led_green}
                    onChange={(hex) => handleDirectColorPick("led_green", hex)}
                  />
                  <ColorPickerCell
                    label="Subtext"
                    value={draft.colors.text_secondary}
                    onChange={(hex) =>
                      handleDirectColorPick("text_secondary", hex)
                    }
                  />
                  <ColorPickerCell
                    label="Muted Text"
                    value={draft.colors.text_muted}
                    onChange={(hex) => handleDirectColorPick("text_muted", hex)}
                  />
                </div>
              )}
            </div>

            <div className="panel-section">
              <div className="section-label">
                <span>Surface Finish</span>
              </div>
              <div className="skin-pill-grid">
                {TEXTURE_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    className={`skin-seg-btn ${
                      draft.texture === opt.id ? "active" : ""
                    }`}
                    onClick={() =>
                      updateDraft((p) => ({ ...p, texture: opt.id }))
                    }
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              <div className="section-label" style={{ marginTop: 6 }}>
                <span>Fader Cap Hardware</span>
              </div>
              <div className="skin-seg-row">
                {CAP_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    className={`skin-seg-btn ${
                      (draft.fader_cap_style ?? "metallic") === opt.id
                        ? "active"
                        : ""
                    }`}
                    onClick={() =>
                      updateDraft((p) => ({ ...p, fader_cap_style: opt.id }))
                    }
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              <div className="section-label" style={{ marginTop: 6 }}>
                <span>Bevel Depth</span>
              </div>
              <div className="skin-seg-row">
                {BEVEL_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    className={`skin-seg-btn ${
                      (draft.bevel_style ?? "winamp") === opt.id ? "active" : ""
                    }`}
                    onClick={() =>
                      updateDraft((p) => ({ ...p, bevel_style: opt.id }))
                    }
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              <div className="section-label" style={{ marginTop: 6 }}>
                <span>Corner Style</span>
              </div>
              <div className="skin-seg-row">
                {CORNER_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    className={`skin-seg-btn ${
                      draft.corner_style === opt.id ? "active" : ""
                    }`}
                    onClick={() =>
                      updateDraft((p) => ({ ...p, corner_style: opt.id }))
                    }
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              <div className="section-label" style={{ marginTop: 6 }}>
                <span>Typography</span>
              </div>
              <div className="skin-seg-row">
                {FONT_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    className={`skin-seg-btn ${
                      (draft.font_style ?? "mono") === opt.id ? "active" : ""
                    }`}
                    onClick={() =>
                      updateDraft((p) => ({ ...p, font_style: opt.id }))
                    }
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              <div className="toggle-row" style={{ marginTop: 6 }}>
                <div>
                  <div className="toggle-title">LCD Phosphor Glow</div>
                  <div className="toggle-desc">
                    Soft retro glow on LCD readouts &amp; ticker
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={Boolean(draft.lcd_glow)}
                  className={`toggle ${draft.lcd_glow ? "on" : ""}`}
                  onClick={() =>
                    updateDraft((p) => ({ ...p, lcd_glow: !p.lcd_glow }))
                  }
                />
              </div>
            </div>

            <div className="panel-section">
              <div className="section-label">
                <span>Winamp Artwork Slots</span>
                <span className="mono">Auto-Fit</span>
              </div>

              {/* Primary Deck Faceplate Image */}
              <ImageSlotRow
                label={IMAGE_SLOT_CONFIG.background_image.label}
                hint={IMAGE_SLOT_CONFIG.background_image.hint}
                image={draft.background_image}
                onUpload={() => openImagePicker("background_image")}
                onClear={() =>
                  updateDraft((p) => ({ ...p, background_image: null }))
                }
              />

              {draft.background_image && (
                <div className="skin-art-controls">
                  <div className="field-col">
                    <div className="field-caption">
                      <span>Image Fit</span>
                    </div>
                    <div className="skin-seg-row">
                      {FIT_OPTIONS.map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          className={`skin-seg-btn ${
                            (draft.background_fit ?? "cover") === opt.id
                              ? "active"
                              : ""
                          }`}
                          onClick={() =>
                            updateDraft((p) => ({
                              ...p,
                              background_fit: opt.id,
                            }))
                          }
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="field-col">
                    <div className="field-caption">
                      <span>Artwork Strength</span>
                      <span className="mono">
                        {Math.round(draft.background_opacity * 100)}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0.05}
                      max={1.0}
                      step={0.01}
                      value={draft.background_opacity}
                      onChange={(e) =>
                        updateDraft((p) => ({
                          ...p,
                          background_opacity: Number(e.target.value),
                        }))
                      }
                    />
                  </div>

                  <div className="field-col">
                    <div className="field-caption">
                      <span>Panel Tint (0% = Pure Art)</span>
                      <span className="mono">
                        {Math.round((draft.panel_opacity ?? 0.52) * 100)}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0.0}
                      max={1.0}
                      step={0.01}
                      value={draft.panel_opacity ?? 0.52}
                      onChange={(e) =>
                        updateDraft((p) => ({
                          ...p,
                          panel_opacity: Number(e.target.value),
                        }))
                      }
                    />
                  </div>
                </div>
              )}

              {/* Classic Per-Zone Winamp Bitmap Slots */}
              <div className="skin-slot-stack">
                <ImageSlotRow
                  label={IMAGE_SLOT_CONFIG.titlebar_image.label}
                  hint={IMAGE_SLOT_CONFIG.titlebar_image.hint}
                  image={draft.titlebar_image}
                  onUpload={() => openImagePicker("titlebar_image")}
                  onClear={() =>
                    updateDraft((p) => ({ ...p, titlebar_image: null }))
                  }
                />
                <ImageSlotRow
                  label={IMAGE_SLOT_CONFIG.fader_cap_image.label}
                  hint={IMAGE_SLOT_CONFIG.fader_cap_image.hint}
                  image={draft.fader_cap_image}
                  onUpload={() => openImagePicker("fader_cap_image")}
                  onClear={() =>
                    updateDraft((p) => ({ ...p, fader_cap_image: null }))
                  }
                />
                <ImageSlotRow
                  label={IMAGE_SLOT_CONFIG.keycap_image.label}
                  hint={IMAGE_SLOT_CONFIG.keycap_image.hint}
                  image={draft.keycap_image}
                  onUpload={() => openImagePicker("keycap_image")}
                  onClear={() =>
                    updateDraft((p) => ({ ...p, keycap_image: null }))
                  }
                />
                <ImageSlotRow
                  label={IMAGE_SLOT_CONFIG.ticker_image.label}
                  hint={IMAGE_SLOT_CONFIG.ticker_image.hint}
                  image={draft.ticker_image}
                  onUpload={() => openImagePicker("ticker_image")}
                  onClear={() =>
                    updateDraft((p) => ({ ...p, ticker_image: null }))
                  }
                />
              </div>
            </div>

            <div className="skin-editor-footer">
              <button
                type="button"
                className="btn"
                onClick={handleCancelEdit}
                disabled={saving}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => void handleSaveDraft()}
                disabled={saving}
              >
                <Palette size={13} />
                {saving ? "Saving..." : "Save & Apply"}
              </button>
            </div>
          </>
        )}
      </div>
    </aside>
  );
};

interface ImageSlotRowProps {
  label: string;
  hint: string;
  image?: string | null;
  onUpload: () => void;
  onClear: () => void;
}

const ImageSlotRow: React.FC<ImageSlotRowProps> = ({
  label,
  hint,
  image,
  onUpload,
  onClear,
}) => (
  <div className="skin-image-slot">
    <div
      className={`skin-image-thumb ${image ? "has-img" : ""}`}
      style={image ? { backgroundImage: `url("${image}")` } : undefined}
      aria-hidden="true"
    >
      {!image && <ImageIcon size={14} />}
    </div>
    <div className="skin-image-slot-meta">
      <div className="skin-image-slot-title">{label}</div>
      <div className="skin-image-slot-hint">{hint}</div>
    </div>
    <div className="skin-image-slot-actions">
      <button
        type="button"
        className="btn btn-sm"
        onClick={onUpload}
        title={image ? `Replace ${label}` : `Upload ${label}`}
      >
        {image ? "Swap" : "Add"}
      </button>
      {image && (
        <button
          type="button"
          className="skin-mini-btn danger"
          onClick={onClear}
          title={`Remove ${label}`}
          aria-label={`Remove ${label}`}
        >
          <X size={12} />
        </button>
      )}
    </div>
  </div>
);

interface SkinCardProps {
  skin: SkinDefinition;
  active: boolean;
  onSelect: () => void;
  onEdit: (e: React.MouseEvent) => void;
  onExport: (e: React.MouseEvent) => void;
  onDelete?: (e: React.MouseEvent) => void;
}

const SkinCard: React.FC<SkinCardProps> = ({
  skin,
  active,
  onSelect,
  onEdit,
  onExport,
  onDelete,
}) => {
  const cap = skin.fader_cap_style ?? "metallic";
  const hasAnyArt = Boolean(
    skin.background_image ||
      skin.titlebar_image ||
      skin.fader_cap_image ||
      skin.keycap_image ||
      skin.ticker_image
  );
  return (
    <div
      role="button"
      tabIndex={0}
      className={`skin-card ${active ? "active" : ""}`}
      onClick={onSelect}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onSelect();
        }
      }}
    >
      <div className="skin-swatch-strip" aria-hidden="true">
        <span style={{ background: skin.colors.bg_frame }} />
        <span style={{ background: skin.colors.bg_elevated }} />
        <span style={{ background: skin.colors.bg_lcd }} />
        <span style={{ background: skin.colors.accent }} />
        <span style={{ background: skin.colors.brand_lcd }} />
      </div>

      <div className="skin-card-meta">
        <div className="skin-card-name">
          {active && <Check size={12} className="skin-active-check" />}
          <span>{skin.name}</span>
        </div>
        <div className="skin-card-sub">
          {skin.texture} · {cap}
          {skin.lcd_glow ? " · glow" : ""}
          {hasAnyArt ? " · art" : ""}
        </div>
      </div>

      <div className="skin-card-actions">
        <button
          type="button"
          className="skin-mini-btn"
          onClick={onEdit}
          title={skin.builtin ? "Clone & customize skin" : "Edit skin"}
          aria-label={skin.builtin ? "Clone & customize skin" : "Edit skin"}
        >
          <Pencil size={12} />
        </button>
        <button
          type="button"
          className="skin-mini-btn"
          onClick={onExport}
          title="Export skin (.ctrldeck-skin.json)"
          aria-label="Export skin"
        >
          <Download size={12} />
        </button>
        {onDelete && (
          <button
            type="button"
            className="skin-mini-btn danger"
            onClick={onDelete}
            title="Delete custom skin"
            aria-label="Delete custom skin"
          >
            <Trash2 size={12} />
          </button>
        )}
      </div>
    </div>
  );
};

interface ColorPickerCellProps {
  label: string;
  value: string;
  onChange: (hex: string) => void;
}

const ColorPickerCell: React.FC<ColorPickerCellProps> = ({
  label,
  value,
  onChange,
}) => (
  <label className="skin-color-cell">
    <input
      type="color"
      className="skin-color-input"
      value={value}
      onChange={(e) => onChange(e.target.value)}
    />
    <span className="skin-color-info">
      <span className="skin-color-label">{label}</span>
      <span className="skin-color-hex">{value.toUpperCase()}</span>
    </span>
  </label>
);
