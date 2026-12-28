import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  Palette,
  Wand2,
  MessageSquareText,
  Eraser,
  Brush,
  Smile,
  Clapperboard,
  Video,
  Upload,
  X,
  Download,
  Loader2,
  AlertCircle,
  Check,
  Copy,
  RefreshCw,
  Search,
  ZoomIn,
  Info,
  Trash2,
  FileText,
} from 'lucide-react';
import {
  ChatPreset,
  HumanizeResult,
  RETAKE_EXPRESSIONS,
  fetchAiStyles,
  fetchVideoStyles,
  fetchChatPresets,
  submitAiArt,
  submitEnhance,
  submitChatEdit,
  submitRemoveObject,
  submitInpaint,
  submitRetake,
  submitVideoStyle,
  submitVideoCustom,
  queryVideoTask,
  submitHumanizeCheck,
} from '../api/aiMorph';

type ToolId =
  | 'aimorph'
  | 'enhance'
  | 'edit-chat'
  | 'remove-object'
  | 'inpaint'
  | 'retake'
  | 'video-style'
  | 'video-custom'
  | 'humanize';

interface ToolDef {
  id: ToolId;
  label: string;
  title: string;
  description: string;
  icon: React.ComponentType<{ className?: string }>;
  isVideo?: boolean;
}

const TOOLS: ToolDef[] = [
  {
    id: 'aimorph',
    label: 'AI Art',
    title: 'AI Art Generator',
    description: 'Badilisha picha yako kuwa sanaa ya AI kwa kuchagua style kati ya mamia ya mitindo.',
    icon: Palette,
  },
  {
    id: 'enhance',
    label: 'Enhance',
    title: 'AI Enhancer HD',
    description: 'Ongeza ubora, ung’avu na uhalisia wa picha zenye ukungu kwa sekunde chache.',
    icon: Wand2,
  },
  {
    id: 'edit-chat',
    label: 'Chat Edit',
    title: 'Chat Edit (Prompt)',
    description: 'Hariri picha kwa kuandika maelekezo unayotaka au kuchagua preset iliyopo.',
    icon: MessageSquareText,
  },
  {
    id: 'remove-object',
    label: 'Remove Object',
    title: 'Remove Object',
    description: 'Ondoa vitu au watu wasiotakiwa kwenye picha moja kwa moja kwa AI.',
    icon: Eraser,
  },
  {
    id: 'inpaint',
    label: 'Inpaint',
    title: 'AI Inpaint',
    description: 'Pakia picha pamoja na mask (au chora mask moja kwa moja) kujaza eneo ulilochagua.',
    icon: Brush,
  },
  {
    id: 'retake',
    label: 'Retake',
    title: 'Retake Expression',
    description: 'Badilisha muonekano au hisia ya uso kwenye picha kuwa Calm, Smile, Surprise, Sad, au Funny.',
    icon: Smile,
  },
  {
    id: 'video-style',
    label: 'Video Style',
    title: 'AI Video Style',
    description: 'Geuza picha yako kuwa video fupi ya AI kwa kuchagua style ya video.',
    icon: Clapperboard,
    isVideo: true,
  },
  {
    id: 'video-custom',
    label: 'Video Custom',
    title: 'AI Video Custom',
    description: 'Tengeneza video kutoka kwenye picha kwa kuandika prompt yako mwenyewe.',
    icon: Video,
    isVideo: true,
  },
  {
    id: 'humanize',
    label: 'Humanize',
    title: 'AI Humanize & ZeroGPT',
    description: 'Kagua maandishi kwa ZeroGPT na uyapate yakiwa na uhalisia wa kibinadamu.',
    icon: FileText,
  },
];

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

interface ImageDropzoneProps {
  label: string;
  file: File | null;
  previewUrl: string | null;
  onSelect: (file: File | null) => void;
  hint?: string;
}

const ImageDropzone: React.FC<ImageDropzoneProps> = ({
  label,
  file,
  previewUrl,
  onSelect,
  hint = 'JPG, PNG au WEBP (kiwango cha juu 15MB)',
}) => {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [dragging, setDragging] = useState(false);

  const handleFile = (f?: File | null) => {
    if (!f) return;
    if (!f.type.startsWith('image/')) return;
    onSelect(f);
  };

  return (
    <div className="space-y-2">
      <label className="block text-sm font-medium text-slate-200">{label}</label>
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          handleFile(e.target.files?.[0] || null);
          e.target.value = '';
        }}
      />

      {file && previewUrl ? (
        <div className="relative rounded-xl border border-[#2c2c4a] bg-[#131324] overflow-hidden group">
          <img
            src={previewUrl}
            alt={label}
            className="w-full max-h-64 object-contain bg-[#0b0b14]"
          />
          <div className="flex items-center justify-between gap-3 px-3.5 py-2.5 border-t border-[#262640]">
            <div className="min-w-0">
              <p className="text-xs font-medium text-slate-200 truncate">{file.name}</p>
              <p className="text-[11px] text-slate-400 tabular-nums">{formatFileSize(file.size)}</p>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => inputRef.current?.click()}
                className="px-2.5 py-1.5 text-xs font-medium text-slate-200 bg-[#1f1f38] hover:bg-[#2a2a4a] rounded-lg transition-colors cursor-pointer whitespace-nowrap"
              >
                Badilisha
              </button>
              <button
                type="button"
                onClick={() => onSelect(null)}
                aria-label="Ondoa picha"
                className="p-1.5 text-slate-400 hover:text-red-400 hover:bg-red-500/10 rounded-lg transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragging(false);
            handleFile(e.dataTransfer.files?.[0] || null);
          }}
          className={`w-full rounded-xl border border-dashed px-4 py-8 flex flex-col items-center justify-center gap-2.5 text-center transition-all cursor-pointer ${
            dragging
              ? 'border-[#7c3aed] bg-[#7c3aed]/10'
              : 'border-[#323254] bg-[#131324] hover:border-[#7c3aed]/70 hover:bg-[#191930]'
          }`}
        >
          <div className="w-11 h-11 rounded-xl bg-[#7c3aed]/15 text-[#a78bfa] flex items-center justify-center">
            <Upload className="w-5 h-5" />
          </div>
          <div className="space-y-0.5">
            <p className="text-sm font-medium text-slate-200">
              Bonyeza kupakia au buruta picha hapa
            </p>
            <p className="text-xs text-slate-400">{hint}</p>
          </div>
        </button>
      )}
    </div>
  );
};

interface MaskPainterProps {
  imageUrl: string;
  onSaveMask: (file: File) => void;
  onClose: () => void;
}

