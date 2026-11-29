import React, { useState, useRef } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  ImagePlus,
  Trash2,
  RefreshCw,
  Globe,
  Lock,
  Users,
  ShieldCheck,
  MapPin,
  AlertCircle,
  Loader2,
} from 'lucide-react';
import { BUSINESS_CONFIG } from '@borrowloop/shared';
import { apiRequest, toFriendlyErrorMessage } from '../api/client.js';

const STEPS = [
  { id: 1, title: 'Basic Info', subtitle: 'Name, category & location' },
  { id: 2, title: 'Cover & Settings', subtitle: 'Banner, privacy & rules' },
  { id: 3, title: 'Review & Create', subtitle: 'Confirm and publish' },
];

const CATEGORIES = BUSINESS_CONFIG.COMMUNITY_CATEGORIES || [
  'College / University',
  'Residential Society',
  'Neighborhood',
  'Sports & Fitness',
  'Technology',
  'Books & Education',
  'Hobbies & Interests',
  'Other',
];

function fileToResizedDataUrl(file, maxWidth = 1200) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const scale = Math.min(1, maxWidth / img.width);
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', 0.85));
      };
      img.onerror = () => reject(new Error('Could not process selected image'));
      img.src = reader.result;
    };
    reader.onerror = () => reject(new Error('Could not read selected file'));
    reader.readAsDataURL(file);
  });
}

