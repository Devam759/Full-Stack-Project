import React, { useState, useEffect, useMemo } from 'react';
import {
  ArrowLeft,
  Upload,
  Trash2,
  RefreshCw,
  AlertTriangle,
  ShieldAlert,
  Search,
} from 'lucide-react';
import { toPaise, BUSINESS_CONFIG } from '@borrowloop/shared';
import { apiRequest, toFriendlyErrorMessage } from '../api/client.js';
import { CATEGORIES, CONDITIONS } from '../constants.js';
import { ListingPreview } from '../components/ListingPreview.jsx';
import { ManageAvailabilityPanel } from '../components/ManageAvailabilityPanel.jsx';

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

async function uploadSingleFile(file) {
  const signData = await apiRequest('/uploads/sign', {
    method: 'POST',
    body: JSON.stringify({ type: 'item' }),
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
      throw new Error('Image upload failed');
    }

    const uploadResult = await uploadRes.json();
    return uploadResult.secure_url;
  }

  return fileToDataUrl(file);
}

function SectionHeader({ number, title, subtitle, badge }) {
  return (
    <div className="flex items-start justify-between gap-3 pb-4 border-b border-neutral-100">
      <div className="flex items-start gap-3">
        <span className="inline-flex items-center justify-center w-7 h-7 rounded-lg bg-neutral-100 text-neutral-700 text-xs font-extrabold shrink-0">
          {number}
        </span>
        <div>
          <h2 className="text-sm font-heading font-bold text-black">{title}</h2>
          {subtitle && <p className="text-xs text-neutral-500 mt-0.5">{subtitle}</p>}
        </div>
      </div>
      {badge}
    </div>
  );
}

