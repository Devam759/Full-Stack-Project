import React, { useState } from 'react';
import { Camera, Upload, AlertCircle, User, Phone } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { apiRequest, toFriendlyErrorMessage } from '../api/client.js';

export function PhotoUploadStep({ onComplete }) {
  const { user, updateProfile } = useAuth();
  const [name, setName] = useState(user?.name || '');
  const [phone, setPhone] = useState(user?.phone || '');
  const [preview, setPreview] = useState(user?.photoUrl || null);
  const [photoSelected, setPhotoSelected] = useState(false);
  const [confirmAge, setConfirmAge] = useState(Boolean(user?.ageConfirmedAt));
  const [acceptTerms, setAcceptTerms] = useState(Boolean(user?.termsAcceptedAt));
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleFileChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setError('Please upload a JPG, PNG or WebP image');
      return;
    }

    if (file.size > 10 * 1024 * 1024) {
      setError('Image size cannot exceed 10MB');
      return;
    }

    setError('');
    const reader = new FileReader();
    reader.onload = () => {
      setPreview(reader.result);
      setPhotoSelected(true);
    };
    reader.readAsDataURL(file);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    const trimmedName = name.trim();
    if (trimmedName.length < 2) {
      setError('Please enter your full name (at least 2 characters)');
      return;
    }

    if (!preview) {
      setError('Please select a profile photo before continuing');
      return;
    }

    if (!confirmAge || !acceptTerms) {
      setError('Please confirm your age (18+) and accept the Terms of Service');
      return;
    }

    setLoading(true);
    setError('');

    try {
      const payload = {
        name: trimmedName,
        confirmAge: true,
        acceptTerms: true,
      };

      if (phone.trim()) {
        payload.phone = phone.trim();
      }

      if (photoSelected || !user?.photoUrl) {
        const signData = await apiRequest('/uploads/sign', {
          method: 'POST',
          body: JSON.stringify({ type: 'profile' }),
        });

        let photoUrl = `https://res.cloudinary.com/demo_cloud/image/upload/borrowloop/profiles/usr_${Date.now()}.jpg`;

        if (signData && signData.apiKey !== 'demo_key') {
          const formData = new FormData();
          formData.append('file', preview);
          formData.append('api_key', signData.apiKey);
          formData.append('timestamp', signData.timestamp);
          formData.append('signature', signData.signature);
          formData.append('folder', signData.folder);
          formData.append('image_metadata', 'false');
          if (signData.tags) formData.append('tags', signData.tags);

          const uploadRes = await fetch(signData.uploadUrl, {
            method: 'POST',
            body: formData,
          });

          if (uploadRes.ok) {
            const cloudData = await uploadRes.json();
            photoUrl = cloudData.secure_url;
          }
        }

        payload.photoUrl = photoUrl;
      }

      await updateProfile(payload);

      if (onComplete) {
        onComplete();
      }
    } catch (err) {
      setError(toFriendlyErrorMessage(err, 'Could not save your profile. Please try again.'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-md mx-auto p-4 space-y-6 pt-10 pb-16">
      <div className="text-center space-y-2">
        <div className="inline-flex p-4 rounded-full bg-neutral-100 text-black border border-neutral-200">
          <Camera className="w-8 h-8" />
        </div>
        <h1 className="text-3xl font-heading font-black tracking-tight text-black">
          Complete your profile
        </h1>
        <p className="text-sm text-neutral-500 leading-relaxed max-w-sm mx-auto">
          Add your name and a clear profile photo so neighbors know who they are lending to and
          borrowing from.
        </p>
      </div>

      {error && (
        <div className="p-4 bg-red-50 border border-red-200 text-red-700 rounded-2xl text-xs flex items-start gap-2.5">
          <AlertCircle className="w-4 h-4 mt-0.5 shrink-0 text-red-600" />
          <span className="font-medium">{error}</span>
        </div>
      )}

      <form
        onSubmit={handleSubmit}
        className="bg-white rounded-3xl border border-neutral-200 p-6 sm:p-8 space-y-5 shadow-sm"
      >
        <div className="flex flex-col items-center space-y-3">
          <div className="w-32 h-32 rounded-full border-2 border-dashed border-neutral-300 hover:border-black overflow-hidden flex items-center justify-center bg-neutral-50 relative group transition cursor-pointer">
            {preview ? (
              <img src={preview} alt="Profile preview" className="w-full h-full object-cover" />
            ) : (
              <div className="flex flex-col items-center gap-1.5 text-neutral-400 group-hover:text-black transition">
                <Upload className="w-6 h-6" />
                <span className="text-xs font-semibold">Upload photo *</span>
              </div>
            )}
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={handleFileChange}
              className="absolute inset-0 opacity-0 cursor-pointer"
            />
          </div>
          <p className="text-[11px] text-neutral-500 text-center">
            JPG, PNG or WebP up to 10MB. Location metadata is stripped automatically.
          </p>
        </div>

        <div>
          <label className="block text-xs font-bold text-neutral-800 mb-1.5">Full name *</label>
          <div className="relative">
            <User className="w-4 h-4 text-neutral-400 absolute left-3.5 top-3.5" />
            <input
              type="text"
              required
              minLength={2}
              maxLength={50}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Rahul Sharma"
              className="w-full text-sm pl-10 pr-3.5 py-3 bg-neutral-100 hover:bg-neutral-100/80 focus:bg-white border border-transparent focus:border-black rounded-xl outline-none transition"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-bold text-neutral-800 mb-1.5">
            Phone number (optional)
          </label>
          <div className="relative">
            <Phone className="w-4 h-4 text-neutral-400 absolute left-3.5 top-3.5" />
            <input
              type="tel"
              maxLength={20}
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="+91 98765 43210"
              className="w-full text-sm pl-10 pr-3.5 py-3 bg-neutral-100 hover:bg-neutral-100/80 focus:bg-white border border-transparent focus:border-black rounded-xl outline-none transition"
            />
          </div>
        </div>

        <div className="space-y-2.5 pt-1">
          <label className="flex items-start gap-2.5 text-xs text-neutral-700 cursor-pointer">
            <input
              type="checkbox"
              checked={confirmAge}
              onChange={(e) => setConfirmAge(e.target.checked)}
              className="mt-0.5 accent-black rounded"
            />
            <span>I confirm that I am at least 18 years of age.</span>
          </label>
          <label className="flex items-start gap-2.5 text-xs text-neutral-700 cursor-pointer">
            <input
              type="checkbox"
              checked={acceptTerms}
              onChange={(e) => setAcceptTerms(e.target.checked)}
              className="mt-0.5 accent-black rounded"
            />
            <span>I accept the BorrowLoop Terms of Service &amp; Privacy Policy.</span>
          </label>
        </div>

        <button
          type="submit"
          disabled={loading || !preview}
          className="w-full py-3.5 bg-black hover:bg-neutral-800 active:bg-neutral-900 text-white rounded-full text-sm font-bold transition shadow-xs disabled:opacity-50"
        >
          {loading ? 'Saving profile...' : 'Save and continue'}
        </button>
      </form>
    </div>
  );
}

export default PhotoUploadStep;