export function CreateCommunityScreen({ onBack, onCreated }) {
  const [step, setStep] = useState(1);
  const fileInputRef = useRef(null);

  // Step 1: Basic Information
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState('Neighborhood');
  const [country, setCountry] = useState('India');
  const [stateName, setStateName] = useState('');
  const [city, setCity] = useState('');
  const [locality, setLocality] = useState('');
  const [coordinates, setCoordinates] = useState([77.59, 12.97]);
  const [geoStatus, setGeoStatus] = useState('');

  // Step 2: Cover Image & Settings
  const [coverImageUrl, setCoverImageUrl] = useState('');
  const [previewUrl, setPreviewUrl] = useState('');
  const [uploadingImage, setUploadingImage] = useState(false);
  const [imageError, setImageError] = useState('');

  const [type, setType] = useState('public');
  const [membershipApproval, setMembershipApproval] = useState('auto');
  const [rules, setRules] = useState('');
  const [maxMembers, setMaxMembers] = useState('');

  // Form validation & submission
  const [fieldErrors, setFieldErrors] = useState({});
  const [submitError, setSubmitError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleUseGps = () => {
    if (!('geolocation' in navigator)) {
      setGeoStatus('Geolocation is not supported by your browser.');
      return;
    }
    setGeoStatus('Detecting location...');
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const lat = Number(pos.coords.latitude.toFixed(2));
        const lng = Number(pos.coords.longitude.toFixed(2));
        setCoordinates([lng, lat]);
        try {
          const rev = await apiRequest(`/locations/reverse?lat=${lat}&lng=${lng}`);
          if (rev.city && !city) setCity(rev.city);
          setGeoStatus(`Location detected (${rev.city || `${lat}, ${lng}`})`);
        } catch {
          setGeoStatus(`Coordinates set (${lat}, ${lng})`);
        }
      },
      () => {
        setGeoStatus('Location permission denied. Enter your city manually.');
      },
    );
  };

  const validateStep1 = () => {
    const errors = {};
    if (!name.trim() || name.trim().length < 2) {
      errors.name = 'Community name must be at least 2 characters.';
    } else if (name.trim().length > 60) {
      errors.name = 'Community name cannot exceed 60 characters.';
    } else if (BUSINESS_CONFIG.RESERVED_COMMUNITY_NAMES?.includes(name.trim().toLowerCase())) {
      errors.name = `"${name.trim()}" is a reserved name.`;
    }

    if (!description.trim() || description.trim().length < 10) {
      errors.description = 'Please provide a description of at least 10 characters.';
    } else if (description.trim().length > 500) {
      errors.description = 'Description cannot exceed 500 characters.';
    }

    if (!category) {
      errors.category = 'Please select a community category.';
    }

    if (!city.trim() || city.trim().length < 2) {
      errors.city = 'City is required (at least 2 characters).';
    }

    setFieldErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const validateStep2 = () => {
    const errors = {};
    if (maxMembers !== '') {
      const num = Number(maxMembers);
      if (!Number.isInteger(num) || num < 2 || num > 100000) {
        errors.maxMembers = 'Maximum member limit must be a whole number between 2 and 100,000.';
      }
    }
    if (rules.length > 2000) {
      errors.rules = 'Community rules cannot exceed 2,000 characters.';
    }
    if (uploadingImage) {
      errors.cover = 'Please wait for the cover image upload to finish.';
    }
    setFieldErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleNext = () => {
    setSubmitError('');
    if (step === 1 && validateStep1()) {
      setStep(2);
    } else if (step === 2 && validateStep2()) {
      setStep(3);
    }
  };

  const handleBack = () => {
    setFieldErrors({});
    setSubmitError('');
    if (step > 1) {
      setStep(step - 1);
    } else if (onBack) {
      onBack();
    }
  };

  const handleCoverSelect = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setImageError('');

    if (!BUSINESS_CONFIG.ALLOWED_IMAGE_MIME_TYPES.includes(file.type)) {
      setImageError('Only JPG, PNG, and WebP images are supported.');
      return;
    }

    if (file.size > BUSINESS_CONFIG.MAX_UPLOAD_SIZE_BYTES) {
      setImageError('Image size must be 10 MB or smaller.');
      return;
    }

    const localPreview = URL.createObjectURL(file);
    setPreviewUrl(localPreview);
    setUploadingImage(true);

    try {
      const signData = await apiRequest('/uploads/sign', {
        method: 'POST',
        body: JSON.stringify({ type: 'community' }),
      });

      if (signData && signData.apiKey !== 'demo_key') {
        const formData = new FormData();
        formData.append('file', file);
        formData.append('api_key', signData.apiKey);
        formData.append('timestamp', signData.timestamp);
        formData.append('signature', signData.signature);
        formData.append('folder', signData.folder);
        formData.append('image_metadata', 'false');
        formData.append('tags', signData.tags);

        const uploadRes = await fetch(signData.uploadUrl, {
          method: 'POST',
          body: formData,
        });

        if (!uploadRes.ok) {
          throw new Error('Image upload failed. Please try another file.');
        }

        const uploadResult = await uploadRes.json();
        setCoverImageUrl(uploadResult.secure_url);
      } else {
        const dataUrl = await fileToResizedDataUrl(file);
        setCoverImageUrl(dataUrl);
      }
    } catch (err) {
      setImageError(toFriendlyErrorMessage(err, 'Failed to upload cover image.'));
      setCoverImageUrl('');
      setPreviewUrl('');
    } finally {
      setUploadingImage(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleRemoveCover = () => {
    setCoverImageUrl('');
    setPreviewUrl('');
    setImageError('');
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleSubmit = async () => {
    if (submitting || uploadingImage) return;
    if (!validateStep1() || !validateStep2()) return;

    setSubmitting(true);
    setSubmitError('');

    try {
      const payload = {
        name: name.trim(),
        description: description.trim(),
        category,
        coverImageUrl: coverImageUrl || '',
        country: country.trim(),
        state: stateName.trim(),
        city: city.trim(),
        locality: locality.trim(),
        type,
        membershipApproval,
        rules: rules.trim(),
        maxMembers: maxMembers !== '' ? Number(maxMembers) : null,
        location: {
          type: 'Point',
          coordinates,
        },
      };

      const data = await apiRequest('/communities', {
        method: 'POST',
        body: JSON.stringify(payload),
      });

      const createdId = data.community?._id || data.community?.id;
      if (onCreated && createdId) {
        onCreated(createdId);
      }
    } catch (err) {
      setSubmitError(toFriendlyErrorMessage(err, 'Unable to create community. Please try again.'));
    } finally {
      setSubmitting(false);
    }
  };

  const locationSummary = [locality, city, stateName, country].filter(Boolean).join(', ');

  return (
    <div className="max-w-3xl mx-auto px-4 py-8 pb-24 space-y-6">
      {/* Top Bar */}
      <div className="flex items-center justify-between">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 text-xs font-bold text-neutral-600 hover:text-black transition"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to Communities</span>
        </button>
        <span className="text-xs font-semibold text-neutral-500">
          Step {step} of {STEPS.length}
        </span>
      </div>

      {/* Header */}
      <div>
        <h1 className="text-2xl sm:text-3xl font-heading font-extrabold text-black tracking-tight">
          Create a Community
        </h1>
        <p className="text-sm text-neutral-500 mt-1">
          Build a trusted local or interest-based sharing circle on BorrowLoop.
        </p>
      </div>

      {/* Stepper Progress */}
      <div className="bg-white border border-neutral-200 rounded-2xl p-4 shadow-xs">
        <div className="grid grid-cols-3 gap-2">
          {STEPS.map((s) => {
            const isCompleted = step > s.id;
            const isCurrent = step === s.id;
            return (
              <div
                key={s.id}
                className={`flex items-center gap-2.5 p-2 rounded-xl transition ${
                  isCurrent ? 'bg-neutral-50' : ''
                }`}
              >
                <div
                  className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold shrink-0 ${
                    isCompleted
                      ? 'bg-emerald-600 text-white'
                      : isCurrent
                        ? 'bg-black text-white'
                        : 'bg-neutral-100 text-neutral-500'
                  }`}
                >
                  {isCompleted ? <Check className="w-4 h-4" /> : s.id}
                </div>
                <div className="min-w-0 hidden sm:block">
                  <div
                    className={`text-xs font-bold truncate ${
                      isCurrent || isCompleted ? 'text-black' : 'text-neutral-400'
                    }`}
                  >
                    {s.title}
                  </div>
                  <div className="text-[11px] text-neutral-400 truncate">{s.subtitle}</div>
                </div>
              </div>
            );
          })}
        </div>
        <div className="mt-3 h-1.5 w-full bg-neutral-100 rounded-full overflow-hidden">
          <div
            className="h-full bg-black transition-all duration-300"
            style={{ width: `${(step / STEPS.length) * 100}%` }}
          />
        </div>
      </div>

      {/* Submission Error Alert */}
      {submitError && (
        <div className="p-4 bg-red-50 border border-red-200 text-red-700 rounded-2xl text-xs flex items-start gap-2.5">
          <AlertCircle className="w-4 h-4 mt-0.5 shrink-0 text-red-600" />
          <span className="font-medium">{submitError}</span>
        </div>
      )}

      {/* Step Content Card */}
      <div className="bg-white border border-neutral-200 rounded-3xl p-6 sm:p-8 shadow-xs space-y-6">
        {step === 1 && (
          <div className="space-y-5">
            <div>
              <h2 className="text-lg font-heading font-bold text-black">Basic Information</h2>
              <p className="text-xs text-neutral-500 mt-0.5">
                Tell members what your community is about and where it is located.
              </p>
            </div>

            {/* Community Name */}
            <div>
              <label className="block text-xs font-bold text-neutral-800 mb-1.5">
                Community Name <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  setFieldErrors((prev) => ({ ...prev, name: undefined }));
                }}
                placeholder="e.g., Green Glen Layout Makers, JKLU Campus Circle"
                maxLength={60}
                className={`w-full px-3.5 py-2.5 bg-neutral-50 focus:bg-white border rounded-xl text-sm outline-none transition ${
                  fieldErrors.name
                    ? 'border-red-400 focus:border-red-500'
                    : 'border-neutral-200 focus:border-black'
                }`}
              />
              {fieldErrors.name && (
                <p className="text-xs text-red-600 mt-1 font-medium">{fieldErrors.name}</p>
              )}
            </div>

            {/* Community Category */}
            <div>
              <label className="block text-xs font-bold text-neutral-800 mb-1.5">
                Community Category <span className="text-red-500">*</span>
              </label>
              <select
                aria-label="Community Category"
                value={category}
                onChange={(e) => {
                  setCategory(e.target.value);
                  setFieldErrors((prev) => ({ ...prev, category: undefined }));
                }}
                className="w-full px-3.5 py-2.5 bg-neutral-50 focus:bg-white border border-neutral-200 focus:border-black rounded-xl text-sm outline-none transition"
              >
                {CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
              {fieldErrors.category && (
                <p className="text-xs text-red-600 mt-1 font-medium">{fieldErrors.category}</p>
              )}
            </div>

            {/* Description */}
            <div>
              <div className="flex justify-between items-center mb-1.5">
                <label className="block text-xs font-bold text-neutral-800">
                  Community Description <span className="text-red-500">*</span>
                </label>
                <span className="text-[11px] text-neutral-400">{description.length}/500</span>
              </div>
              <textarea
                rows={4}
                value={description}
                onChange={(e) => {
                  setDescription(e.target.value);
                  setFieldErrors((prev) => ({ ...prev, description: undefined }));
                }}
                placeholder="Describe who this community is for, what items are commonly shared, and how members coordinate..."
                maxLength={500}
                className={`w-full px-3.5 py-2.5 bg-neutral-50 focus:bg-white border rounded-xl text-sm outline-none transition resize-none ${
                  fieldErrors.description
                    ? 'border-red-400 focus:border-red-500'
                    : 'border-neutral-200 focus:border-black'
                }`}
              />
              {fieldErrors.description && (
                <p className="text-xs text-red-600 mt-1 font-medium">{fieldErrors.description}</p>
              )}
            </div>

            {/* Location Grid */}
            <div className="pt-2 border-t border-neutral-100 space-y-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-neutral-800">Location Details</span>
                <button
                  type="button"
                  onClick={handleUseGps}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-neutral-700 hover:text-black transition"
                >
                  <MapPin className="w-3.5 h-3.5" />
                  <span>Use my GPS location</span>
                </button>
              </div>
              {geoStatus && <p className="text-[11px] text-neutral-500">{geoStatus}</p>}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-neutral-800 mb-1.5">Country</label>
                  <input
                    type="text"
                    value={country}
                    onChange={(e) => setCountry(e.target.value)}
                    placeholder="e.g., India"
                    className="w-full px-3.5 py-2.5 bg-neutral-50 focus:bg-white border border-neutral-200 focus:border-black rounded-xl text-sm outline-none transition"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-neutral-800 mb-1.5">State</label>
                  <input
                    type="text"
                    value={stateName}
                    onChange={(e) => setStateName(e.target.value)}
                    placeholder="e.g., Rajasthan"
                    className="w-full px-3.5 py-2.5 bg-neutral-50 focus:bg-white border border-neutral-200 focus:border-black rounded-xl text-sm outline-none transition"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-neutral-800 mb-1.5">
                    City <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    value={city}
                    onChange={(e) => {
                      setCity(e.target.value);
                      setFieldErrors((prev) => ({ ...prev, city: undefined }));
                    }}
                    placeholder="e.g., Jaipur"
                    className={`w-full px-3.5 py-2.5 bg-neutral-50 focus:bg-white border rounded-xl text-sm outline-none transition ${
                      fieldErrors.city
                        ? 'border-red-400 focus:border-red-500'
                        : 'border-neutral-200 focus:border-black'
                    }`}
                  />
                  {fieldErrors.city && (
                    <p className="text-xs text-red-600 mt-1 font-medium">{fieldErrors.city}</p>
                  )}
                </div>
                <div>
                  <label className="block text-xs font-bold text-neutral-800 mb-1.5">
                    Area / Locality
                  </label>
                  <input
                    type="text"
                    value={locality}
                    onChange={(e) => setLocality(e.target.value)}
                    placeholder="e.g., Mahapura, Indiranagar"
                    className="w-full px-3.5 py-2.5 bg-neutral-50 focus:bg-white border border-neutral-200 focus:border-black rounded-xl text-sm outline-none transition"
                  />
                </div>
              </div>
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="space-y-6">
            <div>
              <h2 className="text-lg font-heading font-bold text-black">
                Cover Image & Community Settings
              </h2>
              <p className="text-xs text-neutral-500 mt-0.5">
                Customize your community banner, access controls, and participation guidelines.
              </p>
            </div>

            {/* Cover Image Upload (3:1 aspect ratio) */}
            <div>
              <label className="block text-xs font-bold text-neutral-800 mb-1.5">
                Community Cover Image{' '}
                <span className="text-neutral-400 font-normal">(Recommended 3:1 aspect ratio)</span>
              </label>

              <input
                ref={fileInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={handleCoverSelect}
                className="hidden"
                aria-label="Upload community cover image"
              />

              {previewUrl || coverImageUrl ? (
                <div className="space-y-2.5">
                  <div className="relative aspect-[3/1] w-full rounded-2xl overflow-hidden border border-neutral-200 bg-neutral-100">
                    <img
                      src={previewUrl || coverImageUrl}
                      alt="Community cover preview"
                      className="w-full h-full object-cover"
                    />
                    {uploadingImage && (
                      <div className="absolute inset-0 bg-black/50 flex items-center justify-center text-white text-xs font-semibold gap-2">
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>Uploading cover image...</span>
                      </div>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={uploadingImage}
                      onClick={() => fileInputRef.current?.click()}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-neutral-200 bg-white hover:bg-neutral-50 text-xs font-semibold text-neutral-800 transition disabled:opacity-50"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      <span>Replace Image</span>
                    </button>
                    <button
                      type="button"
                      disabled={uploadingImage}
                      onClick={handleRemoveCover}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-red-200 bg-red-50 hover:bg-red-100 text-xs font-semibold text-red-700 transition disabled:opacity-50"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Remove</span>
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="w-full aspect-[3/1] rounded-2xl border-2 border-dashed border-neutral-300 hover:border-black bg-neutral-50 hover:bg-neutral-100/70 flex flex-col items-center justify-center gap-2 transition p-4 text-center"
                >
                  <ImagePlus className="w-7 h-7 text-neutral-500" />
                  <div>
                    <p className="text-xs font-bold text-neutral-800">
                      Click to upload a community cover banner
                    </p>
                    <p className="text-[11px] text-neutral-500 mt-0.5">
                      JPG, PNG, or WebP up to 10 MB • Ideal aspect ratio 3:1
                    </p>
                  </div>
                </button>
              )}

              {imageError && (
                <p className="text-xs text-red-600 mt-1.5 font-medium">{imageError}</p>
              )}
              {fieldErrors.cover && (
                <p className="text-xs text-red-600 mt-1.5 font-medium">{fieldErrors.cover}</p>
              )}
            </div>

            {/* Privacy Type */}
            <div>
              <label className="block text-xs font-bold text-neutral-800 mb-2">
                Community Privacy
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setType('public')}
                  className={`p-4 rounded-2xl border text-left transition ${
                    type === 'public'
                      ? 'border-black bg-neutral-50 ring-1 ring-black'
                      : 'border-neutral-200 hover:border-neutral-300'
                  }`}
                >
                  <div className="flex items-center gap-2 font-bold text-sm text-black">
                    <Globe className="w-4 h-4 text-emerald-600" />
                    <span>Public Community</span>
                  </div>
                  <p className="text-xs text-neutral-500 mt-1">
                    Visible in nearby searches. Non-members can view community info before joining.
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setType('private');
                    setMembershipApproval('admin_approval');
                  }}
                  className={`p-4 rounded-2xl border text-left transition ${
                    type === 'private'
                      ? 'border-black bg-neutral-50 ring-1 ring-black'
                      : 'border-neutral-200 hover:border-neutral-300'
                  }`}
                >
                  <div className="flex items-center gap-2 font-bold text-sm text-black">
                    <Lock className="w-4 h-4 text-amber-600" />
                    <span>Private Community</span>
                  </div>
                  <p className="text-xs text-neutral-500 mt-1">
                    Hidden details & items from outsiders. Requires invite code or admin approval.
                  </p>
                </button>
              </div>
            </div>

            {/* Membership Settings */}
            <div>
              <label className="block text-xs font-bold text-neutral-800 mb-2">
                Membership Settings
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setMembershipApproval('auto')}
                  disabled={type === 'private'}
                  className={`p-4 rounded-2xl border text-left transition ${
                    membershipApproval === 'auto'
                      ? 'border-black bg-neutral-50 ring-1 ring-black'
                      : 'border-neutral-200 hover:border-neutral-300'
                  } disabled:opacity-50 disabled:cursor-not-allowed`}
                >
                  <div className="flex items-center gap-2 font-bold text-sm text-black">
                    <Users className="w-4 h-4 text-neutral-700" />
                    <span>Anyone Can Join</span>
                  </div>
                  <p className="text-xs text-neutral-500 mt-1">
                    Verified users join immediately without waiting for approval.
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => setMembershipApproval('admin_approval')}
                  className={`p-4 rounded-2xl border text-left transition ${
                    membershipApproval === 'admin_approval'
                      ? 'border-black bg-neutral-50 ring-1 ring-black'
                      : 'border-neutral-200 hover:border-neutral-300'
                  }`}
                >
                  <div className="flex items-center gap-2 font-bold text-sm text-black">
                    <ShieldCheck className="w-4 h-4 text-neutral-700" />
                    <span>Admin Approval Required</span>
                  </div>
                  <p className="text-xs text-neutral-500 mt-1">
                    New members submit a request that you review and approve.
                  </p>
                </button>
              </div>
            </div>

            {/* Community Rules & Max Member Limit */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="sm:col-span-2">
                <div className="flex justify-between items-center mb-1.5">
                  <label className="block text-xs font-bold text-neutral-800">
                    Community Rules <span className="text-neutral-400 font-normal">(Optional)</span>
                  </label>
                  <span className="text-[11px] text-neutral-400">{rules.length}/2000</span>
                </div>
                <textarea
                  rows={4}
                  value={rules}
                  onChange={(e) => setRules(e.target.value)}
                  placeholder="e.g., 1. Return items clean and on time. 2. Meet at the main security gate for handovers."
                  maxLength={2000}
                  className="w-full px-3.5 py-2.5 bg-neutral-50 focus:bg-white border border-neutral-200 focus:border-black rounded-xl text-sm outline-none transition resize-none"
                />
                {fieldErrors.rules && (
                  <p className="text-xs text-red-600 mt-1 font-medium">{fieldErrors.rules}</p>
                )}
              </div>

              <div>
                <label className="block text-xs font-bold text-neutral-800 mb-1.5">
                  Max Member Limit <span className="text-neutral-400 font-normal">(Optional)</span>
                </label>
                <input
                  type="number"
                  min="2"
                  max="100000"
                  value={maxMembers}
                  onChange={(e) => {
                    setMaxMembers(e.target.value);
                    setFieldErrors((prev) => ({ ...prev, maxMembers: undefined }));
                  }}
                  placeholder="Unlimited"
                  className={`w-full px-3.5 py-2.5 bg-neutral-50 focus:bg-white border rounded-xl text-sm outline-none transition ${
                    fieldErrors.maxMembers
                      ? 'border-red-400 focus:border-red-500'
                      : 'border-neutral-200 focus:border-black'
                  }`}
                />
                <p className="text-[11px] text-neutral-400 mt-1.5">
                  Leave blank for no member cap.
                </p>
                {fieldErrors.maxMembers && (
                  <p className="text-xs text-red-600 mt-1 font-medium">{fieldErrors.maxMembers}</p>
                )}
              </div>
            </div>
          </div>
        )}

        {step === 3 && (
          <div className="space-y-6">
            <div>
              <h2 className="text-lg font-heading font-bold text-black">Review and Create</h2>
              <p className="text-xs text-neutral-500 mt-0.5">
                Verify your community details before publishing. You can go back to edit any
                section.
              </p>
            </div>

            {/* Cover Preview */}
            <div className="rounded-2xl overflow-hidden border border-neutral-200 bg-neutral-900">
              {previewUrl || coverImageUrl ? (
                <div className="aspect-[3/1] w-full">
                  <img
                    src={previewUrl || coverImageUrl}
                    alt={name}
                    className="w-full h-full object-cover"
                  />
                </div>
              ) : (
                <div className="aspect-[3/1] w-full flex items-center justify-center text-neutral-400 text-xs">
                  No cover image selected (default banner will be used)
                </div>
              )}
            </div>

            {/* Details Summary */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 bg-neutral-50 p-5 rounded-2xl border border-neutral-200 text-xs">
              <div>
                <span className="text-neutral-400 font-semibold uppercase tracking-wider text-[10px]">
                  Community Name
                </span>
                <p className="text-sm font-bold text-black mt-0.5">{name}</p>
              </div>
              <div>
                <span className="text-neutral-400 font-semibold uppercase tracking-wider text-[10px]">
                  Category
                </span>
                <p className="text-sm font-bold text-black mt-0.5">{category}</p>
              </div>
              <div>
                <span className="text-neutral-400 font-semibold uppercase tracking-wider text-[10px]">
                  Location
                </span>
                <p className="text-sm font-medium text-neutral-800 mt-0.5">
                  {locationSummary || city}
                </p>
              </div>
              <div>
                <span className="text-neutral-400 font-semibold uppercase tracking-wider text-[10px]">
                  Privacy & Membership
                </span>
                <p className="text-sm font-medium text-neutral-800 mt-0.5">
                  {type === 'public' ? 'Public' : 'Private'} •{' '}
                  {membershipApproval === 'auto' ? 'Anyone Can Join' : 'Admin Approval Required'}
                </p>
              </div>
              <div>
                <span className="text-neutral-400 font-semibold uppercase tracking-wider text-[10px]">
                  Max Members
                </span>
                <p className="text-sm font-medium text-neutral-800 mt-0.5">
                  {maxMembers ? `${maxMembers} members` : 'Unlimited'}
                </p>
              </div>
              <div className="sm:col-span-2">
                <span className="text-neutral-400 font-semibold uppercase tracking-wider text-[10px]">
                  Description
                </span>
                <p className="text-sm text-neutral-700 mt-0.5 whitespace-pre-line">{description}</p>
              </div>
              {rules.trim() && (
                <div className="sm:col-span-2">
                  <span className="text-neutral-400 font-semibold uppercase tracking-wider text-[10px]">
                    Community Rules
                  </span>
                  <p className="text-sm text-neutral-700 mt-0.5 whitespace-pre-line">{rules}</p>
                </div>
              )}
            </div>

            <div className="flex flex-wrap gap-3 text-xs">
              <button
                type="button"
                onClick={() => setStep(1)}
                className="text-neutral-600 hover:text-black font-semibold underline"
              >
                Edit Basic Info
              </button>
              <button
                type="button"
                onClick={() => setStep(2)}
                className="text-neutral-600 hover:text-black font-semibold underline"
              >
                Edit Cover & Settings
              </button>
            </div>
          </div>
        )}

        {/* Navigation Footer */}
        <div className="pt-4 border-t border-neutral-100 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={handleBack}
            disabled={submitting}
            className="px-5 py-2.5 rounded-xl border border-neutral-200 bg-white hover:bg-neutral-50 text-xs font-bold text-neutral-800 transition disabled:opacity-50"
          >
            {step === 1 ? 'Cancel' : 'Back'}
          </button>

          {step < 3 ? (
            <button
              type="button"
              onClick={handleNext}
              disabled={uploadingImage}
              className="inline-flex items-center gap-1.5 px-6 py-2.5 rounded-xl bg-black hover:bg-neutral-800 text-white text-xs font-bold transition disabled:opacity-50"
            >
              <span>Continue</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          ) : (
            <button
              type="button"
              onClick={handleSubmit}
              disabled={submitting || uploadingImage}
              className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-black hover:bg-neutral-800 text-white text-xs font-bold transition disabled:opacity-50"
            >
              {submitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Creating Community...</span>
                </>
              ) : (
                <>
                  <Check className="w-4 h-4" />
                  <span>Create Community</span>
                </>
              )}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

export default CreateCommunityScreen;
