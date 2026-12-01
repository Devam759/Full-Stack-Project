export const CATEGORIES = [
  { value: 'books_and_study', label: 'Books & Study Material' },
  { value: 'electronics_and_gadgets', label: 'Electronics & Tech Gadgets' },
  { value: 'home_and_kitchen', label: 'Home & Kitchen Appliances' },
  { value: 'tools_and_diy', label: 'Tools & DIY Equipment' },
  { value: 'sports_and_fitness', label: 'Sports & Fitness Gear' },
  { value: 'outdoor_and_camping', label: 'Outdoor & Camping Equipment' },
  { value: 'board_games_and_hobbies', label: 'Board Games & Hobbies' },
  { value: 'party_and_events', label: 'Party, Audio & Event Supplies' },
  { value: 'clothing_and_costumes', label: 'Clothing & Costumes' },
  { value: 'musical_instruments', label: 'Musical Instruments' },
  { value: 'other', label: 'Other Useful Everyday Items' },
];

export const BROWSE_CATEGORIES = [
  { id: '', label: 'All Items' },
  { id: 'books_and_study', label: 'Books & Study' },
  { id: 'electronics_and_gadgets', label: 'Electronics & Tech' },
  { id: 'home_and_kitchen', label: 'Home & Kitchen' },
  { id: 'tools_and_diy', label: 'Tools & DIY' },
  { id: 'sports_and_fitness', label: 'Sports & Fitness' },
  { id: 'outdoor_and_camping', label: 'Outdoor & Camping' },
  { id: 'board_games_and_hobbies', label: 'Board Games' },
  { id: 'party_and_events', label: 'Party & Events' },
  { id: 'clothing_and_costumes', label: 'Clothing' },
  { id: 'musical_instruments', label: 'Music & Instruments' },
  { id: 'other', label: 'Other' },
];

export const CONDITIONS = [
  { value: 'new', label: 'Brand New (Unused / in box)' },
  { value: 'like_new', label: 'Like New (Flawless condition)' },
  { value: 'good', label: 'Good (Minor wear, fully functional)' },
  { value: 'fair', label: 'Fair (Visible wear, works normally)' },
];

export const BOOKING_STATUS_BADGES = {
  requested: { label: 'Requested', bg: 'bg-amber-100', text: 'text-amber-800' },
  accepted: { label: 'Accepted', bg: 'bg-indigo-100', text: 'text-indigo-800' },
  picked_up: { label: 'In Use', bg: 'bg-emerald-100', text: 'text-emerald-800' },
  returned: { label: 'Returned', bg: 'bg-blue-100', text: 'text-blue-800' },
  disputed: { label: 'Disputed', bg: 'bg-rose-100', text: 'text-rose-800' },
  completed: { label: 'Completed', bg: 'bg-emerald-100', text: 'text-emerald-800' },
  cancelled: { label: 'Cancelled', bg: 'bg-slate-100', text: 'text-slate-700' },
  expired: { label: 'Expired', bg: 'bg-slate-100', text: 'text-slate-600' },
};

export const TERMINAL_BOOKING_STATUSES = ['completed', 'cancelled', 'expired'];

export const REPORT_REASONS_BY_TYPE = {
  item: [
    { value: 'prohibited_item', label: 'Prohibited or Illegal Item' },
    { value: 'misleading', label: 'Misleading Description or Photos' },
    { value: 'unsafe', label: 'Unsafe or Damaged Beyond Use' },
    { value: 'spam', label: 'Spam or Duplicate Listing' },
    { value: 'other', label: 'Other Issue' },
  ],
  user: [
    { value: 'harassment', label: 'Harassment or Abusive Behavior' },
    { value: 'fraud', label: 'Suspected Fraud or Scam' },
    { value: 'fake_profile', label: 'Fake Profile or Impersonation' },
    { value: 'inappropriate', label: 'Inappropriate Content or Conduct' },
    { value: 'other', label: 'Other Safety Concern' },
  ],
  message: [
    { value: 'harassment', label: 'Harassment or Offensive Language' },
    { value: 'spam', label: 'Spam or Promotional Content' },
    { value: 'threat', label: 'Threats or Intimidation' },
    { value: 'inappropriate', label: 'Inappropriate Content' },
    { value: 'other', label: 'Other Safety Concern' },
  ],
};

export const DEFAULT_NEARBY_LOCATION = {
  lat: 12.97,
  lng: 77.59,
  radius: 50000,
};

/**
 * Extracts valid saved [lat, lng] coordinates from a user's approxLocation,
 * ignoring the unset [0, 0] schema default.
 */
export function getSavedUserCoords(user) {
  const coords = user?.approxLocation?.coordinates;
  if (!Array.isArray(coords) || coords.length < 2) return null;
  const [lng, lat] = coords;
  if (typeof lat !== 'number' || typeof lng !== 'number') return null;
  if (lat === 0 && lng === 0) return null;
  return { lat, lng };
}
