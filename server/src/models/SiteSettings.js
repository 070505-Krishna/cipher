import mongoose from 'mongoose';

const siteSettingsSchema = new mongoose.Schema(
  {
    key: { type: String, required: true, unique: true, default: 'main' },
    contactEmail: { type: String, default: 'oucecipher@osmania.ac.in', trim: true },
    instagramUrl: { type: String, default: '', trim: true },
    linkedinUrl: { type: String, default: '', trim: true },
    defaultRegistrationFormUrl: { type: String, default: '', trim: true },
    seededDefaults: { type: Boolean, default: false },
  },
  { timestamps: true }
);

export default mongoose.models.SiteSettings || mongoose.model('SiteSettings', siteSettingsSchema);