export function CreateItemScreen({ itemId = null, onBack, onSuccess }) {
  const isEditMode = Boolean(itemId);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState('tools_and_diy');
  const [condition, setCondition] = useState('good');
  const [photos, setPhotos] = useState([]);
  const [rentRupees, setRentRupees] = useState('150');
  const [depositRupees, setDepositRupees] = useState('1000');
  const [lateFeeRupees, setLateFeeRupees] = useState('50');
  const [minDays, setMinDays] = useState(1);
  const [maxDays, setMaxDays] = useState(7);
  const [selectedCommunities, setSelectedCommunities] = useState([]);
  const [availableCommunities, setAvailableCommunities] = useState([]);
  const [communitySearch, setCommunitySearch] = useState('');
  const [electronicsWarningAccepted, setElectronicsWarningAccepted] = useState(false);
  const [blockedDates, setBlockedDates] = useState([]);
  const [showManageAvailability, setShowManageAvailability] = useState(false);

  const [loadingItem, setLoadingItem] = useState(isEditMode);
  const [uploading, setUploading] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);

  const isDataSensitive = BUSINESS_CONFIG.DATA_SENSITIVE_CATEGORIES.includes(category);

  // Fetch communities where user is a member, and existing item if editing
  useEffect(() => {
    let cancelled = false;
    async function loadInitialData() {
      if (isEditMode) setLoadingItem(true);
      try {
        const [commData, itemData] = await Promise.all([
          apiRequest('/communities/mine'),
          isEditMode ? apiRequest(`/items/${itemId}`) : Promise.resolve(null),
        ]);
        if (cancelled) return;

        const joined = (commData.communities || []).filter((c) => c.membershipStatus === 'active');
        setAvailableCommunities(joined);

        if (itemData) {
          setTitle(itemData.title || '');
          setDescription(itemData.description || '');
          setCategory(itemData.category || 'tools_and_diy');
          setCondition(itemData.condition || 'good');
          setPhotos(itemData.photos || []);
          setRentRupees(String((itemData.rentPerDayPaise ?? 0) / 100));
          setDepositRupees(String((itemData.depositPaise ?? 0) / 100));
          setLateFeeRupees(String((itemData.lateFeePerDayPaise ?? 0) / 100));
          setMinDays(itemData.minDays ?? 1);
          setMaxDays(itemData.maxDays ?? 7);
          const commIds = (itemData.communityIds || []).map((c) =>
            typeof c === 'object' ? c._id : c,
          );
          setSelectedCommunities(commIds);
          if (BUSINESS_CONFIG.DATA_SENSITIVE_CATEGORIES.includes(itemData.category)) {
            setElectronicsWarningAccepted(true);
          }
        } else if (joined.length > 0) {
          setSelectedCommunities([joined[0]._id]);
        }
      } catch (err) {
        if (!cancelled && isEditMode) {
          setError(toFriendlyErrorMessage(err, 'Could not load item details for editing.'));
        }
      } finally {
        if (!cancelled && isEditMode) {
          setLoadingItem(false);
        }
      }
    }
    loadInitialData();
    return () => {
      cancelled = true;
    };
  }, [isEditMode, itemId]);

  const filteredCommunities = useMemo(() => {
    const q = communitySearch.trim().toLowerCase();
    if (!q) return availableCommunities;
    return availableCommunities.filter(
      (c) => (c.name || '').toLowerCase().includes(q) || (c.city || '').toLowerCase().includes(q),
    );
  }, [availableCommunities, communitySearch]);

  const selectedCommunityNames = useMemo(
    () =>
      availableCommunities.filter((c) => selectedCommunities.includes(c._id)).map((c) => c.name),
    [availableCommunities, selectedCommunities],
  );

  const processFiles = async (fileList) => {
    const files = Array.from(fileList || []).filter((f) => f.type.startsWith('image/'));
    if (!files.length) return;

    if (photos.length + files.length > BUSINESS_CONFIG.MAX_ITEM_PHOTOS) {
      setError(`You can only upload up to ${BUSINESS_CONFIG.MAX_ITEM_PHOTOS} photos`);
      return;
    }

    setUploading(true);
    setError(null);

    try {
      for (const file of files) {
        const uploadedUrl = await uploadSingleFile(file);
        setPhotos((prev) => [...prev, uploadedUrl]);
      }
    } catch (err) {
      setError(toFriendlyErrorMessage(err, 'Could not upload photo. Please try again.'));
    } finally {
      setUploading(false);
    }
  };

  const handlePhotoUpload = async (e) => {
    await processFiles(e.target.files);
    e.target.value = '';
  };

  const handleDrop = async (e) => {
    e.preventDefault();
    setIsDragging(false);
    if (uploading || photos.length >= BUSINESS_CONFIG.MAX_ITEM_PHOTOS) return;
    await processFiles(e.dataTransfer.files);
  };

  const handleReplacePhoto = async (idx, e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setUploading(true);
    setError(null);
    try {
      const uploadedUrl = await uploadSingleFile(file);
      setPhotos((prev) => prev.map((p, i) => (i === idx ? uploadedUrl : p)));
    } catch (err) {
      setError(toFriendlyErrorMessage(err, 'Could not replace photo. Please try again.'));
    } finally {
      setUploading(false);
    }
  };

  const removePhoto = (idx) => {
    setPhotos((prev) => prev.filter((_, i) => i !== idx));
  };

  const toggleCommunity = (id) => {
    setSelectedCommunities((prev) =>
      prev.includes(id) ? prev.filter((cId) => cId !== id) : [...prev, id],
    );
  };

  const handleSelectAllCommunities = () => {
    const idsToAdd = filteredCommunities.map((c) => c._id);
    setSelectedCommunities((prev) => Array.from(new Set([...prev, ...idsToAdd])));
  };

  const handleClearCommunities = () => {
    setSelectedCommunities([]);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (submitting || uploading) return;
    setError(null);

    if (photos.length === 0) {
      setError('Please upload at least one photo of the item');
      return;
    }

    if (selectedCommunities.length === 0) {
      setError('Please select at least one community for this listing');
      return;
    }

    if (Number(minDays) > Number(maxDays)) {
      setError('Minimum borrowing days cannot exceed maximum borrowing days');
      return;
    }

    if (isDataSensitive && !electronicsWarningAccepted) {
      setError('You must acknowledge the electronics data-reset warning before proceeding');
      return;
    }

    let rentPaise;
    let depositPaise;
    let lateFeePaise;
    try {
      rentPaise = toPaise(rentRupees);
      depositPaise = toPaise(depositRupees);
      lateFeePaise = lateFeeRupees ? toPaise(lateFeeRupees) : 0;
    } catch {
      setError('Please enter valid numeric amounts for rent and deposit');
      return;
    }

    const payload = {
      title,
      description,
      category,
      condition,
      photos,
      rentPerDayPaise: rentPaise,
      depositPaise,
      lateFeePerDayPaise: lateFeePaise,
      minDays: Number(minDays),
      maxDays: Number(maxDays),
      communityIds: selectedCommunities,
      electronicsWarningAccepted: isDataSensitive ? electronicsWarningAccepted : undefined,
      blockedDates: !isEditMode && blockedDates.length > 0 ? blockedDates : undefined,
    };

    setSubmitting(true);
    try {
      const data = await apiRequest(isEditMode ? `/items/${itemId}` : '/items', {
        method: isEditMode ? 'PATCH' : 'POST',
        body: JSON.stringify(payload),
      });

      onSuccess(data);
    } catch (err) {
      setError(
        toFriendlyErrorMessage(
          err,
          isEditMode
            ? 'Could not save changes. Please try again.'
            : 'Could not list item. Please try again.',
        ),
      );
    } finally {
      setSubmitting(false);
    }
  };

  if (loadingItem) {
    return (
      <div className="max-w-[1200px] mx-auto py-16 text-center text-sm text-neutral-500">
        Loading item details...
      </div>
    );
  }

  return (
    <div className="max-w-[1200px] mx-auto space-y-6 pb-24">
      {/* Top Navigation & Page Heading */}
      <div className="space-y-3">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 text-xs font-bold text-neutral-600 hover:text-black transition"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>{isEditMode ? 'Back to item' : 'Back to items'}</span>
        </button>

        <div>
          <h1 className="text-3xl font-heading font-black tracking-tight text-black">
            {isEditMode ? 'Edit item' : 'List an item'}
          </h1>
          <p className="text-sm text-neutral-500 mt-1">
            {isEditMode
              ? 'Update your item details, pricing, photos, or community visibility.'
              : 'Share something useful with your community and earn by lending it.'}
          </p>
        </div>
      </div>

      {error && (
        <div className="p-4 bg-red-50 border border-red-200 text-red-700 rounded-2xl text-xs flex items-center gap-2.5">
          <ShieldAlert className="w-4 h-4 shrink-0 text-red-600" />
          <span className="font-medium">{error}</span>
        </div>
      )}

      {/* Main Two-Column Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left Column: 5-Section Listing Form (~65%) */}
        <form onSubmit={handleSubmit} className="lg:col-span-8 space-y-6">
          {/* Section 01: Item Details */}
          <section className="bg-white border border-neutral-200 rounded-2xl p-6 shadow-xs space-y-5">
            <SectionHeader
              number="01"
              title="Item Details"
              subtitle="Give your item a clear title and accurate category."
            />

            <div>
              <label
                htmlFor="item-title"
                className="block text-xs font-bold text-neutral-800 mb-1.5"
              >
                Item Title *
              </label>
              <input
                id="item-title"
                type="text"
                required
                minLength={3}
                maxLength={100}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Sony Alpha A7 III Camera Body"
                className="w-full px-4 py-3 bg-neutral-50 hover:bg-neutral-100/70 focus:bg-white border border-neutral-200 focus:border-black rounded-xl text-sm transition outline-none"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="item-category"
                  className="block text-xs font-bold text-neutral-800 mb-1.5"
                >
                  Category *
                </label>
                <select
                  id="item-category"
                  value={category}
                  onChange={(e) => {
                    setCategory(e.target.value);
                    setElectronicsWarningAccepted(false);
                  }}
                  className="w-full px-4 py-3 bg-neutral-50 hover:bg-neutral-100/70 focus:bg-white border border-neutral-200 focus:border-black rounded-xl text-sm transition outline-none cursor-pointer"
                >
                  {CATEGORIES.map((c) => (
                    <option key={c.value} value={c.value}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="item-condition"
                  className="block text-xs font-bold text-neutral-800 mb-1.5"
                >
                  Condition *
                </label>
                <select
                  id="item-condition"
                  value={condition}
                  onChange={(e) => setCondition(e.target.value)}
                  className="w-full px-4 py-3 bg-neutral-50 hover:bg-neutral-100/70 focus:bg-white border border-neutral-200 focus:border-black rounded-xl text-sm transition outline-none cursor-pointer"
                >
                  {CONDITIONS.map((c) => (
                    <option key={c.value} value={c.value}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {isDataSensitive && (
              <div className="p-4 bg-neutral-50 border border-neutral-200 rounded-2xl text-xs text-neutral-900 space-y-2.5">
                <div className="flex items-start gap-2.5">
                  <AlertTriangle className="w-4 h-4 text-black shrink-0 mt-0.5" />
                  <div className="font-bold text-black">Electronic device data advisory</div>
                </div>
                <p className="text-xs text-neutral-600 leading-relaxed">
                  Before lending electronics that store personal files or accounts, make sure all
                  private data is cleared and factory reset.
                </p>
                <label className="flex items-start gap-2.5 pt-1 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={electronicsWarningAccepted}
                    onChange={(e) => setElectronicsWarningAccepted(e.target.checked)}
                    className="mt-0.5 accent-black"
                  />
                  <span className="text-xs font-semibold text-black">
                    I understand and agree to wipe all private accounts and files prior to handover.
                  </span>
                </label>
              </div>
            )}
          </section>

          {/* Section 02: Item Photos */}
          <section className="bg-white border border-neutral-200 rounded-2xl p-6 shadow-xs space-y-5">
            <SectionHeader
              number="02"
              title="Item Photos"
              subtitle={`Upload 1 to ${BUSINESS_CONFIG.MAX_ITEM_PHOTOS} clear photos. The first photo is your main listing image.`}
              badge={
                <span className="text-xs font-bold text-neutral-500">
                  {photos.length} / {BUSINESS_CONFIG.MAX_ITEM_PHOTOS}
                </span>
              }
            />

            {photos.length < BUSINESS_CONFIG.MAX_ITEM_PHOTOS && (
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
                <Upload className="w-7 h-7 mx-auto mb-2 text-neutral-400" />
                <p className="text-sm font-bold text-black">
                  Drag and drop your photos here, or browse
                </p>
                <p className="text-xs text-neutral-500 mt-1">
                  Supported formats: JPG, PNG, WEBP • Up to {BUSINESS_CONFIG.MAX_ITEM_PHOTOS} images
                </p>
                <label className="mt-4 inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-black hover:bg-neutral-800 text-white text-xs font-bold cursor-pointer transition">
                  <Upload className="w-3.5 h-3.5" />
                  <span>{uploading ? 'Uploading...' : 'Upload Photos'}</span>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    multiple
                    onChange={handlePhotoUpload}
                    className="hidden"
                    disabled={uploading}
                  />
                </label>
              </div>
            )}

            {photos.length > 0 && (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                {photos.map((url, idx) => (
                  <div
                    key={`${url.slice(0, 40)}-${idx}`}
                    className="sharp-image-frame relative aspect-[5/4] rounded-none overflow-hidden border border-neutral-200 bg-neutral-100 group"
                  >
                    <img
                      src={url}
                      alt={`Item photo ${idx + 1}`}
                      className="w-full h-full object-cover"
                    />

                    {idx === 0 && (
                      <span className="absolute top-2 left-2 px-2 py-0.5 rounded-lg text-[10px] font-bold bg-black text-white shadow-xs">
                        Main image
                      </span>
                    )}

                    <div className="absolute top-2 right-2 flex items-center gap-1.5">
                      <label
                        title="Replace photo"
                        className="p-1.5 bg-white/95 hover:bg-white text-black rounded-full transition shadow-xs cursor-pointer"
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                        <input
                          type="file"
                          accept="image/jpeg,image/png,image/webp"
                          onChange={(e) => handleReplacePhoto(idx, e)}
                          className="hidden"
                          disabled={uploading}
                        />
                      </label>
                      <button
                        type="button"
                        onClick={() => removePhoto(idx)}
                        aria-label={`Remove photo ${idx + 1}`}
                        className="p-1.5 bg-black/80 hover:bg-black text-white rounded-full transition shadow-xs"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {uploading && (
              <p className="text-xs text-neutral-600 font-semibold animate-pulse">
                Uploading photos...
              </p>
            )}
          </section>

          {/* Section 03: Description */}
          <section className="bg-white border border-neutral-200 rounded-2xl p-6 shadow-xs space-y-5">
            <SectionHeader
              number="03"
              title="Description"
              subtitle="Help neighbors understand what is included and how to care for it."
              badge={
                <span className="text-xs font-medium text-neutral-400">
                  {description.length} / 2000
                </span>
              }
            />

            <div>
              <label
                htmlFor="item-description"
                className="block text-xs font-bold text-neutral-800 mb-1.5"
              >
                Description *
              </label>
              <textarea
                id="item-description"
                required
                rows={5}
                minLength={10}
                maxLength={2000}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Describe features, accessories included, usage guidelines, and preferred handover spots."
                className="w-full px-4 py-3 bg-neutral-50 hover:bg-neutral-100/70 focus:bg-white border border-neutral-200 focus:border-black rounded-xl text-sm transition outline-none resize-y"
              />
            </div>
          </section>

          {/* Section 04: Pricing & Borrowing Terms */}
          <section className="bg-white border border-neutral-200 rounded-2xl p-6 shadow-xs space-y-5">
            <SectionHeader
              number="04"
              title="Pricing & Borrowing Terms"
              subtitle="Set transparent daily rates and borrowing limits."
              badge={
                <span className="px-2.5 py-1 rounded-lg text-xs font-bold bg-amber-400 text-black shadow-xs">
                  Demo money
                </span>
              }
            />

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="item-rent"
                  className="block text-xs font-bold text-neutral-700 mb-1"
                >
                  Daily Rent (₹) *
                </label>
                <input
                  id="item-rent"
                  type="number"
                  min="0"
                  max="10000"
                  required
                  value={rentRupees}
                  onChange={(e) => setRentRupees(e.target.value)}
                  className="w-full px-4 py-3 bg-neutral-50 hover:bg-neutral-100/70 focus:bg-white border border-neutral-200 focus:border-black rounded-xl text-sm font-bold outline-none transition"
                />
                <p className="text-[11px] text-neutral-500 mt-1">
                  Per-day borrowing charge earned when completed (set 0 for free).
                </p>
              </div>

              <div>
                <label
                  htmlFor="item-deposit"
                  className="block text-xs font-bold text-neutral-700 mb-1"
                >
                  Security Deposit (₹) *
                </label>
                <input
                  id="item-deposit"
                  type="number"
                  min="0"
                  max="50000"
                  required
                  value={depositRupees}
                  onChange={(e) => setDepositRupees(e.target.value)}
                  className="w-full px-4 py-3 bg-neutral-50 hover:bg-neutral-100/70 focus:bg-white border border-neutral-200 focus:border-black rounded-xl text-sm font-bold outline-none transition"
                />
                <p className="text-[11px] text-neutral-500 mt-1">
                  Held in escrow and refundable according to applicable borrowing and return
                  policies.
                </p>
              </div>

              <div>
                <label
                  htmlFor="item-late-fee"
                  className="block text-xs font-bold text-neutral-700 mb-1"
                >
                  Late Fee Per Day (₹, optional)
                </label>
                <input
                  id="item-late-fee"
                  type="number"
                  min="0"
                  max="10000"
                  value={lateFeeRupees}
                  onChange={(e) => setLateFeeRupees(e.target.value)}
                  className="w-full px-4 py-3 bg-neutral-50 hover:bg-neutral-100/70 focus:bg-white border border-neutral-200 focus:border-black rounded-xl text-sm outline-none transition"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="item-min-days"
                    className="block text-xs font-bold text-neutral-700 mb-1"
                  >
                    Min Days (1-30)
                  </label>
                  <input
                    id="item-min-days"
                    type="number"
                    min="1"
                    max="30"
                    value={minDays}
                    onChange={(e) => setMinDays(e.target.value)}
                    className="w-full px-4 py-3 bg-neutral-50 hover:bg-neutral-100/70 focus:bg-white border border-neutral-200 focus:border-black rounded-xl text-sm outline-none transition"
                  />
                </div>
                <div>
                  <label
                    htmlFor="item-max-days"
                    className="block text-xs font-bold text-neutral-700 mb-1"
                  >
                    Max Days (1-30)
                  </label>
                  <input
                    id="item-max-days"
                    type="number"
                    min="1"
                    max="30"
                    value={maxDays}
                    onChange={(e) => setMaxDays(e.target.value)}
                    className="w-full px-4 py-3 bg-neutral-50 hover:bg-neutral-100/70 focus:bg-white border border-neutral-200 focus:border-black rounded-xl text-sm outline-none transition"
                  />
                </div>
              </div>
            </div>
          </section>

          {/* Section 05: Share With Communities */}
          <section className="bg-white border border-neutral-200 rounded-2xl p-6 shadow-xs space-y-4">
            <SectionHeader
              number="05"
              title="Share With Communities"
              subtitle="Choose which of your communities can discover and borrow this item."
              badge={
                <span className="px-2.5 py-1 rounded-lg text-xs font-bold bg-neutral-100 text-neutral-700">
                  {selectedCommunities.length} selected
                </span>
              }
            />

            {availableCommunities.length === 0 ? (
              <p className="text-xs text-neutral-600 bg-neutral-50 p-4 rounded-2xl border border-neutral-200">
                You haven&apos;t joined any communities yet. Join a community first before listing
                items!
              </p>
            ) : (
              <>
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="relative flex-1">
                    <Search className="w-3.5 h-3.5 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={communitySearch}
                      onChange={(e) => setCommunitySearch(e.target.value)}
                      placeholder="Search communities by name or city..."
                      aria-label="Search communities"
                      className="w-full pl-8 pr-3 py-2 bg-neutral-50 focus:bg-white border border-neutral-200 focus:border-black rounded-xl text-xs outline-none transition"
                    />
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={handleSelectAllCommunities}
                      className="px-3 py-2 rounded-xl border border-neutral-200 hover:border-black text-xs font-bold text-black transition"
                    >
                      Select All
                    </button>
                    <button
                      type="button"
                      onClick={handleClearCommunities}
                      className="px-3 py-2 rounded-xl border border-neutral-200 hover:border-black text-xs font-bold text-neutral-600 hover:text-black transition"
                    >
                      Clear Selection
                    </button>
                  </div>
                </div>

                {filteredCommunities.length === 0 ? (
                  <p className="text-xs text-neutral-500 py-3 text-center">
                    No communities match &ldquo;{communitySearch}&rdquo;.
                  </p>
                ) : (
                  <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                    {filteredCommunities.map((c) => {
                      const isChecked = selectedCommunities.includes(c._id);
                      return (
                        <label
                          key={c._id}
                          className={`flex items-center gap-3 p-3.5 rounded-xl border text-xs cursor-pointer transition ${
                            isChecked
                              ? 'bg-neutral-50 border-black'
                              : 'bg-white border-neutral-200 hover:border-neutral-400'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={isChecked}
                            onChange={() => toggleCommunity(c._id)}
                            className="accent-black w-4 h-4 rounded"
                          />
                          <div className="flex-1 min-w-0">
                            <span className="font-bold text-black text-sm block truncate">
                              {c.name}
                            </span>
                            <span className="text-xs text-neutral-500">{c.city}</span>
                          </div>
                        </label>
                      );
                    })}
                  </div>
                )}
              </>
            )}
          </section>

          {/* Optional: Manage Availability (pre-block unavailable dates on publish) */}
          {!isEditMode && (
            <section className="bg-white border border-neutral-200 rounded-2xl p-6 shadow-xs space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-3">
                  <span className="inline-flex items-center justify-center w-7 h-7 rounded-lg bg-neutral-100 text-neutral-700 text-xs font-extrabold shrink-0">
                    06
                  </span>
                  <div>
                    <h2 className="text-sm font-heading font-bold text-black">
                      Manage Availability (Optional)
                    </h2>
                    <p className="text-xs text-neutral-500 mt-0.5">
                      Mark specific dates or ranges as unavailable before publishing.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowManageAvailability((v) => !v)}
                  className="px-3.5 py-1.5 rounded-lg border border-neutral-200 hover:border-black text-xs font-bold text-black transition shrink-0"
                >
                  {showManageAvailability
                    ? 'Hide calendar'
                    : blockedDates.length > 0
                      ? `Edit (${blockedDates.length} blocked)`
                      : 'Set unavailable dates'}
                </button>
              </div>

              {showManageAvailability && (
                <div className="pt-2 border-t border-neutral-100">
                  <ManageAvailabilityPanel
                    mode="draft"
                    draftBlockedDates={blockedDates}
                    onChangeDraftBlockedDates={setBlockedDates}
                  />
                </div>
              )}
            </section>
          )}

          {/* Publish Section */}
          <div className="bg-white border border-neutral-200 rounded-2xl p-5 shadow-xs flex flex-col-reverse sm:flex-row items-center justify-between gap-3">
            <button
              type="button"
              onClick={onBack}
              className="w-full sm:w-auto px-6 py-3.5 rounded-lg border border-neutral-300 hover:border-black text-xs font-bold text-neutral-700 hover:text-black transition"
            >
              Cancel
            </button>

            <button
              type="submit"
              disabled={submitting || uploading || availableCommunities.length === 0}
              className="w-full sm:w-auto px-8 py-3.5 bg-black hover:bg-neutral-800 active:bg-neutral-900 text-white text-sm font-bold rounded-lg transition shadow-xs disabled:opacity-50"
            >
              {submitting
                ? isEditMode
                  ? 'Saving changes...'
                  : 'Publishing...'
                : isEditMode
                  ? 'Save changes'
                  : 'Publish Item Listing'}
            </button>
          </div>
        </form>

        {/* Right Column: Sticky Live Listing Preview + Tips (~35%) */}
        <aside className="lg:col-span-4 lg:sticky lg:top-24">
          <ListingPreview
            title={title}
            category={category}
            condition={condition}
            primaryPhoto={photos[0]}
            rentRupees={rentRupees}
            depositRupees={depositRupees}
            minDays={minDays}
            maxDays={maxDays}
            selectedCommunityNames={selectedCommunityNames}
          />
        </aside>
      </div>
    </div>
  );
}

export default CreateItemScreen;
