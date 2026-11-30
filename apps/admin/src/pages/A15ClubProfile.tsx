import React, { useState, useEffect, useRef } from 'react';
import {
  Building2,
  MapPin,
  Phone,
  Mail,
  Camera,
  Trash2,
  Save,
  CheckCircle2,
  AlertCircle,
  ShieldCheck,
  Upload,
  Info,
} from 'lucide-react';
import { api, getCurrentClubId } from '../lib/api';

const AVAILABLE_AMENITIES = [
  'Free On-site Parking',
  'Changing Rooms & Lockers',
  'Hot Showers',
  'Racquet & Shuttlecock Hire',
  'Pro Shop & Restringing',
  'Café / Licensed Bar',
  'High-speed Wi-Fi',
  'Accessible / Step-free Access',
  'Sauna / Steam Room',
  'Fitness Suite / Gym',
];

interface ClubProfileData {
  name: string;
  description: string;
  email: string;
  phone: string;
  addressLine1: string;
  city: string;
  postcode: string;
  amenities: string[];
  photos: string[];
}

const DEFAULT_WRFC_PROFILE: ClubProfileData = {
  name: 'Wimbledon Racquets & Fitness Club',
  description:
    'South West London’s premier badminton and squash club. Offering 7 world-class sprung timber badminton courts, licensed lounge bar, and comprehensive fitness facilities.',
  email: 'info@wrfc.co.uk',
  phone: '020 8947 5806',
  addressLine1: 'Cranbrook Road',
  city: 'Wimbledon, London',
  postcode: 'SW19 4HD',
  amenities: [
    'Free On-site Parking',
    'Changing Rooms & Lockers',
    'Hot Showers',
    'Racquet & Shuttlecock Hire',
    'Pro Shop & Restringing',
    'Café / Licensed Bar',
    'High-speed Wi-Fi',
  ],
  photos: [
    'https://images.unsplash.com/photo-1626224583764-f87db24ac4ea?auto=format&fit=crop&w=600&q=80',
    'https://images.unsplash.com/photo-1546519638-68e109498ffc?auto=format&fit=crop&w=600&q=80',
  ],
};

