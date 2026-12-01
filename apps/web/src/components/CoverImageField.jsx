import React, { useState, useRef } from 'react';
import { Upload, RefreshCw, Trash2, Crop, Loader2, AlertCircle } from 'lucide-react';
import { BUSINESS_CONFIG } from '@borrowloop/shared';
import { apiRequest, toFriendlyErrorMessage } from '../api/client.js';
import { CoverImageCropperModal } from './CoverImageCropperModal.jsx';

const ALLOWED_MIME_TYPES = BUSINESS_CONFIG.ALLOWED_IMAGE_MIME_TYPES;
const MAX_COVER_BYTES = BUSINESS_CONFIG.COMMUNITY_COVER_MAX_BYTES;

/**
 * Reusable community cover image uploader + 3:1 cropper for Create & Edit flows.
 */
export function CoverImageField({ value = '', onChange, onUploadingChange }) {
  const fileInputRef = useRef(null);
  const [sourceImageUrl, setSourceImageUrl] = useState('');
  const [cropperSrc, setCropperSrc] = useState('');
  const [isDragging, setIsDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');

  const setUploadingState = (flag) => {
    setUploading(flag);
    onUploadingChange?.(flag);
  };

  const validateAndOpenCropper = (file) => {
    if (!file) return;
    setError('');

    if (!ALLOWED_MIME_TYPES.includes(file.type)) {
      setError('Only JPG/JPEG, PNG, and WebP images are supported.');
      return;
    }

    if (file.size > MAX_COVER_BYTES) {
      setError('Cover image must be 5 MB or smaller.');
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      setSourceImageUrl(dataUrl);
      setCropperSrc(dataUrl);
    };
    reader.onerror = () => {
      setError('Could not read the selected image file.');
    };
    reader.readAsDataURL(file);
  };

  const handleFileChange = (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    validateAndOpenCropper(file);
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setIsDragging(false);
    if (uploading) return;
    const file = e.dataTransfer.files?.[0];
    validateAndOpenCropper(file);
  };

  const handleApplyCrop = async ({ file, dataUrl }) => {
    setCropperSrc('');
    setError('');
    setUploadingState(true);

    try {
      const signData = await apiRequest('/uploads/sign', {
        method: 'POST',
        body: JSON.stringify({ type: 'community' }),
      });

      if (signData && signData.apiKey !== 'demo_key') {
        const fd = new FormData();
        fd.append('file', file);
        fd.append('api_key', signData.apiKey);
        fd.append('timestamp', signData.timestamp);
        fd.append('signature', signData.signature);
        fd.append('folder', signData.folder);
        fd.append('image_metadata', 'false');
        fd.append('tags', signData.tags);

        const uploadRes = await fetch(signData.uploadUrl, { method: 'POST', body: fd });
        if (!uploadRes.ok) {
          throw new Error('Image upload failed. Please try another file.');
        }
        const uploadResult = await uploadRes.json();
        onChange(uploadResult.secure_url);
      } else {
        onChange(dataUrl);
      }
    } catch (err) {
      setError(toFriendlyErrorMessage(err, 'Failed to upload cropped cover image.'));
    } finally {
      setUploadingState(false);
    }
  };

  const handleRemove = () => {
    setError('');
    setSourceImageUrl('');
    onChange('');
  };

  return (
    <div className="space-y-2.5">
      <input
        ref={fileInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        onChange={handleFileChange}
        className="hidden"
        aria-label="Upload community cover image"
      />

      {value ? (
        <div className="space-y-2.5">
          <div className="sharp-image-frame relative aspect-[3/1] w-full rounded-none overflow-hidden border border-neutral-200 bg-neutral-100">
            <img src={value} alt="Community cover preview" className="w-full h-full object-cover" />
            {uploading && (
              <div className="absolute inset-0 bg-black/50 flex items-center justify-center text-white text-xs font-semibold gap-2">
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Uploading cropped cover...</span>
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={uploading}
              onClick={() => setCropperSrc(sourceImageUrl || value)}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full border border-neutral-300 hover:border-black bg-white text-xs font-bold text-black transition disabled:opacity-50"
            >
              <Crop className="w-3.5 h-3.5" />
              <span>Crop Again</span>
            </button>
            <button
              type="button"
              disabled={uploading}
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full border border-neutral-300 hover:border-black bg-white text-xs font-bold text-black transition disabled:opacity-50"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Replace Image</span>
            </button>
            <button
              type="button"
              disabled={uploading}
              onClick={handleRemove}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full border border-red-200 bg-red-50 hover:bg-red-100 text-xs font-bold text-red-700 transition disabled:opacity-50"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Remove</span>
            </button>
          </div>
        </div>
      ) : (
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={handleDrop}
          className={`border-2 border-dashed rounded-2xl p-6 text-center transition ${
            isDragging
              ? 'border-black bg-neutral-100'
              : 'border-neutral-300 bg-neutral-50/70 hover:border-neutral-400'
          }`}
        >
          <Upload className="w-6 h-6 text-neutral-400 mx-auto mb-2" />
          <p className="text-xs font-bold text-black">
            Drag and drop a cover image here, or browse
          </p>
          <p className="text-[11px] text-neutral-500 mt-1">
            JPG/JPEG, PNG, or WebP • Max 5 MB • Cropped to 3:1 banner
          </p>
          <button
            type="button"
            disabled={uploading}
            onClick={() => fileInputRef.current?.click()}
            className="mt-3 inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-black hover:bg-neutral-800 text-white text-xs font-bold transition disabled:opacity-50"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>{uploading ? 'Uploading...' : 'Browse Files'}</span>
          </button>
        </div>
      )}

      {error && (
        <div className="flex items-center gap-1.5 text-xs text-red-600 font-medium">
          <AlertCircle className="w-3.5 h-3.5 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <CoverImageCropperModal
        isOpen={Boolean(cropperSrc)}
        imageSrc={cropperSrc}
        onCancel={() => setCropperSrc('')}
        onApply={handleApplyCrop}
      />
    </div>
  );
}

export default CoverImageField;
