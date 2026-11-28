/**
 * @file apps/web/src/components/ConditionPhotosUploader.jsx
 * Uploads handover condition photos directly to Cloudinary using signed upload parameters.
 * Supports up to 6 photos per party per stage within the 30-minute photo window.
 */

import React, { useState } from 'react';
import { Camera, Upload, Check, AlertCircle, Loader2 } from 'lucide-react';
import { apiRequest, toFriendlyErrorMessage } from '../api/client.js';

const fileToDataUrl = (file) =>
  new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      try {
        const maxDim = 640;
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const width = Math.max(1, Math.round(img.width * scale));
        const height = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, width, height);
        URL.revokeObjectURL(objectUrl);
        resolve(canvas.toDataURL('image/jpeg', 0.72));
      } catch (err) {
        URL.revokeObjectURL(objectUrl);
        reject(err);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(new Error('Could not read image file'));
      reader.readAsDataURL(file);
    };
    img.src = objectUrl;
  });

export default function ConditionPhotosUploader({ bookingId, stage = 'pickup', onUploadComplete }) {
  const [photos, setPhotos] = useState([]);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState(null);
  const [success, setSuccess] = useState(false);

  const handleFileSelect = async (e) => {
    const files = Array.from(e.target.files || []);
    if (!files.length) return;

    if (photos.length + files.length > 6) {
      setError('Maximum 6 photos allowed per stage');
      return;
    }

    try {
      setUploading(true);
      setError(null);
      const uploadedList = [];

      for (let i = 0; i < files.length; i++) {
        const file = files[i];
        // 1. Get signed upload signature from API
        const signRes = await apiRequest('/uploads/sign', {
          method: 'POST',
          body: JSON.stringify({
            type: 'handover',
            bookingId,
            stage,
          }),
        });

        // 2. Direct upload to Cloudinary or demo compressed data URL fallback
        if (signRes && signRes.apiKey !== 'demo_key') {
          const formData = new FormData();
          formData.append('file', file);
          formData.append('api_key', signRes.apiKey);
          formData.append('timestamp', signRes.timestamp);
          formData.append('signature', signRes.signature);
          formData.append('folder', signRes.folder);
          formData.append('image_metadata', 'false');
          if (signRes.tags) formData.append('tags', signRes.tags);

          const cloudRes = await fetch(signRes.uploadUrl, {
            method: 'POST',
            body: formData,
          });

          if (!cloudRes.ok) {
            throw new Error('Image upload failed');
          }

          const uploadResult = await cloudRes.json();
          uploadedList.push({
            publicId: uploadResult.public_id || `${signRes.folder}/img_${Date.now()}_${i}`,
            url: uploadResult.secure_url,
          });
        } else {
          const localDataUrl = await fileToDataUrl(file);
          uploadedList.push({
            publicId: `${signRes.folder}/demo_${Date.now()}_${i}`,
            url: localDataUrl,
          });
        }
      }

      // 3. Register uploaded photos with API
      const registerRes = await apiRequest(`/bookings/${bookingId}/photos`, {
        method: 'POST',
        body: JSON.stringify({
          stage,
          photos: uploadedList,
        }),
      });

      setPhotos((prev) => [...prev, ...uploadedList]);
      setSuccess(true);
      onUploadComplete?.(registerRes.photos);
    } catch (err) {
      setError(toFriendlyErrorMessage(err, 'Failed to upload photos'));
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="bg-neutral-50 border border-neutral-200 rounded-3xl p-5">
      <div className="flex items-center justify-between mb-2">
        <div className="flex items-center gap-2">
          <Camera className="w-4 h-4 text-neutral-900" />
          <h4 className="text-xs font-bold text-neutral-900">Condition Photos ({stage})</h4>
        </div>
        <span className="text-[10px] text-neutral-500 font-semibold">Max 6 photos</span>
      </div>

      <p className="text-xs text-neutral-500 mb-3">
        Take clear photos of the item condition at {stage} to protect against damage disputes.
        Available for 30 minutes after scan.
      </p>

      {error && (
        <div className="p-3 bg-rose-50 text-rose-700 rounded-2xl text-xs flex items-center gap-2 mb-3 border border-rose-200">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Photo Grid Preview */}
      <div className="grid grid-cols-3 gap-2.5 mb-3">
        {photos.map((p, idx) => (
          <div
            key={idx}
            className="aspect-square bg-white rounded-2xl overflow-hidden border border-neutral-200 relative group"
          >
            <img src={p.url} alt={`Condition ${idx + 1}`} className="w-full h-full object-cover" />
            <div className="absolute top-1.5 right-1.5 bg-black text-white rounded-full p-1">
              <Check className="w-3 h-3" />
            </div>
          </div>
        ))}

        {photos.length < 6 && (
          <label className="aspect-square border-2 border-dashed border-neutral-300 rounded-2xl flex flex-col items-center justify-center gap-1 cursor-pointer hover:border-black hover:bg-neutral-100 transition bg-white">
            <Upload className="w-4 h-4 text-neutral-500" />
            <span className="text-[10px] font-bold text-neutral-700">
              {uploading ? 'Uploading...' : 'Add Photo'}
            </span>
            <input
              type="file"
              accept="image/*"
              multiple
              capture="environment"
              onChange={handleFileSelect}
              disabled={uploading}
              className="hidden"
            />
          </label>
        )}
      </div>

      {uploading && (
        <div className="flex items-center justify-center gap-2 text-xs text-neutral-600 py-1 font-semibold">
          <Loader2 className="w-3.5 h-3.5 animate-spin text-black" />
          <span>Uploading photos to secure folder...</span>
        </div>
      )}

      {success && !uploading && (
        <div className="text-[11px] text-neutral-900 flex items-center gap-1 font-bold">
          <Check className="w-3.5 h-3.5 text-emerald-600" />
          <span>Photos registered successfully</span>
        </div>
      )}
    </div>
  );
}
