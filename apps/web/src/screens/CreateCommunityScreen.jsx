import React, { useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Globe,
  Lock,
  Users,
  ShieldCheck,
  AlertCircle,
  Loader2,
} from 'lucide-react';
import { BUSINESS_CONFIG } from '@borrowloop/shared';
import { apiRequest, toFriendlyErrorMessage } from '../api/client.js';
import { CoverImageField } from '../components/CoverImageField.jsx';
import { CommunityLocationPicker } from '../components/CommunityLocationPicker.jsx';

const STEPS = [
  { id: 1, title: 'Basic Info', subtitle: 'Name, description & location' },
  { id: 2, title: 'Cover & Settings', subtitle: 'Banner, privacy & rules' },
  { id: 3, title: 'Review & Create', subtitle: 'Confirm and publish' },
];

export function CreateCommunityScreen({ onBack, onCreated }) {
  const [step, setStep] = useState(1);

  // Step 1: Basic Information
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [locationData, setLocationData] = useState({
    pinCode: '',
    country: 'India',
    state: '',
    city: '',
    locality: '',
    formattedAddress: '',
    placeId: '',
    coordinates: null,
  });

  // Step 2: Cover Image & Settings
  const [coverImageUrl, setCoverImageUrl] = useState('');
  const [uploadingImage, setUploadingImage] = useState(false);

  const [type, setType] = useState('public');
  const [membershipApproval, setMembershipApproval] = useState('auto');
  const [rules, setRules] = useState('');
  const [maxMembers, setMaxMembers] = useState('');

  // Form validation & submission
  const [fieldErrors, setFieldErrors] = useState({});
  const [submitError, setSubmitError] = useState('');
  const [submitting, setSubmitting] = useState(false);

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

    if (!/^\d{6}$/.test((locationData.pinCode || '').trim())) {
      errors.pinCode = 'Please enter a valid 6-digit PIN code.';
    }

    if (!locationData.city.trim() || locationData.city.trim().length < 2) {
      errors.city = 'City is required (at least 2 characters).';
    }

    if (
      !Array.isArray(locationData.coordinates) ||
      locationData.coordinates.length !== 2 ||
      !Number.isFinite(Number(locationData.coordinates[0])) ||
      !Number.isFinite(Number(locationData.coordinates[1]))
    ) {
      errors.location =
        'Please detect your GPS location, enter a PIN code, or select a location on the map.';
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

  const handleSubmit = async () => {
    if (submitting || uploadingImage) return;
    if (!validateStep1() || !validateStep2()) return;

    setSubmitting(true);
    setSubmitError('');

    try {
      const payload = {
        name: name.trim(),
        description: description.trim(),
        coverImageUrl: coverImageUrl || '',
        country: locationData.country.trim(),
        state: locationData.state.trim(),
        city: locationData.city.trim(),
        locality: locationData.locality.trim(),
        pinCode: (locationData.pinCode || '').trim(),
        formattedAddress: locationData.formattedAddress.trim(),
        placeId: locationData.placeId.trim(),
        type,
        membershipApproval,
        rules: rules.trim(),
        maxMembers: maxMembers !== '' ? Number(maxMembers) : null,
        location: {
          type: 'Point',
          coordinates: locationData.coordinates,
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

  const locationSummary =
    locationData.formattedAddress ||
    [locationData.locality, locationData.city, locationData.state, locationData.country]
      .filter(Boolean)
      .join(', ') ||
    locationData.city;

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
      <div className="bg-white border border-neutral-200 rounded-xl p-6 sm:p-8 shadow-xs space-y-6">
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

            {/* Interactive Location Picker */}
            <div className="pt-2 border-t border-neutral-100">
              <CommunityLocationPicker
                value={locationData}
                onChange={setLocationData}
                autoDetectOnMount
                fieldErrors={fieldErrors}
                onClearFieldError={(field) =>
                  setFieldErrors((prev) => ({ ...prev, [field]: undefined }))
                }
              />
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

            {/* Cover Image Upload (3:1 aspect ratio with cropping) */}
            <div>
              <label className="block text-xs font-bold text-neutral-800 mb-1.5">
                Community Cover Image{' '}
                <span className="text-neutral-400 font-normal">(Fixed 3:1 aspect ratio)</span>
              </label>

              <CoverImageField
                value={coverImageUrl}
                onChange={setCoverImageUrl}
                onUploadingChange={setUploadingImage}
              />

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
            <div className="sharp-image-frame rounded-none overflow-hidden border border-neutral-200 bg-neutral-900">
              {coverImageUrl ? (
                <div className="aspect-[3/1] w-full">
                  <img src={coverImageUrl} alt={name} className="w-full h-full object-cover" />
                </div>
              ) : (
                <div className="aspect-[3/1] w-full flex items-center justify-center text-neutral-400 text-xs">
                  No cover image selected (default banner will be used)
                </div>
              )}
            </div>

            {/* Details Summary */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 bg-neutral-50 p-5 rounded-2xl border border-neutral-200 text-xs overflow-hidden">
              <div className="min-w-0">
                <span className="text-neutral-400 font-semibold uppercase tracking-wider text-[10px]">
                  Community Name
                </span>
                <p className="text-sm font-bold text-black mt-0.5 [overflow-wrap:anywhere]">
                  {name}
                </p>
              </div>
              <div className="min-w-0">
                <span className="text-neutral-400 font-semibold uppercase tracking-wider text-[10px]">
                  Location
                </span>
                <p className="text-sm font-medium text-neutral-800 mt-0.5 [overflow-wrap:anywhere]">
                  {locationSummary || locationData.city || '—'}
                </p>
              </div>
              <div className="min-w-0">
                <span className="text-neutral-400 font-semibold uppercase tracking-wider text-[10px]">
                  Privacy & Membership
                </span>
                <p className="text-sm font-medium text-neutral-800 mt-0.5 [overflow-wrap:anywhere]">
                  {type === 'public' ? 'Public' : 'Private'} •{' '}
                  {membershipApproval === 'auto' ? 'Anyone Can Join' : 'Admin Approval Required'}
                </p>
              </div>
              <div className="min-w-0">
                <span className="text-neutral-400 font-semibold uppercase tracking-wider text-[10px]">
                  Max Members
                </span>
                <p className="text-sm font-medium text-neutral-800 mt-0.5">
                  {maxMembers ? `${maxMembers} members` : 'Unlimited'}
                </p>
              </div>
              <div className="sm:col-span-2 min-w-0">
                <span className="text-neutral-400 font-semibold uppercase tracking-wider text-[10px]">
                  Description
                </span>
                <p className="text-sm text-neutral-700 mt-0.5 whitespace-pre-line [overflow-wrap:anywhere]">
                  {description}
                </p>
              </div>
              {rules.trim() && (
                <div className="sm:col-span-2 min-w-0">
                  <span className="text-neutral-400 font-semibold uppercase tracking-wider text-[10px]">
                    Community Rules
                  </span>
                  <p className="text-sm text-neutral-700 mt-0.5 whitespace-pre-line [overflow-wrap:anywhere]">
                    {rules}
                  </p>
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
