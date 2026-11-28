import React, { useState } from 'react';
import { ImagePlus, Loader2, Sparkles, X } from 'lucide-react';
import type { GeneratedMediaItem } from '../../shared/types/models.ts';
import { generateStudioImagesApi } from '../services/apiClient.ts';

interface ImageGeneratorModalProps {
  open: boolean;
  onClose: () => void;
  onGenerated: (prompt: string, images: GeneratedMediaItem[]) => void;
}

export const ImageGeneratorModal: React.FC<ImageGeneratorModalProps> = ({
  open,
  onClose,
  onGenerated,
}) => {
  const [prompt, setPrompt] = useState('');
  const [count, setCount] = useState<1 | 2 | 4>(4);
  const [aspectRatio, setAspectRatio] = useState<'1:1' | '16:9' | '4:3' | '3:4'>('1:1');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!prompt.trim() || loading) return;
    setLoading(true);
    setError(null);
    try {
      const res = await generateStudioImagesApi({
        prompt: prompt.trim(),
        count,
        aspectRatio,
      });
      onGenerated(prompt.trim(), res.images);
      setPrompt('');
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to generate AI images.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Selvix AI Image Studio"
    >
      <div
        className="w-full max-w-lg rounded-2xl p-[1.5px] bg-gradient-to-br from-[#2589FF] via-slate-300 dark:via-white/10 to-[#F97316] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <form
          onSubmit={handleGenerate}
          className="rounded-[15px] bg-white dark:bg-[#0B1222] p-5 space-y-4"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-blue-500/10 text-[#0B57D0] dark:text-[#60A5FA] flex items-center justify-center">
                <ImagePlus className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  Selvix AI Image Studio
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Generate custom photos, hero banners, or logos directly into chat &amp; your app
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-900 dark:hover:text-white"
              aria-label="Close image studio"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-slate-700 dark:text-slate-200">
              Describe the image(s) in English or Swahili
            </label>
            <textarea
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              rows={3}
              placeholder="Mfano: Picha 4 za fundi simu wa kisasa akirekebisha smartphone ofisini na laptop..."
              className="w-full rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#060B16] px-3 py-2.5 text-xs sm:text-sm text-slate-900 dark:text-white focus:outline-none focus:border-[#0B57D0]"
              required
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                Number of Images
              </label>
              <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-[#060B16] border border-slate-200 dark:border-white/10">
                {([1, 2, 4] as const).map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setCount(n)}
                    className={`flex-1 py-1.5 rounded-lg text-xs font-semibold tabular-nums transition-colors ${
                      count === n
                        ? 'bg-[#0B57D0] text-white'
                        : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    {n} {n === 1 ? 'img' : 'imgs'}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                Aspect Ratio
              </label>
              <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-[#060B16] border border-slate-200 dark:border-white/10">
                {(['1:1', '4:3', '16:9', '3:4'] as const).map((ratio) => (
                  <button
                    key={ratio}
                    type="button"
                    onClick={() => setAspectRatio(ratio)}
                    className={`flex-1 py-1.5 rounded-lg text-[11px] font-semibold tabular-nums transition-colors ${
                      aspectRatio === ratio
                        ? 'bg-orange-500 text-white'
                        : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    {ratio}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {error && (
            <div className="rounded-xl border border-red-300 dark:border-red-900/60 bg-red-50 dark:bg-red-950/30 px-3 py-2 text-xs text-red-700 dark:text-red-300">
              {error}
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-white/15 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/10"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!prompt.trim() || loading}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0B57D0] hover:bg-blue-600 text-white text-xs font-semibold disabled:opacity-40"
            >
              {loading ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Generating {count}...</span>
                </>
              ) : (
                <>
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Generate Images</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