const MaskPainterModal: React.FC<MaskPainterProps> = ({ imageUrl, onSaveMask, onClose }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawingRef = useRef(false);
  const [brushSize, setBrushSize] = useState(28);
  const [dims, setDims] = useState({ w: 512, h: 512 });

  useEffect(() => {
    const img = new Image();
    img.onload = () => {
      const maxDim = 640;
      const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
      const w = Math.max(64, Math.round(img.width * scale));
      const h = Math.max(64, Math.round(img.height * scale));
      setDims({ w, h });
      const canvas = canvasRef.current;
      if (canvas) {
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (ctx) ctx.clearRect(0, 0, w, h);
      }
    };
    img.src = imageUrl;
  }, [imageUrl]);

  const getPos = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * canvas.width,
      y: ((e.clientY - rect.top) / rect.height) * canvas.height,
    };
  };

  const drawDot = (x: number, y: number) => {
    const ctx = canvasRef.current?.getContext('2d');
    if (!ctx) return;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(x, y, brushSize / 2, 0, Math.PI * 2);
    ctx.fill();
  };

  const handleClear = () => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (canvas && ctx) ctx.clearRect(0, 0, canvas.width, canvas.height);
  };

  const handleExport = () => {
    const srcCanvas = canvasRef.current;
    if (!srcCanvas) return;
    // Build strict black background + white mask PNG
    const out = document.createElement('canvas');
    out.width = srcCanvas.width;
    out.height = srcCanvas.height;
    const ctx = out.getContext('2d');
    if (!ctx) return;
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, out.width, out.height);
    ctx.drawImage(srcCanvas, 0, 0);
    out.toBlob((blob) => {
      if (!blob) return;
      const maskFile = new File([blob], 'mask.png', { type: 'image/png' });
      onSaveMask(maskFile);
      onClose();
    }, 'image/png');
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-[#161627] border border-[#2c2c4a] rounded-2xl w-full max-w-2xl overflow-hidden shadow-2xl animate-fadeIn">
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-[#262640]">
          <h3 className="text-sm font-semibold text-white">Chora Mask (Eneo Jeupe)</h3>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-white rounded-lg cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 flex flex-col items-center gap-4">
          <div className="relative rounded-xl overflow-hidden border border-[#2c2c4a] bg-black max-h-[60vh]">
            <img
              src={imageUrl}
              alt="Base"
              style={{ width: dims.w, maxWidth: '100%', height: 'auto' }}
              className="block select-none pointer-events-none"
            />
            <canvas
              ref={canvasRef}
              onPointerDown={(e) => {
                drawingRef.current = true;
                e.currentTarget.setPointerCapture(e.pointerId);
                const p = getPos(e);
                drawDot(p.x, p.y);
              }}
              onPointerMove={(e) => {
                if (!drawingRef.current) return;
                const p = getPos(e);
                drawDot(p.x, p.y);
              }}
              onPointerUp={() => {
                drawingRef.current = false;
              }}
              onPointerCancel={() => {
                drawingRef.current = false;
              }}
              className="absolute inset-0 w-full h-full opacity-75 touch-none cursor-crosshair"
            />
          </div>

          <div className="w-full flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <span className="text-xs text-slate-300">Brashi:</span>
              <input
                type="range"
                min={8}
                max={72}
                value={brushSize}
                onChange={(e) => setBrushSize(Number(e.target.value))}
                className="w-32 accent-[#7c3aed]"
              />
              <span className="text-xs font-mono tabular-nums text-slate-300">{brushSize}px</span>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleClear}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-200 bg-[#22223b] hover:bg-[#2d2d4e] rounded-lg cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Futa</span>
              </button>
              <button
                type="button"
                onClick={handleExport}
                className="px-4 py-2 text-xs font-semibold text-white bg-gradient-to-r from-[#7c3aed] to-[#6366f1] hover:opacity-95 rounded-lg cursor-pointer"
              >
                Tumia Mask Hii
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export const AIMorphView: React.FC = () => {
  const [activeTool, setActiveTool] = useState<ToolId>('aimorph');

  // Config lists fetched from backend
  const [artStyles, setArtStyles] = useState<string[]>([]);
  const [videoStyles, setVideoStyles] = useState<string[]>([]);
  const [chatPresets, setChatPresets] = useState<ChatPreset[]>([]);
  const [configLoading, setConfigLoading] = useState(true);
  const [configError, setConfigError] = useState<string | null>(null);

  // Shared primary photo
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);

  // Inpaint mask
  const [maskFile, setMaskFile] = useState<File | null>(null);
  const [maskPreview, setMaskPreview] = useState<string | null>(null);
  const [showMaskPainter, setShowMaskPainter] = useState(false);

  // Tool parameters
  const [styleSearch, setStyleSearch] = useState('');
  const [selectedStyle, setSelectedStyle] = useState('3d');
  const [strength, setStrength] = useState(50);
  const [gender, setGender] = useState<'female' | 'male'>('female');

  const [selectedPresetId, setSelectedPresetId] = useState('');
  const [chatPrompt, setChatPrompt] = useState('');

  const [expression, setExpression] = useState<string>(RETAKE_EXPRESSIONS[0]);

  const [videoStyleSearch, setVideoStyleSearch] = useState('');
  const [selectedVideoStyle, setSelectedVideoStyle] = useState('With Snowman');
  const [videoGender, setVideoGender] = useState<'female' | 'male'>('female');
  const [videoPrompt, setVideoPrompt] = useState('');

  // Humanize / ZeroGPT state
  const [humanizeInput, setHumanizeInput] = useState('');
  const [humanizeResult, setHumanizeResult] = useState<HumanizeResult | null>(null);
  const [copiedHumanize, setCopiedHumanize] = useState(false);

  // Processing & Results
  const [submitting, setSubmitting] = useState(false);
  const [loadingMessage, setLoadingMessage] = useState('Inachakata picha yako...');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [resultImages, setResultImages] = useState<string[]>([]);
  const [resultMeta, setResultMeta] = useState<string | null>(null);
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);

  // Video polling state
  const [videoTaskId, setVideoTaskId] = useState<string | null>(null);
  const [manualTaskId, setManualTaskId] = useState('');
  const [videoStatus, setVideoStatus] = useState<'idle' | 'pending' | 'success' | 'failed'>('idle');
  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const [videoProgress, setVideoProgress] = useState<number>(0);
  const [videoStatusText, setVideoStatusText] = useState<string>('');
  const [pollCountdown, setPollCountdown] = useState<number>(15);
  const [copiedTask, setCopiedTask] = useState(false);

  const pollIntervalRef = useRef<number | null>(null);
  const countdownRef = useRef<number | null>(null);
  const pollCountRef = useRef<number>(0);

  // Manage object URLs cleanly
  const handleSetPhoto = (file: File | null) => {
    if (photoPreview) URL.revokeObjectURL(photoPreview);
    setPhotoFile(file);
    setPhotoPreview(file ? URL.createObjectURL(file) : null);
  };

  const handleSetMask = (file: File | null) => {
    if (maskPreview) URL.revokeObjectURL(maskPreview);
    setMaskFile(file);
    setMaskPreview(file ? URL.createObjectURL(file) : null);
  };

  useEffect(() => {
    return () => {
      if (photoPreview) URL.revokeObjectURL(photoPreview);
      if (maskPreview) URL.revokeObjectURL(maskPreview);
    };
  }, [photoPreview, maskPreview]);

  // Load styles, video styles, and chat presets from backend
  const loadConfigs = useCallback(async () => {
    setConfigLoading(true);
    setConfigError(null);
    try {
      const [stylesRes, vStylesRes, presetsRes] = await Promise.allSettled([
        fetchAiStyles(),
        fetchVideoStyles(),
        fetchChatPresets(),
      ]);

      if (stylesRes.status === 'fulfilled' && stylesRes.value.styles?.length) {
        setArtStyles(stylesRes.value.styles);
        setSelectedStyle((prev) =>
          stylesRes.value.styles.includes(prev) ? prev : stylesRes.value.styles[0]
        );
      }
      if (vStylesRes.status === 'fulfilled' && vStylesRes.value.styles?.length) {
        setVideoStyles(vStylesRes.value.styles);
        setSelectedVideoStyle((prev) =>
          vStylesRes.value.styles.includes(prev) ? prev : vStylesRes.value.styles[0]
        );
      }
      if (presetsRes.status === 'fulfilled' && presetsRes.value.presets?.length) {
        setChatPresets(presetsRes.value.presets);
      }

      if (
        stylesRes.status === 'rejected' &&
        vStylesRes.status === 'rejected' &&
        presetsRes.status === 'rejected'
      ) {
        setConfigError('Imeshindwa kupakia orodha ya styles kutoka kwenye seva.');
      }
    } finally {
      setConfigLoading(false);
    }
  }, []);

  useEffect(() => {
    loadConfigs();
  }, [loadConfigs]);

  const stopPolling = useCallback(() => {
    if (pollIntervalRef.current !== null) {
      window.clearInterval(pollIntervalRef.current);
      pollIntervalRef.current = null;
    }
    if (countdownRef.current !== null) {
      window.clearInterval(countdownRef.current);
      countdownRef.current = null;
    }
  }, []);

  const checkVideoOnce = useCallback(
    async (taskId: string) => {
      try {
        const state = await queryVideoTask(taskId);
        const st = String(state.status || '').toLowerCase();
        const foundUrl =
          state.video_url || state.url || state.download_url || state.result_url || '';

        if (st === 'success' || state.file_id || foundUrl) {
          stopPolling();
          setVideoStatus('success');
          setVideoProgress(100);
          setVideoUrl(foundUrl || null);
          setVideoStatusText(
            foundUrl
              ? 'Video imekamilika!'
              : `Video imekamilika (File ID: ${state.file_id || 'tayari'}).`
          );
          return;
        }

        if (st === 'fail' || st === 'generatefailed' || st === 'failed') {
          stopPolling();
          setVideoStatus('failed');
          setErrorMsg(
            state.error || 'Utengenezaji wa video umeshindwa kwenye seva. Tafadhali jaribu tena.'
          );
          setVideoStatusText('Imeshindwa.');
          return;
        }

        pollCountRef.current += 1;
        const estimated = Math.min(92, Math.max(12, pollCountRef.current * 14));
        setVideoProgress(typeof state.progress === 'number' ? state.progress : estimated);
        setVideoStatusText(`Inatengenezwa... (${state.status || 'Inasubiri seva'})`);
      } catch (err: any) {
        setVideoStatusText(err?.message || 'Inasubiri majibu ya seva...');
      }
    },
    [stopPolling]
  );

  const startPolling = useCallback(
    (taskId: string) => {
      stopPolling();
      pollCountRef.current = 0;
      setVideoTaskId(taskId);
      setVideoUrl(null);
      setVideoStatus('pending');
      setVideoProgress(10);
      setVideoStatusText('Inatengenezwa...');
      setPollCountdown(15);

      checkVideoOnce(taskId);

      countdownRef.current = window.setInterval(() => {
        setPollCountdown((prev) => (prev <= 1 ? 15 : prev - 1));
      }, 1000);

      pollIntervalRef.current = window.setInterval(() => {
        setPollCountdown(15);
        checkVideoOnce(taskId);
      }, 15000);
    },
    [checkVideoOnce, stopPolling]
  );

  useEffect(() => {
    return () => stopPolling();
  }, [stopPolling]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (activeTool === 'humanize') {
      const cleaned = humanizeInput.trim();
      if (!cleaned) {
        setErrorMsg('Tafadhali andika au bandika maandishi kwanza.');
        return;
      }
      setSubmitting(true);
      setLoadingMessage('Inakagua maandishi...');
      try {
        const res = await submitHumanizeCheck(cleaned);
        setHumanizeResult(res);
        setResultMeta(`AI Humanize · ZeroGPT · ${cleaned.split(/\s+/).filter(Boolean).length} maneno`);
      } catch (err: any) {
        setErrorMsg(err?.message || 'Imeshindwa kukagua maandishi. Tafadhali jaribu tena.');
      } finally {
        setSubmitting(false);
      }
      return;
    }

    if (!photoFile) {
      setErrorMsg('Tafadhali pakia picha kwanza kabla ya kuendelea.');
      return;
    }

    if (activeTool === 'inpaint' && !maskFile) {
      setErrorMsg('Tafadhali pakia mask au chora mask kwenye picha kabla ya kubonyeza Jaza.');
      return;
    }
    if (activeTool === 'edit-chat' && !chatPrompt.trim() && !selectedPresetId) {
      setErrorMsg('Tafadhali andika prompt au chagua preset.');
      return;
    }
    if (activeTool === 'video-custom' && !videoPrompt.trim()) {
      setErrorMsg('Tafadhali andika prompt ya video.');
      return;
    }

    setSubmitting(true);

    try {
      if (activeTool === 'aimorph') {
        setLoadingMessage('Inatengeneza AI Art (picha 4)...');
        const res = await submitAiArt(photoFile, selectedStyle, strength, gender);
        setResultImages(res.results?.length ? res.results : [res.result]);
        setResultMeta(`AI Art · ${selectedStyle} · Strength ${strength}% · ${gender}`);
      } else if (activeTool === 'enhance') {
        setLoadingMessage('Inaboresha ubora wa picha (HD)...');
        const res = await submitEnhance(photoFile);
        setResultImages(res.results?.length ? res.results : [res.result]);
        setResultMeta('AI Enhance HD');
      } else if (activeTool === 'edit-chat') {
        setLoadingMessage('Inahariri picha kulingana na maelekezo...');
        const res = await submitChatEdit(photoFile, chatPrompt.trim(), selectedPresetId);
        setResultImages(res.results?.length ? res.results : [res.result]);
        setResultMeta(`Chat Edit${selectedPresetId ? ` · ${selectedPresetId}` : ''}`);
      } else if (activeTool === 'remove-object') {
        setLoadingMessage('Inaondoa vitu visivyotakiwa...');
        const res = await submitRemoveObject(photoFile);
        setResultImages(res.results?.length ? res.results : [res.result]);
        setResultMeta('Remove Object');
      } else if (activeTool === 'inpaint' && maskFile) {
        setLoadingMessage('Inajaza eneo la mask...');
        const res = await submitInpaint(photoFile, maskFile);
        setResultImages(res.results?.length ? res.results : [res.result]);
        setResultMeta('AI Inpaint');
      } else if (activeTool === 'retake') {
        setLoadingMessage(`Inabadilisha hisia ya uso (${expression})...`);
        const res = await submitRetake(photoFile, expression);
        setResultImages(res.results?.length ? res.results : [res.result]);
        setResultMeta(`Retake · ${expression}`);
      } else if (activeTool === 'video-style') {
        setLoadingMessage('Inaanzisha utengenezaji wa video...');
        const res = await submitVideoStyle(photoFile, selectedVideoStyle, videoGender);
        setResultImages([]);
        setResultMeta(`Video Style · ${selectedVideoStyle}`);
        startPolling(res.task_id);
      } else if (activeTool === 'video-custom') {
        setLoadingMessage('Inaanzisha utengenezaji wa video custom...');
        const res = await submitVideoCustom(photoFile, videoPrompt.trim());
        setResultImages([]);
        setResultMeta('Video Custom');
        startPolling(res.task_id);
      }
    } catch (err: any) {
      setErrorMsg(err?.message || 'Hitilafu imetokea. Tafadhali jaribu tena.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDownloadImage = async (url: string, idx: number) => {
    try {
      const res = await fetch(url);
      const blob = await res.blob();
      const objUrl = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = objUrl;
      a.download = `bmw-ai-${activeTool}-${idx + 1}.png`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(objUrl), 2000);
    } catch {
      const a = document.createElement('a');
      a.href = url;
      a.download = `bmw-ai-${activeTool}-${idx + 1}.png`;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      a.click();
    }
  };

  const handleCopyTaskId = async () => {
    if (!videoTaskId) return;
    try {
      await navigator.clipboard.writeText(videoTaskId);
      setCopiedTask(true);
      setTimeout(() => setCopiedTask(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleManualTaskCheck = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = manualTaskId.trim();
    if (!cleaned) return;
    setErrorMsg(null);
    startPolling(cleaned);
  };

  const filteredArtStyles = artStyles.filter((s) =>
    s.toLowerCase().includes(styleSearch.trim().toLowerCase())
  );
  const filteredVideoStyles = videoStyles.filter((s) =>
    s.toLowerCase().includes(videoStyleSearch.trim().toLowerCase())
  );

  const currentTool = TOOLS.find((t) => t.id === activeTool) || TOOLS[0];
  const isVideoTab = Boolean(currentTool.isVideo);

  const isTextTab = activeTool === 'humanize';

  const submitButtonLabel =
    activeTool === 'aimorph'
      ? 'Tengeneza'
      : activeTool === 'enhance'
        ? 'Enhance'
        : activeTool === 'edit-chat'
          ? 'Hariri'
          : activeTool === 'remove-object'
            ? 'Futa'
            : activeTool === 'inpaint'
              ? 'Jaza'
              : activeTool === 'retake'
                ? 'Badilisha'
                : activeTool === 'humanize'
                  ? 'Kagua / Humanize'
                  : 'Tengeneza Video';

  return (
    <div className="min-h-screen bg-[#0f0f1a] text-slate-100 flex flex-col">
      <div className="flex-1 w-full max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-6 lg:py-8">
        <div className="flex flex-col lg:flex-row gap-6 items-start">
          {/* Left Sidebar (Desktop) / Horizontal Scroll Tabs (Mobile) */}
          <aside className="w-full lg:w-64 lg:shrink-0 lg:sticky lg:top-20 bg-[#151526] border border-[#252540] rounded-2xl p-3 lg:p-4">
            <div className="hidden lg:block px-2 pb-3 mb-3 border-b border-[#252540]">
              <h1 className="text-lg font-bold text-white tracking-tight">BMW AI Studio</h1>
              <p className="text-xs text-slate-400 mt-0.5">
                Photo &amp; Video Editor
              </p>
            </div>

            <nav
              aria-label="AI Studio Tools"
              className="flex lg:flex-col gap-1.5 overflow-x-auto scrollbar-none pb-1 lg:pb-0"
            >
              {TOOLS.map((tool) => {
                const Icon = tool.icon;
                const isActive = activeTool === tool.id;
                return (
                  <button
                    key={tool.id}
                    type="button"
                    onClick={() => {
                      setActiveTool(tool.id);
                      setErrorMsg(null);
                    }}
                    className={`flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-sm font-medium whitespace-nowrap shrink-0 transition-all cursor-pointer text-left ${
                      isActive
                        ? 'bg-[#7c3aed] text-white shadow-[0_6px_20px_rgba(124,58,237,0.35)]'
                        : 'text-slate-300 hover:bg-[#1f1f38] hover:text-white'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{tool.label}</span>
                  </button>
                );
              })}
            </nav>

            {configLoading ? (
              <p className="hidden lg:block mt-4 pt-3 border-t border-[#252540] px-2 text-[11px] text-slate-400">
                Inapakia mitindo ya AI...
              </p>
            ) : (
              <div className="hidden lg:flex flex-col gap-1 mt-4 pt-3 border-t border-[#252540] px-2 text-[11px] text-slate-400 tabular-nums">
                <span>AI Art Styles: {artStyles.length || 0}</span>
                <span>Video Styles: {videoStyles.length || 0}</span>
                <span>Chat Presets: {chatPresets.length || 0}</span>
              </div>
            )}
          </aside>

          {/* Main Workspace */}
          <div className="flex-1 min-w-0 w-full space-y-6">
            {/* Tool Header */}
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 pb-4 border-b border-[#252540]">
              <div>
                <h2 className="text-2xl sm:text-3xl font-bold text-white tracking-tight text-balance">
                  {currentTool.title}
                </h2>
                <p className="text-sm text-slate-400 mt-1">{currentTool.description}</p>
              </div>
              {configError && (
                <button
                  type="button"
                  onClick={loadConfigs}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-[#a78bfa] hover:text-white cursor-pointer shrink-0"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Jaribu kupakia styles tena</span>
                </button>
              )}
            </div>

            {/* Error Alert */}
            {errorMsg && (
              <div
                role="alert"
                className="flex items-start justify-between gap-3 rounded-xl bg-red-500/10 border border-red-500/40 px-4 py-3 text-sm text-red-200 animate-fadeIn"
              >
                <div className="flex items-start gap-2.5">
                  <AlertCircle className="w-5 h-5 text-red-400 shrink-0 mt-0.5" />
                  <span>{errorMsg}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setErrorMsg(null)}
                  className="p-1 text-red-300 hover:text-white rounded-lg cursor-pointer shrink-0"
                  aria-label="Funga ujumbe wa kosa"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            )}

            {/* Split Editor: Form + Results */}
            <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
              {/* Left Form Card */}
              <form
                onSubmit={handleSubmit}
                className="xl:col-span-5 bg-[#151526] border border-[#252540] rounded-2xl p-5 sm:p-6 space-y-5 animate-fadeIn"
              >
                {/* Primary Image Upload (hidden on text-only Humanize tab) */}
                {!isTextTab && (
                  <ImageDropzone
                    label={activeTool === 'inpaint' ? '1. Pakia Picha Kuu' : 'Pakia Picha'}
                    file={photoFile}
                    previewUrl={photoPreview}
                    onSelect={handleSetPhoto}
                  />
                )}

                {isTextTab && (
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <label htmlFor="humanize-input" className="text-sm font-medium text-slate-200">
                        Weka Maandishi
                      </label>
                      <span className="text-xs text-slate-400 tabular-nums">
                        {humanizeInput.trim() ? humanizeInput.trim().split(/\s+/).length : 0} maneno · {humanizeInput.length} / 10,000
                      </span>
                    </div>
                    <textarea
                      id="humanize-input"
                      rows={8}
                      maxLength={10000}
                      value={humanizeInput}
                      onChange={(e) => setHumanizeInput(e.target.value)}
                      placeholder="Andika au bandika maandishi yako hapa ili kukagua au kuyafanya yaonekane ya asili..."
                      className="w-full rounded-xl bg-[#0f0f1a] border border-[#2c2c4a] focus:border-[#7c3aed] focus:outline-none px-3.5 py-3 text-sm text-white placeholder:text-slate-500 resize-y leading-relaxed"
                    />
                    {humanizeInput && (
                      <div className="flex justify-end">
                        <button
                          type="button"
                          onClick={() => {
                            setHumanizeInput('');
                            setHumanizeResult(null);
                            setErrorMsg(null);
                          }}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-300 hover:text-white bg-[#1f1f38] hover:bg-[#2a2a4a] rounded-lg transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Futa Maandishi</span>
                        </button>
                      </div>
                    )}
                  </div>
                )}

                {/* Tool-Specific Controls */}
                {activeTool === 'aimorph' && (
                  <div className="space-y-4">
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <label htmlFor="ai-style-select" className="text-sm font-medium text-slate-200">
                          Style
                        </label>
                        <span className="text-xs text-slate-400 tabular-nums">
                          {filteredArtStyles.length} chaguo
                        </span>
                      </div>
                      <div className="relative">
                        <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          type="text"
                          value={styleSearch}
                          onChange={(e) => setStyleSearch(e.target.value)}
                          placeholder="Tafuta style (mf. 3d, Miyazaki, comic)..."
                          className="w-full rounded-xl bg-[#0f0f1a] border border-[#2c2c4a] focus:border-[#7c3aed] focus:outline-none pl-9 pr-3 py-2 text-sm text-white placeholder:text-slate-500"
                        />
                      </div>
                      <select
                        id="ai-style-select"
                        value={selectedStyle}
                        onChange={(e) => setSelectedStyle(e.target.value)}
                        className="w-full rounded-xl bg-[#0f0f1a] border border-[#2c2c4a] focus:border-[#7c3aed] focus:outline-none px-3 py-2.5 text-sm text-white"
                      >
                        {(filteredArtStyles.length ? filteredArtStyles : artStyles).map((st) => (
                          <option key={st} value={st}>
                            {st}
                          </option>
                        ))}
                        {artStyles.length === 0 && <option value="3d">3d</option>}
                      </select>
                    </div>

                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <label htmlFor="strength-range" className="text-sm font-medium text-slate-200">
                          Strength
                        </label>
                        <span className="text-sm font-mono tabular-nums text-[#a78bfa]">
                          {strength}
                        </span>
                      </div>
                      <input
                        id="strength-range"
                        type="range"
                        min={1}
                        max={100}
                        value={strength}
                        onChange={(e) => setStrength(Number(e.target.value))}
                        className="w-full accent-[#7c3aed] cursor-pointer"
                      />
                    </div>

                    <div className="space-y-2">
                      <label htmlFor="ai-gender-select" className="block text-sm font-medium text-slate-200">
                        Gender
                      </label>
                      <select
                        id="ai-gender-select"
                        value={gender}
                        onChange={(e) => setGender(e.target.value as 'female' | 'male')}
                        className="w-full rounded-xl bg-[#0f0f1a] border border-[#2c2c4a] focus:border-[#7c3aed] focus:outline-none px-3 py-2.5 text-sm text-white"
                      >
                        <option value="female">Female</option>
                        <option value="male">Male</option>
                      </select>
                    </div>
                  </div>
                )}

                {activeTool === 'edit-chat' && (
                  <div className="space-y-4">
                    <div className="space-y-2">
                      <label htmlFor="preset-select" className="block text-sm font-medium text-slate-200">
                        Preset (Hiari)
                      </label>
                      <select
                        id="preset-select"
                        value={selectedPresetId}
                        onChange={(e) => {
                          const val = e.target.value;
                          setSelectedPresetId(val);
                          const found = chatPresets.find((p) => p.style_id === val);
                          if (found && !chatPrompt.trim()) {
                            setChatPrompt(found.style_name);
                          }
                        }}
                        className="w-full rounded-xl bg-[#0f0f1a] border border-[#2c2c4a] focus:border-[#7c3aed] focus:outline-none px-3 py-2.5 text-sm text-white"
                      >
                        <option value="">-- Chagua Preset --</option>
                        {chatPresets.map((preset) => (
                          <option key={preset.style_id} value={preset.style_id}>
                            {preset.style_name}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="space-y-2">
                      <label htmlFor="chat-prompt" className="block text-sm font-medium text-slate-200">
                        Prompt (Maelekezo ya Kuhariri)
                      </label>
                      <textarea
                        id="chat-prompt"
                        rows={3}
                        value={chatPrompt}
                        onChange={(e) => setChatPrompt(e.target.value)}
                        placeholder="Mfano: Badilisha mandhari ya nyuma iwe pwani wakati wa machweo..."
                        className="w-full rounded-xl bg-[#0f0f1a] border border-[#2c2c4a] focus:border-[#7c3aed] focus:outline-none px-3 py-2.5 text-sm text-white placeholder:text-slate-500 resize-none"
                      />
                    </div>
                  </div>
                )}

                {activeTool === 'inpaint' && (
                  <div className="space-y-3">
                    <ImageDropzone
                      label="2. Pakia Mask (Picha ya Eneo Jeupe)"
                      file={maskFile}
                      previewUrl={maskPreview}
                      onSelect={handleSetMask}
                      hint="Sehemu nyeupe ndiyo itakayobadilishwa"
                    />
                    {photoPreview && (
                      <button
                        type="button"
                        onClick={() => setShowMaskPainter(true)}
                        className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-[#1f1f38] hover:bg-[#2a2a4a] text-sm font-medium text-[#c4b5fd] border border-[#323254] transition-colors cursor-pointer"
                      >
                        <Brush className="w-4 h-4" />
                        <span>Au Chora Mask Moja kwa Moja</span>
                      </button>
                    )}
                  </div>
                )}

                {activeTool === 'retake' && (
                  <div className="space-y-2">
                    <label htmlFor="expression-select" className="block text-sm font-medium text-slate-200">
                      Expression (Hisia ya Uso)
                    </label>
                    <select
                      id="expression-select"
                      value={expression}
                      onChange={(e) => setExpression(e.target.value)}
                      className="w-full rounded-xl bg-[#0f0f1a] border border-[#2c2c4a] focus:border-[#7c3aed] focus:outline-none px-3 py-2.5 text-sm text-white"
                    >
                      {RETAKE_EXPRESSIONS.map((exp) => (
                        <option key={exp} value={exp}>
                          {exp}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                {activeTool === 'video-style' && (
                  <div className="space-y-4">
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <label htmlFor="video-style-select" className="text-sm font-medium text-slate-200">
                          Video Style
                        </label>
                        <span className="text-xs text-slate-400 tabular-nums">
                          {filteredVideoStyles.length} chaguo
                        </span>
                      </div>
                      <div className="relative">
                        <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          type="text"
                          value={videoStyleSearch}
                          onChange={(e) => setVideoStyleSearch(e.target.value)}
                          placeholder="Tafuta video style..."
                          className="w-full rounded-xl bg-[#0f0f1a] border border-[#2c2c4a] focus:border-[#7c3aed] focus:outline-none pl-9 pr-3 py-2 text-sm text-white placeholder:text-slate-500"
                        />
                      </div>
                      <select
                        id="video-style-select"
                        value={selectedVideoStyle}
                        onChange={(e) => setSelectedVideoStyle(e.target.value)}
                        className="w-full rounded-xl bg-[#0f0f1a] border border-[#2c2c4a] focus:border-[#7c3aed] focus:outline-none px-3 py-2.5 text-sm text-white"
                      >
                        {(filteredVideoStyles.length ? filteredVideoStyles : videoStyles).map(
                          (vs) => (
                            <option key={vs} value={vs}>
                              {vs}
                            </option>
                          )
                        )}
                        {videoStyles.length === 0 && (
                          <option value="With Snowman">With Snowman</option>
                        )}
                      </select>
                    </div>

                    <div className="space-y-2">
                      <label htmlFor="video-gender-select" className="block text-sm font-medium text-slate-200">
                        Gender
                      </label>
                      <select
                        id="video-gender-select"
                        value={videoGender}
                        onChange={(e) => setVideoGender(e.target.value as 'female' | 'male')}
                        className="w-full rounded-xl bg-[#0f0f1a] border border-[#2c2c4a] focus:border-[#7c3aed] focus:outline-none px-3 py-2.5 text-sm text-white"
                      >
                        <option value="female">Female</option>
                        <option value="male">Male</option>
                      </select>
                    </div>
                  </div>
                )}

                {activeTool === 'video-custom' && (
                  <div className="space-y-2">
                    <label htmlFor="video-prompt" className="block text-sm font-medium text-slate-200">
                      Prompt ya Video
                    </label>
                    <textarea
                      id="video-prompt"
                      rows={3}
                      value={videoPrompt}
                      onChange={(e) => setVideoPrompt(e.target.value)}
                      placeholder="Mfano: Mtu anatabasamu na kupunga mkono mbele ya kamera..."
                      className="w-full rounded-xl bg-[#0f0f1a] border border-[#2c2c4a] focus:border-[#7c3aed] focus:outline-none px-3 py-2.5 text-sm text-white placeholder:text-slate-500 resize-none"
                    />
                  </div>
                )}

                {/* Primary Submit Button */}
                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full inline-flex items-center justify-center gap-2 py-3 px-5 rounded-xl text-sm font-semibold text-white bg-gradient-to-r from-[#7c3aed] to-[#6366f1] hover:from-[#8b5cf6] hover:to-[#7c3aed] disabled:opacity-60 transition-all shadow-[0_8px_24px_rgba(124,58,237,0.35)] cursor-pointer active:scale-[0.99]"
                >
                  {submitting ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Inatengenezwa...</span>
                    </>
                  ) : (
                    <span>{submitButtonLabel}</span>
                  )}
                </button>
              </form>

              {/* Right Results Panel */}
              <div className="xl:col-span-7 bg-[#151526] border border-[#252540] rounded-2xl p-5 sm:p-6 space-y-5 min-h-[420px] flex flex-col">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#252540]">
                  <div>
                    <h3 className="text-base font-semibold text-white">Matokeo</h3>
                    {resultMeta && (
                      <p className="text-xs text-slate-400 mt-0.5">{resultMeta}</p>
                    )}
                  </div>

                  {videoTaskId && videoStatus === 'pending' && (
                    <button
                      type="button"
                      onClick={() => checkVideoOnce(videoTaskId)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-[#1f1f38] hover:bg-[#2a2a4a] text-slate-200 transition-colors cursor-pointer"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      <span>Angalia Sasa</span>
                    </button>
                  )}
                </div>

                {/* Loading State */}
                {submitting && (
                  <div className="flex-1 flex flex-col items-center justify-center py-16 text-center gap-3">
                    <div className="w-12 h-12 rounded-full border-4 border-[#7c3aed]/30 border-t-[#7c3aed] animate-spin" />
                    <p className="text-sm font-medium text-white">{loadingMessage}</p>
                    <p className="text-xs text-slate-400 max-w-xs">
                      Hii inaweza kuchukua sekunde chache hadi dakika moja kulingana na seva.
                    </p>
                  </div>
                )}

                {/* Video Task Progress / Player */}
                {!submitting && !isTextTab && videoTaskId && (isVideoTab || videoStatus !== 'idle') && (
                  <div className="space-y-4 animate-fadeIn">
                    <div className="rounded-xl bg-[#0f0f1a] border border-[#2c2c4a] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-xs text-slate-400">Task ID (hifadhi kuangalia baadaye)</p>
                        <p className="text-sm font-mono text-[#c4b5fd] break-all mt-0.5">
                          {videoTaskId}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={handleCopyTaskId}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-[#1f1f38] hover:bg-[#2a2a4a] text-slate-200 shrink-0 cursor-pointer"
                      >
                        {copiedTask ? (
                          <>
                            <Check className="w-3.5 h-3.5 text-emerald-400" />
                            <span>Imenakiliwa</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3.5 h-3.5" />
                            <span>Nakili</span>
                          </>
                        )}
                      </button>
                    </div>

                    {videoStatus === 'pending' && (
                      <div className="rounded-xl bg-[#0f0f1a] border border-[#2c2c4a] p-6 space-y-4 text-center">
                        <Loader2 className="w-10 h-10 text-[#7c3aed] animate-spin mx-auto" />
                        <div className="space-y-1">
                          <p className="text-base font-semibold text-white">Inatengenezwa...</p>
                          <p className="text-xs text-slate-400">{videoStatusText}</p>
                        </div>
                        <div className="w-full h-2.5 bg-[#1e1e36] rounded-full overflow-hidden">
                          <div
                            className="h-full bg-gradient-to-r from-[#7c3aed] to-[#6366f1] transition-all duration-500"
                            style={{ width: `${videoProgress}%` }}
                          />
                        </div>
                        <p className="text-xs text-slate-400 tabular-nums">
                          {videoProgress}% · Ukaguzi unaofuata baada ya sekunde {pollCountdown}
                        </p>
                      </div>
                    )}

                    {videoStatus === 'success' && videoUrl && (
                      <div className="space-y-3">
                        <div className="rounded-xl overflow-hidden bg-black border border-[#2c2c4a]">
                          <video
                            src={videoUrl}
                            controls
                            playsInline
                            className="w-full max-h-[480px]"
                          />
                        </div>
                        <a
                          href={videoUrl}
                          download={`bmw-ai-video-${videoTaskId}.mp4`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold text-white bg-gradient-to-r from-[#7c3aed] to-[#6366f1] hover:opacity-95 transition-opacity"
                        >
                          <Download className="w-4 h-4" />
                          <span>Pakua Video</span>
                        </a>
                      </div>
                    )}

                    {videoStatus === 'success' && !videoUrl && (
                      <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/30 p-4 text-sm text-emerald-200">
                        {videoStatusText}
                      </div>
                    )}
                  </div>
                )}

                {/* Image Results Grid (2x2 for multiple, clean full view for single) */}
                {!submitting && !isTextTab && resultImages.length > 0 && !(isVideoTab && videoStatus === 'pending') && (
                  <div
                    className={`grid gap-4 animate-fadeIn ${
                      resultImages.length > 1 ? 'grid-cols-1 sm:grid-cols-2' : 'grid-cols-1'
                    }`}
                  >
                    {resultImages.map((url, idx) => (
                      <div
                        key={`${url}-${idx}`}
                        className="group relative rounded-xl overflow-hidden bg-[#0b0b14] border border-[#2c2c4a]"
                      >
                        <img
                          src={url}
                          alt={`Matokeo ${idx + 1}`}
                          referrerPolicy="no-referrer"
                          className="w-full aspect-square object-contain bg-[#0b0b14]"
                        />
                        <div className="flex items-center justify-between gap-2 px-3 py-2.5 border-t border-[#252540] bg-[#131324]">
                          <span className="text-xs font-medium text-slate-300 tabular-nums">
                            Picha {idx + 1} / {resultImages.length}
                          </span>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => setLightboxUrl(url)}
                              className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-[#242442] transition-colors cursor-pointer"
                              aria-label="Kuza picha"
                            >
                              <ZoomIn className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDownloadImage(url, idx)}
                              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-white bg-[#7c3aed] hover:bg-[#8b5cf6] transition-colors cursor-pointer"
                            >
                              <Download className="w-3.5 h-3.5" />
                              <span>Pakua</span>
                            </button>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {/* Humanize / ZeroGPT Result Panel */}
                {!submitting && isTextTab && humanizeResult && (() => {
                  const raw = humanizeResult.data;
                  const obj = raw && typeof raw === 'object' ? (raw as Record<string, any>) : null;
                  const primaryText =
                    typeof raw === 'string'
                      ? raw
                      : obj
                        ? String(
                            obj.humanized ??
                              obj.result ??
                              obj.output ??
                              obj.feedback ??
                              obj.text ??
                              obj.message ??
                              ''
                          ).trim()
                        : '';
                  const aiScoreRaw = obj
                    ? (obj.fakePercentage ?? obj.aiPercentage ?? obj.ai_percentage ?? obj.ai_score ?? obj.score)
                    : undefined;
                  const aiScore =
                    typeof aiScoreRaw === 'number'
                      ? Math.max(0, Math.min(100, aiScoreRaw))
                      : typeof aiScoreRaw === 'string' && !Number.isNaN(Number(aiScoreRaw))
                        ? Math.max(0, Math.min(100, Number(aiScoreRaw)))
                        : null;
                  const humanScoreRaw = obj
                    ? (obj.isHuman ?? obj.humanPercentage ?? obj.human_percentage ?? obj.human_score)
                    : undefined;
                  const humanScore =
                    typeof humanScoreRaw === 'number'
                      ? Math.max(0, Math.min(100, humanScoreRaw))
                      : typeof humanScoreRaw === 'string' && !Number.isNaN(Number(humanScoreRaw))
                        ? Math.max(0, Math.min(100, Number(humanScoreRaw)))
                        : aiScore !== null
                          ? Math.round((100 - aiScore) * 10) / 10
                          : null;
                  const textWords = obj?.textWords ?? obj?.totalWords ?? null;
                  const aiWords = obj?.aiWords ?? null;
                  const highlighted: string[] = Array.isArray(obj?.h)
                    ? obj.h.filter((s: unknown) => typeof s === 'string' && s.trim())
                    : Array.isArray(obj?.sentences)
                      ? obj.sentences.filter((s: unknown) => typeof s === 'string' && s.trim())
                      : [];

                  const copyTarget = primaryText || JSON.stringify(raw, null, 2);

                  return (
                    <div className="space-y-4 animate-fadeIn">
                      {(aiScore !== null || humanScore !== null) && (
                        <div className="rounded-xl bg-[#0f0f1a] border border-[#2c2c4a] p-4 space-y-3">
                          <div className="grid grid-cols-2 gap-3">
                            <div className="rounded-lg bg-[#161628] border border-[#252540] p-3">
                              <p className="text-xs text-slate-400">Alama ya AI</p>
                              <p className="text-2xl font-bold text-[#a78bfa] tabular-nums mt-0.5">
                                {aiScore !== null ? `${aiScore}%` : '—'}
                              </p>
                            </div>
                            <div className="rounded-lg bg-[#161628] border border-[#252540] p-3">
                              <p className="text-xs text-slate-400">Uhalisia (Human)</p>
                              <p className="text-2xl font-bold text-emerald-400 tabular-nums mt-0.5">
                                {humanScore !== null ? `${humanScore}%` : '—'}
                              </p>
                            </div>
                          </div>
                          {aiScore !== null && (
                            <div className="w-full h-2.5 bg-[#1e1e36] rounded-full overflow-hidden">
                              <div
                                className="h-full bg-gradient-to-r from-[#7c3aed] to-[#6366f1] transition-all duration-500"
                                style={{ width: `${aiScore}%` }}
                              />
                            </div>
                          )}
                          {(textWords !== null || aiWords !== null) && (
                            <p className="text-xs text-slate-400 tabular-nums">
                              {textWords !== null ? `Jumla ya maneno: ${textWords}` : ''}
                              {textWords !== null && aiWords !== null ? ' · ' : ''}
                              {aiWords !== null ? `Maneno ya AI: ${aiWords}` : ''}
                            </p>
                          )}
                        </div>
                      )}

                      {primaryText && (
                        <div className="rounded-xl bg-[#0f0f1a] border border-[#2c2c4a] p-4 space-y-3">
                          <div className="flex items-center justify-between gap-2">
                            <p className="text-xs font-medium text-slate-300">Matokeo</p>
                            <button
                              type="button"
                              onClick={async () => {
                                try {
                                  await navigator.clipboard.writeText(copyTarget);
                                  setCopiedHumanize(true);
                                  setTimeout(() => setCopiedHumanize(false), 1800);
                                } catch {}
                              }}
                              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-[#1f1f38] hover:bg-[#2a2a4a] text-slate-200 cursor-pointer"
                            >
                              {copiedHumanize ? (
                                <>
                                  <Check className="w-3.5 h-3.5 text-emerald-400" />
                                  <span>Imenakiliwa</span>
                                </>
                              ) : (
                                <>
                                  <Copy className="w-3.5 h-3.5" />
                                  <span>Nakili</span>
                                </>
                              )}
                            </button>
                          </div>
                          <p className="text-sm text-slate-100 whitespace-pre-wrap leading-relaxed">
                            {primaryText}
                          </p>
                        </div>
                      )}

                      {highlighted.length > 0 && (
                        <div className="rounded-xl bg-[#0f0f1a] border border-[#2c2c4a] p-4 space-y-2">
                          <p className="text-xs font-medium text-slate-300">Sentensi zilizotambuliwa</p>
                          <ul className="space-y-1.5 text-xs text-slate-200 list-disc pl-4">
                            {highlighted.map((s, i) => (
                              <li key={i}>{s}</li>
                            ))}
                          </ul>
                        </div>
                      )}

                      {!primaryText && aiScore === null && humanScore === null && highlighted.length === 0 && (
                        <div className="rounded-xl bg-[#0f0f1a] border border-[#2c2c4a] p-4 space-y-2">
                          <p className="text-xs font-medium text-slate-300">Majibu ya Ukaguzi</p>
                          <div className="text-sm text-slate-200 space-y-1.5">
                            {obj
                              ? Object.entries(obj).map(([k, v]) => (
                                  <div key={k} className="flex flex-wrap gap-1.5">
                                    <span className="text-slate-400 font-medium">{k}:</span>
                                    <span className="break-words">
                                      {typeof v === 'object' ? JSON.stringify(v) : String(v)}
                                    </span>
                                  </div>
                                ))
                              : String(raw)}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })()}

                {/* Empty State */}
                {!submitting &&
                  ((isTextTab && !humanizeResult) ||
                    (!isTextTab && resultImages.length === 0 && !videoTaskId)) && (
                  <div className="flex-1 flex flex-col items-center justify-center py-16 text-center gap-2 text-slate-400">
                    <currentTool.icon className="w-10 h-10 text-[#7c3aed]/60 mb-1" />
                    <p className="text-sm font-medium text-slate-300">
                      Hakuna matokeo bado
                    </p>
                    <p className="text-xs max-w-sm">
                      {isTextTab
                        ? `Andika au bandika maandishi upande wa kushoto kisha bonyeza "${submitButtonLabel}".`
                        : `Pakia picha upande wa kushoto, chagua mipangilio unayotaka kisha bonyeza "${submitButtonLabel}".`}
                    </p>
                  </div>
                )}

                {/* Check Saved Task ID Tool (for Video tabs) */}
                {isVideoTab && (
                  <form
                    onSubmit={handleManualTaskCheck}
                    className="mt-auto pt-4 border-t border-[#252540] flex flex-col sm:flex-row gap-2"
                  >
                    <input
                      type="text"
                      value={manualTaskId}
                      onChange={(e) => setManualTaskId(e.target.value)}
                      placeholder="Angalia video kwa Task ID iliyohifadhiwa..."
                      className="flex-1 rounded-xl bg-[#0f0f1a] border border-[#2c2c4a] focus:border-[#7c3aed] focus:outline-none px-3 py-2 text-xs text-white placeholder:text-slate-500 font-mono"
                    />
                    <button
                      type="submit"
                      className="px-4 py-2 rounded-xl text-xs font-semibold text-white bg-[#23233e] hover:bg-[#2f2f54] transition-colors cursor-pointer whitespace-nowrap shrink-0"
                    >
                      Angalia Task
                    </button>
                  </form>
                )}
              </div>
            </div>

            {/* Studio Note */}
            <div className="pt-4 border-t border-[#252540] flex items-center gap-2 text-xs text-slate-400">
              <Info className="w-4 h-4 text-[#a78bfa] shrink-0" />
              <span>BMW AI Studio · Huduma ya kuhariri picha na video</span>
            </div>
          </div>
        </div>
      </div>

      {/* Mask Painter Modal */}
      {showMaskPainter && photoPreview && (
        <MaskPainterModal
          imageUrl={photoPreview}
          onSaveMask={(f) => handleSetMask(f)}
          onClose={() => setShowMaskPainter(false)}
        />
      )}

      {/* Lightbox Modal */}
      {lightboxUrl && (
        <div
          className="fixed inset-0 z-50 bg-black/90 flex items-center justify-center p-4"
          onClick={() => setLightboxUrl(null)}
        >
          <button
            type="button"
            onClick={() => setLightboxUrl(null)}
            className="absolute top-4 right-4 p-2 rounded-lg bg-[#1c1c30] text-white hover:bg-[#7c3aed] cursor-pointer"
            aria-label="Funga"
          >
            <X className="w-5 h-5" />
          </button>
          <img
            src={lightboxUrl}
            alt="Zoomed preview"
            referrerPolicy="no-referrer"
            onClick={(e) => e.stopPropagation()}
            className="max-w-full max-h-[90vh] object-contain rounded-xl"
          />
        </div>
      )}
    </div>
  );
};