export const A15ClubProfile: React.FC = () => {
  const clubId = getCurrentClubId();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [profile, setProfile] = useState<ClubProfileData>(DEFAULT_WRFC_PROFILE);
  const [isStrippingExif, setIsStrippingExif] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [statusMessage, setStatusMessage] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  useEffect(() => {
    async function loadProfile() {
      try {
        const data = await api.getProfile(clubId);
        if (data && data.name) {
          setProfile((prev) => ({
            ...prev,
            name: data.name || prev.name,
            description: data.description || prev.description,
            email: data.email || prev.email,
            phone: data.phone || prev.phone,
            amenities: Array.isArray(data.amenities) ? data.amenities : prev.amenities,
            photos: Array.isArray(data.photos) ? data.photos : prev.photos,
          }));
        }
      } catch {
        // Fallback
      }
    }
    loadProfile();
  }, [clubId]);

  const handleToggleAmenity = (amenity: string) => {
    setProfile((prev) => ({
      ...prev,
      amenities: prev.amenities.includes(amenity)
        ? prev.amenities.filter((a) => a !== amenity)
        : [...prev.amenities, amenity],
    }));
  };

  /**
   * Client-side EXIF Stripping via HTML5 Offscreen Canvas
   * Drawing the image onto a canvas and re-exporting to JPEG data URL
   * strips all EXIF metadata (GPS, device info, camera tags) completely.
   */
  const processImageAndStripExif = (file: File): Promise<string> => {
    return new Promise((resolve, reject) => {
      // 5 MB limit check (Spec §5.2 A15)
      if (file.size > 5 * 1024 * 1024) {
        reject(new Error(`File ${file.name} exceeds 5 MB limit.`));
        return;
      }

      const reader = new FileReader();
      reader.onload = (readerEvent) => {
        const img = new Image();
        img.onload = () => {
          const canvas = document.createElement('canvas');
          canvas.width = img.width;
          canvas.height = img.height;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            reject(new Error('Canvas context unavailable'));
            return;
          }

          // Draw pure pixels onto canvas
          ctx.drawImage(img, 0, 0);

          // Re-encode to clean JPEG with 0.85 quality, stripping all metadata
          const cleanDataUrl = canvas.toDataURL('image/jpeg', 0.85);
          resolve(cleanDataUrl);
        };
        img.onerror = () => reject(new Error('Invalid image file'));
        img.src = readerEvent.target?.result as string;
      };
      reader.onerror = () => reject(new Error('Failed to read file'));
      reader.readAsDataURL(file);
    });
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    if (profile.photos.length + files.length > 10) {
      setStatusMessage({
        type: 'error',
        text: 'Maximum 10 photos allowed per club profile (Spec §5.2 A15).',
      });
      return;
    }

    setIsStrippingExif(true);
    setStatusMessage(null);

    try {
      const processedList: string[] = [];
      for (let i = 0; i < files.length; i++) {
        const file = files[i];
        if (file) {
          const cleanDataUrl = await processImageAndStripExif(file);
          processedList.push(cleanDataUrl);
        }
      }

      setProfile((prev) => ({
        ...prev,
        photos: [...prev.photos, ...processedList],
      }));

      setStatusMessage({
        type: 'success',
        text: `Successfully uploaded ${processedList.length} photo(s) with EXIF metadata stripped.`,
      });
    } catch (err: any) {
      setStatusMessage({
        type: 'error',
        text: err.message || 'Error processing photos.',
      });
    } finally {
      setIsStrippingExif(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  const handleDeletePhoto = (index: number) => {
    setProfile((prev) => ({
      ...prev,
      photos: prev.photos.filter((_, idx) => idx !== index),
    }));
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSaving(true);
    setStatusMessage(null);

    try {
      await api.updateProfile(clubId, {
        name: profile.name,
        description: profile.description,
        email: profile.email,
        phone: profile.phone,
        amenities: profile.amenities,
        photos: profile.photos,
      });

      setStatusMessage({
        type: 'success',
        text: 'Club public profile and photo gallery updated successfully!',
      });
    } catch (err: any) {
      setStatusMessage({
        type: 'error',
        text: err.message || 'Failed to update club profile.',
      });
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="space-y-6 max-w-5xl">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-200">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-2xl font-bold text-slate-900">Club Profile &amp; Media Gallery</h2>
            <span className="text-xs bg-teal-100 text-teal-800 font-mono px-2 py-0.5 rounded font-semibold">
              A15
            </span>
          </div>
          <p className="text-slate-600 text-sm mt-1">
            Maintain your club details, contact info, player amenities, and photo gallery.
          </p>
        </div>

        <button
          onClick={handleSave}
          disabled={isSaving}
          className="inline-flex items-center gap-2 px-5 py-2.5 bg-teal-600 hover:bg-teal-700 text-white rounded-lg text-sm font-semibold shadow-sm transition-colors disabled:opacity-50"
        >
          <Save className="w-4 h-4" />
          <span>{isSaving ? 'Saving...' : 'Save Profile'}</span>
        </button>
      </div>

      {/* Notifications */}
      {statusMessage && (
        <div
          className={`p-4 rounded-xl flex items-start gap-3 text-sm ${
            statusMessage.type === 'success'
              ? 'bg-emerald-50 border border-emerald-200 text-emerald-800'
              : 'bg-rose-50 border border-rose-200 text-rose-800'
          }`}
        >
          {statusMessage.type === 'success' ? (
            <CheckCircle2 className="w-5 h-5 text-emerald-600 flex-shrink-0 mt-0.5" />
          ) : (
            <AlertCircle className="w-5 h-5 text-rose-600 flex-shrink-0 mt-0.5" />
          )}
          <span className="font-medium">{statusMessage.text}</span>
        </div>
      )}

      {/* Profile Form */}
      <form onSubmit={handleSave} className="space-y-6">
        {/* Core Details */}
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-6 space-y-4">
          <h3 className="font-bold text-slate-900 text-sm uppercase tracking-wide border-b border-slate-100 pb-3">
            Club Identity &amp; Contact
          </h3>

          <div>
            <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">
              Club Official Name
            </label>
            <input
              type="text"
              required
              value={profile.name}
              onChange={(e) => setProfile({ ...profile, name: e.target.value })}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">
              Club Description (Shown on Venue Detail Screen)
            </label>
            <textarea
              rows={3}
              value={profile.description}
              onChange={(e) => setProfile({ ...profile, description: e.target.value })}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">
                Contact Phone
              </label>
              <div className="relative">
                <Phone className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="text"
                  value={profile.phone}
                  onChange={(e) => setProfile({ ...profile, phone: e.target.value })}
                  className="w-full pl-9 pr-3 py-2 border border-slate-300 rounded-lg text-sm font-mono"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">
                Contact Email
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="email"
                  value={profile.email}
                  onChange={(e) => setProfile({ ...profile, email: e.target.value })}
                  className="w-full pl-9 pr-3 py-2 border border-slate-300 rounded-lg text-sm"
                />
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2">
            <div>
              <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">
                Street Address
              </label>
              <input
                type="text"
                value={profile.addressLine1}
                onChange={(e) => setProfile({ ...profile, addressLine1: e.target.value })}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">
                City / Borough
              </label>
              <input
                type="text"
                value={profile.city}
                onChange={(e) => setProfile({ ...profile, city: e.target.value })}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">
                Postcode
              </label>
              <input
                type="text"
                value={profile.postcode}
                onChange={(e) => setProfile({ ...profile, postcode: e.target.value })}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm font-mono uppercase"
              />
            </div>
          </div>
        </div>

        {/* Amenities Checklist */}
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-6 space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div>
              <h3 className="font-bold text-slate-900 text-sm uppercase tracking-wide">
                Venue Amenities &amp; Facilities Checklist
              </h3>
              <p className="text-xs text-slate-500">
                Tick all amenities provided to players visiting your courts.
              </p>
            </div>
            <span className="text-xs font-semibold text-teal-700 bg-teal-50 px-2 py-0.5 rounded">
              {profile.amenities.length} Selected
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
            {AVAILABLE_AMENITIES.map((amenity) => {
              const isChecked = profile.amenities.includes(amenity);
              return (
                <label
                  key={amenity}
                  className={`flex items-center gap-3 p-3 rounded-xl border cursor-pointer transition-colors ${
                    isChecked
                      ? 'bg-teal-50/70 border-teal-300 text-teal-900'
                      : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={isChecked}
                    onChange={() => handleToggleAmenity(amenity)}
                    className="w-4 h-4 text-teal-600 rounded border-slate-300 focus:ring-teal-500"
                  />
                  <span className="text-xs font-semibold">{amenity}</span>
                </label>
              );
            })}
          </div>
        </div>

        {/* Photos & EXIF Stripper */}
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-3">
            <div>
              <h3 className="font-bold text-slate-900 text-sm uppercase tracking-wide">
                Club Photos (Max 10, Up to 5 MB per photo)
              </h3>
              <p className="text-xs text-slate-500">
                Client-side canvas export strips all sensitive EXIF/GPS metadata before saving.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                <ShieldCheck className="w-3.5 h-3.5" />
                EXIF Stripper Active
              </span>
              <span className="text-xs font-mono text-slate-500">
                {profile.photos.length} / 10
              </span>
            </div>
          </div>

          {/* Upload Button */}
          <div>
            <input
              type="file"
              ref={fileInputRef}
              accept="image/*"
              multiple
              onChange={handlePhotoUpload}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={isStrippingExif || profile.photos.length >= 10}
              className="inline-flex items-center gap-2 px-4 py-2 border-2 border-dashed border-slate-300 hover:border-teal-500 bg-slate-50 hover:bg-teal-50/40 rounded-xl text-xs font-semibold text-slate-700 transition-colors disabled:opacity-50"
            >
              <Upload className="w-4 h-4 text-teal-600" />
              <span>{isStrippingExif ? 'Stripping EXIF & Processing...' : 'Select & Upload Photos'}</span>
            </button>
          </div>

          {/* Photo Thumbnails */}
          <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-5 gap-3 pt-2">
            {profile.photos.map((url, idx) => (
              <div
                key={idx}
                className="group relative aspect-video rounded-lg overflow-hidden bg-slate-100 border border-slate-200 shadow-sm"
              >
                <img
                  src={url}
                  alt={`Club Photo ${idx + 1}`}
                  className="w-full h-full object-cover"
                />
                <button
                  type="button"
                  onClick={() => handleDeletePhoto(idx)}
                  className="absolute top-1.5 right-1.5 p-1 bg-black/60 hover:bg-rose-600 text-white rounded-md opacity-0 group-hover:opacity-100 transition-opacity"
                  title="Remove Photo"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
                <span className="absolute bottom-1 left-1 bg-black/60 text-white text-[9px] px-1 rounded font-mono">
                  #{idx + 1}
                </span>
              </div>
            ))}
          </div>
        </div>
      </form>
    </div>
  );
};
